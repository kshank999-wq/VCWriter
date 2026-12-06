import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Editor } from '@tiptap/core';
import { DEFAULT_NATURAL_VOICE, naturalVoiceDescriptors } from '@vcwriter/domain';
import { startDictation, systemDictationKey, type DictationSession } from '../dictation';
import { claimVoice, sharedPlayer, useNaturalVoices, warmVoices } from '../natural-voices';
import { readingPieces } from '../read-aloud';

/**
 * **Dictate and read aloud** in a document (addendum 42 §15).
 *
 * Dictation is the program's own (`dictation.ts`, spec §9): what is heard is
 * typed at the cursor, a sentence at a time, and where this build has no speech
 * service the writer is told which keys start the operating system's
 * dictation, which types into the page as it does into any field.
 *
 * Reading aloud is in the natural voices, as the Script's read-back is
 * (addendum 45 §8), never the operating system's: from the selection, or from the cursor to the end, one paragraph at a
 * time with the paragraph being read selected, so the writer can follow it
 * and stop where they want to change something.
 */

export interface Voice {
  id: string;
  name: string;
}

interface Paragraph {
  from: number;
  to: number;
  text: string;
}

/** The paragraphs to read: those the selection touches, or from the cursor's to the end. */
const paragraphsToRead = (editor: Editor): Paragraph[] => {
  const { from, to, empty } = editor.state.selection;
  const out: Paragraph[] = [];
  editor.state.doc.descendants((node, pos) => {
    if (!node.isTextblock) return true;
    const end = pos + node.nodeSize;
    const inRange = empty ? end > from : end > from && pos < to;
    if (inRange && node.textContent.trim()) {
      const start = empty || pos + 1 >= from ? pos + 1 : from;
      const stop = empty || end - 1 <= to ? end - 1 : to;
      out.push({ from: start, to: stop, text: editor.state.doc.textBetween(start, stop, ' ', ' ') });
    }
    return false;
  });
  return out;
};

export function useDocumentSpeech(editor: Editor | null, onSay: (message: string) => void) {
  // ------------------------------------------------------------- dictation
  const [dictating, setDictating] = useState(false);
  const [heard, setHeard] = useState('');
  const session = useRef<DictationSession | null>(null);

  const stopDictating = useCallback(() => {
    session.current?.stop();
    session.current = null;
    setDictating(false);
    setHeard('');
  }, []);

  const dictate = useCallback(() => {
    if (!editor) return;
    if (session.current) {
      stopDictating();
      return;
    }
    const started = startDictation({
      onFinal: (text) => {
        const words = text.trim();
        if (!words || editor.isDestroyed) return;
        // A space between this and what is already there, unless at a line's start.
        const { $from } = editor.state.selection;
        const before = $from.parent.textBetween(0, $from.parentOffset, ' ', ' ');
        const lead = before && !/\s$/.test(before) ? ' ' : '';
        editor.chain().focus().insertContent(`${lead}${words}`).run();
        setHeard('');
      },
      onInterim: setHeard,
      // **A stretch that could not be heard is not the end of dictating**
      // (from Ken, 21 November: *the dictate function does not work in the
      // document*). The writing screen says so and listens on; this page used
      // to stop the microphone at the first hiccup — typically the first
      // stretch, while the speech model warms up — so Dictate seemed to do
      // nothing. Where listening truly cannot go on (no microphone, the model
      // could not be set up), the session ends itself and `onEnd` follows.
      onError: (why) => onSay(why),
      onEnd: () => {
        session.current = null;
        setDictating(false);
        setHeard('');
      },
    });
    if (!started) {
      onSay(`No speech service here. ${systemDictationKey()} and dictate into the page.`);
      return;
    }
    session.current = started;
    setDictating(true);
  }, [editor, onSay, stopDictating]);

  // ------------------------------------------------------------ reading aloud
  const natural = useNaturalVoices();
  const [reading, setReading] = useState(false);
  const [rate, setRate] = useState(1);
  const voices: Voice[] = useMemo(
    () => (natural.installed ? naturalVoiceDescriptors().map((voice) => ({ id: voice.id, name: `${voice.name.replace(' (natural)', '')} · ${voice.accent} ${voice.gender}` })) : []),
    [natural.installed],
  );
  const [voiceId, setVoiceId] = useState<string>(DEFAULT_NATURAL_VOICE);
  /**
   * Which reading is the live one. A flag set back to *not cancelled* by the
   * next press let the old loop carry on beside the new one (from Ken, 6
   * December: *it starts reading both paragraphs over each other*); a number
   * that every start and stop moves on cannot.
   */
  const generation = useRef(0);
  const release = useRef<(() => void) | null>(null);

  const stopReading = useCallback(() => {
    generation.current += 1;
    release.current?.();
    release.current = null;
    sharedPlayer().stop();
    setReading(false);
  }, []);

  useEffect(() => {
    if (natural.installed) warmVoices();
  }, [natural.installed]);

  const read = useCallback(async () => {
    if (!editor) return;
    if (reading) {
      stopReading();
      return;
    }
    if (!natural.installed) {
      onSay(natural.available ? 'Get the natural voices first: Get voices, beside Read aloud.' : 'Reading aloud runs in the desktop app.');
      return;
    }
    const paragraphs = paragraphsToRead(editor);
    if (paragraphs.length === 0) {
      onSay('Nothing to read from here. Put the cursor where reading should start.');
      return;
    }
    const token = ++generation.current;
    release.current = claimVoice(stopReading);
    const player = sharedPlayer();
    setReading(true);
    // A sentence at a time, as the manuscript reads (read-aloud.tsx): the
    // first is heard as soon as it is made, not after the whole paragraph.
    const pieces = paragraphs.map((paragraph) => readingPieces(paragraph.text));
    for (const [position, paragraph] of paragraphs.entries()) {
      if (generation.current !== token) return;
      editor.chain().setTextSelection({ from: paragraph.from, to: paragraph.to }).scrollIntoView().run();
      const said = pieces[position]!;
      for (let at = 0; at < said.length; at += 1) {
        if (generation.current !== token) return;
        // The next piece is made while this one is heard.
        const ahead = said[at + 1] ?? pieces.slice(position + 1).find((one) => one.length > 0)?.[0];
        const now = player.play(said[at]!, voiceId, rate);
        if (ahead) void player.prepare(ahead, voiceId, rate).catch(() => undefined);
        try {
          await now;
        } catch {
          // A piece the voice could not make must not stall the reading.
        }
      }
    }
    if (generation.current !== token) return;
    release.current?.();
    release.current = null;
    setReading(false);
  }, [editor, reading, natural.installed, natural.available, voiceId, rate, onSay, stopReading]);

  // Never leave a voice talking, or a microphone open, after the document closes.
  useEffect(
    () => () => {
      if (release.current) {
        generation.current += 1;
        release.current();
        release.current = null;
        sharedPlayer().stop();
      }
      session.current?.stop();
    },
    [],
  );

  return {
    dictating,
    heard,
    dictate,
    reading,
    read,
    canRead: natural.available,
    voicesInstalled: natural.installed,
    voicesProgress: natural.progress,
    getVoices: natural.install,
    rate,
    setRate,
    voices,
    voiceId,
    setVoiceId,
  };
}

export type DocumentSpeech = ReturnType<typeof useDocumentSpeech>;
