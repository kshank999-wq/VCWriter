import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_NATURAL_VOICE, naturalVoiceDescriptors, plainInline } from '@vcwriter/domain';
import { claimVoice, sharedPlayer, useNaturalVoices, warmVoices } from './natural-voices';
import { usePreference } from './use-split';
import { t, useLanguage } from './i18n';

/**
 * **Read aloud, from the page itself** (from Ken, 22 November: *maybe we need
 * to … just read right out of the manuscript or script window. Doesn't really
 * need to be something separate. It can just be a playback button. And so if
 * you hit play, it starts at the beginning. If you select at a location, it
 * will start playing from there. So you can skip around. And the voices are
 * from the new library*).
 *
 * One Play button over a book's page. It reads the lines in order in a
 * natural voice — from the start, or from where the cursor was last put —
 * lighting the line it is reading and keeping it in view. Clicking another
 * place while it reads moves the reading there.
 */

export interface ReadLine {
  id: string;
  type: string;
  text: string;
}

/**
 * **A line, in the pieces it is spoken in** (from Ken, 5 December: *the read
 * out loud function takes a while to get going*). A paragraph was made into
 * speech whole before a word of it was heard; a sentence at a time, the first
 * is heard as soon as it is made and the rest are made while it plays. Long
 * sentences are cut again at a comma or a space. From a caret, the reading
 * starts at the beginning of the sentence the caret is in, never mid-word.
 */
export const readingPieces = (text: string, caret = 0, longest = 220): string[] => {
  const start = (() => {
    if (caret <= 0) return 0;
    const before = text.slice(0, caret);
    const end = Math.max(before.lastIndexOf('. '), before.lastIndexOf('! '), before.lastIndexOf('? '), before.lastIndexOf('\n'));
    return end < 0 ? 0 : end + 2;
  })();
  const sentences = text.slice(start).match(/[^.!?]+(?:[.!?]+["'”’)\]]*|$)\s*/g) ?? [];
  const pieces: string[] = [];
  for (const sentence of sentences) {
    let rest = sentence.trim();
    while (rest.length > longest) {
      const cut = Math.max(rest.lastIndexOf(', ', longest), rest.lastIndexOf('; ', longest));
      const space = rest.lastIndexOf(' ', longest);
      const at = cut > longest / 3 ? cut + 1 : space > 0 ? space : longest;
      pieces.push(rest.slice(0, at).trim());
      rest = rest.slice(at).trim();
    }
    if (rest) pieces.push(rest);
  }
  return pieces;
};

/** Lines that are not words to read. */
const SILENT = new Set(['scene_break', 'figure', 'page_break']);
const RATES = [0.75, 0.9, 1, 1.15, 1.3, 1.5];

const highlights = () => (globalThis as unknown as { CSS?: { highlights?: Map<string, unknown> } }).CSS?.highlights;
const HighlightCtor = () => (globalThis as unknown as { Highlight?: new (...ranges: Range[]) => unknown }).Highlight;

/** Light the line being read, and bring it into view. */
const light = (scope: HTMLElement | null, id: string | null) => {
  const registry = highlights();
  const Ctor = HighlightCtor();
  if (!registry || !Ctor) return;
  if (!scope || !id) {
    registry.delete('vcw-reading');
    return;
  }
  const ink = scope.querySelector(`[data-element-id="${id}"] .ink`) ?? scope.querySelector(`[data-element-id="${id}"]`);
  if (!ink) return;
  const range = document.createRange();
  range.selectNodeContents(ink);
  registry.set('vcw-reading', new Ctor(range));
  (ink as HTMLElement).scrollIntoView?.({ block: 'center', behavior: 'smooth' });
};

export function ReadAloud({ lines, scope, autoStart = 0 }: { lines: () => ReadLine[]; scope: () => HTMLElement | null; autoStart?: number }) {
  const natural = useNaturalVoices();
  useLanguage();
  const [voice, setVoice] = usePreference('readAloudVoice', DEFAULT_NATURAL_VOICE);
  const [rate, setRate] = usePreference('readAloudRate', 1);
  const [reading, setReading] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  /** Pressed, and the first sentence not heard yet: the voice is being made. */
  const [starting, setStarting] = useState(false);
  const generation = useRef(0);
  const release = useRef<(() => void) | null>(null);
  /** Where the writer last put the cursor on this page: where Play starts. */
  const placed = useRef<{ id: string; caret: number } | null>(null);
  const voices = useMemo(() => naturalVoiceDescriptors(), []);

  const stop = useCallback(() => {
    generation.current += 1;
    release.current?.();
    release.current = null;
    sharedPlayer().stop();
    setReading(false);
    setStarting(false);
    light(scope(), null);
  }, [scope]);

  // The model is loaded while the writer is still deciding to press Play.
  useEffect(() => {
    if (natural.installed) warmVoices();
  }, [natural.installed]);

  const run = useCallback(
    async (from: { id: string; caret: number } | null) => {
      const token = ++generation.current;
      // Whoever else was reading, in this window or another, stops; and
      // anything this page asked for before is dropped (claim stops the player).
      release.current = claimVoice(stop);
      const player = sharedPlayer();
      const all = lines();
      let index = from ? Math.max(0, all.findIndex((line) => line.id === from.id)) : 0;
      setReading(true);
      setStarting(true);
      setProblem(null);
      const pieces = (line: ReadLine, caret: number) =>
        SILENT.has(line.type) ? [] : readingPieces(line.text, caret).map((one) => plainInline(one).trim()).filter(Boolean);
      const firstPieceAfter = (after: number): string | undefined => {
        for (let look = after + 1; look < all.length; look += 1) {
          const first = pieces(all[look]!, 0)[0];
          if (first) return first;
        }
        return undefined;
      };
      for (let caret = from?.caret ?? 0; index < all.length; index += 1, caret = 0) {
        if (generation.current !== token) return;
        const line = all[index]!;
        const said = pieces(line, caret);
        if (said.length === 0) continue;
        light(scope(), line.id);
        for (let at = 0; at < said.length; at += 1) {
          if (generation.current !== token) return;
          // One piece made ahead while this one is heard: no gap between
          // them, and little to wait behind when the reading is moved.
          const ahead = said[at + 1] ?? firstPieceAfter(index);
          if (ahead) void player.prepare(ahead, voice, rate).catch(() => undefined);
          try {
            await player.play(said[at]!, voice, rate, () => {
              if (generation.current === token) setStarting(false);
            });
          } catch (cause) {
            if (generation.current === token) {
              setStarting(false);
              setProblem(cause instanceof Error ? cause.message : t('That line could not be read.'));
            }
          }
        }
      }
      if (generation.current === token) {
        release.current?.();
        release.current = null;
        setReading(false);
        setStarting(false);
        light(scope(), null);
      }
    },
    [lines, scope, voice, rate, stop],
  );

  // Where the cursor is put, and a click elsewhere while reading moves the reading there.
  useEffect(() => {
    const here = (event: Event) => {
      const root = scope();
      const target = event.target as HTMLElement | null;
      if (!root || !target || !root.contains(target)) return;
      const line = target.closest('[data-element-id]') as HTMLElement | null;
      const id = line?.dataset['elementId'];
      if (!id) return;
      const box = target instanceof HTMLTextAreaElement ? target : null;
      placed.current = { id, caret: box ? box.selectionStart : 0 };
      if (event.type === 'pointerup' && generation.current > 0 && readingRef.current) void run(placed.current);
    };
    window.addEventListener('pointerup', here, true);
    window.addEventListener('keyup', here, true);
    return () => {
      window.removeEventListener('pointerup', here, true);
      window.removeEventListener('keyup', here, true);
    };
  }, [scope, run]);
  const readingRef = useRef(reading);
  readingRef.current = reading;

  /**
   * Asked to read from elsewhere (Read back on the bar, or Editor → Read back).
   *
   * **The ask is kept until it can be answered** (from Ken, 27 November, on
   * 1.0.62: *the readback function doesn't do anything*). Arriving from another
   * page, this mounts with the ask already made and before the voices' status
   * has come back, and an ask read only once was dropped. And an ask with no
   * voices on the computer fetches them, then reads, rather than doing nothing.
   */
  const answered = useRef(0);
  const asked = autoStart > answered.current;
  useEffect(() => {
    if (!asked || !natural.available) return;
    if (natural.installed) {
      answered.current = autoStart;
      void run(placed.current);
    } else if (natural.progress === null && !natural.checking) {
      void natural.install();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStart, asked, natural.available, natural.installed, natural.checking]);

  // Never leave a voice talking after the page goes.
  useEffect(() => () => stop(), [stop]);

  if (!natural.available) {
    return <span className="read-aloud muted small">{t('Reading aloud runs in the desktop app.')}</span>;
  }
  if (!natural.installed) {
    return (
      <span className="read-aloud">
        <button
          type="button"
          className="ghost small"
          disabled={natural.progress !== null}
          title={t("Read aloud uses VC Writer's natural voices: download them once (about 100 MB, free, works offline)")}
          onClick={() => void natural.install()}
        >
          {natural.progress !== null ? t('Getting voices {percent}%', { percent: Math.round(natural.progress * 100) }) : t('▶ Read aloud: get the voices')}
        </button>
      </span>
    );
  }
  return (
    <span className="read-aloud" role="group" aria-label={t('Read aloud')}>
      <button
        type="button"
        className={reading ? 'read-aloud-play on' : 'read-aloud-play'}
        aria-label={reading ? t('Stop reading') : t('Read aloud')}
        title={reading ? t('Stop') : t('Read aloud from the start, or from where you put the cursor')}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => (reading ? stop() : void run(placed.current))}
      >
        {reading ? t('■ Stop') : t('▶ Read aloud')}
      </button>
      {reading && starting ? (
        <span className="read-aloud-starting muted small" role="status">
          {t('Starting the voice…')}
        </span>
      ) : null}
      <select aria-label={t('Reading voice')} value={voice} onChange={(event) => setVoice(event.target.value)}>
        {voices.map((one) => (
          <option key={one.id} value={one.id}>
            {one.name.replace(' (natural)', '')} · {one.accent ? t(one.accent) : ''} {t(one.gender)}
          </option>
        ))}
      </select>
      <select aria-label={t('Reading speed')} value={String(rate)} onChange={(event) => setRate(Number(event.target.value))}>
        {RATES.map((one) => (
          <option key={one} value={String(one)}>
            {one === 1 ? t('Normal speed') : `${one}×`}
          </option>
        ))}
      </select>
      {problem ? (
        <span className="read-aloud-problem" role="status">
          {problem}
        </span>
      ) : null}
    </span>
  );
}
