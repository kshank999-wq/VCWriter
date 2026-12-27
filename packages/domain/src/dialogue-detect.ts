import type { ProjectFile } from './project-file.js';
import { beatsForUnit, unitsInStoryOrder } from './selectors.js';
import { adaptationOf, liveLinks, sendPassage } from './adaptation.js';
import type { Adaptation, DialogueStyle } from './entities/adaptation.js';
import type { Character } from './entities/character.js';

/**
 * **Dialogue and speakers, found by rules** (the adaptation spec, Phase 3).
 * Everything here runs on the computer, offline: no AI and no network.
 *
 * - Spoken words are found by quotation marks in the project's dialogue style:
 *   double, single or opening dashes, curly or straight, across paragraphs.
 *   Titles and scare quotes are left alone.
 * - A line tagged with a name on the novel's list (*Dell said*) is
 *   **Confident**, and so are the rest of that speaker's words in the same
 *   paragraph, or carried on into the next.
 * - *He said*, a name beside the line with no speech verb, and an untagged
 *   line suggested by alternating turns are all **Check**. So untagged lines
 *   are never Confident, however many speakers the scene has, and bulk accept
 *   never takes them.
 * - A speaker the writer chose wins, and the untagged lines after it are
 *   worked out again from it. Accepted lines have been sent and are not
 *   listed, so nothing already accepted changes.
 *
 * The app never writes: what is accepted is sent word for word, the quotation
 * marks and speech tag left behind on the copy.
 */

export type Confidence = 'confident' | 'check';
export type SpeakerReason = 'tagged' | 'continued' | 'named_nearby' | 'pronoun' | 'alternating' | 'corrected' | 'unknown';

export interface DetectedLine {
  /** The paragraph and the spoken words: stable across edits elsewhere. */
  key: string;
  elementId: string;
  unitId: string;
  /** The span in the paragraph, quotation marks included. */
  start: number;
  end: number;
  spoken: string;
  speakerId: string | null;
  confidence: Confidence;
  reason: SpeakerReason;
  /** The tag's adverb (*quietly*), for a parenthetical when the writer wants one. */
  manner: { word: string; start: number; end: number } | null;
}

const SPEECH_VERBS = [
  'said', 'says', 'asked', 'asks', 'replied', 'replies', 'answered', 'answers', 'whispered', 'whispers', 'shouted', 'shouts',
  'cried', 'cries', 'called', 'calls', 'muttered', 'mutters', 'murmured', 'murmurs', 'added', 'adds', 'continued', 'continues',
  'demanded', 'demands', 'snapped', 'snaps', 'began', 'begins', 'insisted', 'insists', 'admitted', 'admits', 'laughed', 'laughs',
  'sighed', 'sighs', 'exclaimed', 'exclaims', 'returned', 'returns', 'repeated', 'repeats', 'observed', 'observes', 'remarked',
  'remarks', 'pleaded', 'pleads', 'roared', 'roars', 'growled', 'growls', 'hissed', 'hisses', 'breathed', 'breathes', 'yelled',
  'yells', 'screamed', 'screams', 'explained', 'explains', 'agreed', 'agrees', 'protested', 'protests', 'interrupted',
  'interrupts', 'suggested', 'suggests', 'warned', 'warns', 'groaned', 'groans', 'retorted', 'retorts', 'stammered', 'stammers',
  'sobbed', 'sobs', 'urged', 'urges', 'told', 'tells', 'went on', 'goes on', 'put in', 'puts in', 'said to', 'spoke', 'speaks',
  'wondered', 'wonders', 'shrieked', 'shrieks', 'gasped', 'gasps', 'declared', 'declares', 'announced', 'announces',
];
const VERBS = SPEECH_VERBS.map((one) => one.replace(' ', '\\s+')).join('|');
const PRONOUNS = 'he|she|they|we';
const TITLES = /^(mr|mrs|ms|miss|dr|the|uncle|aunt|sir|lady|lord|captain|old|young|little)\.?$/i;
const NOT_MANNER = new Set(['only', 'early', 'likely', 'family', 'reply', 'ugly', 'holy', 'belly', 'rally', 'lily', 'july', 'italy', 'silly', 'jolly', 'fly', 'apply', 'supply']);

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * The names a character goes by in the prose: full name and aliases, and a
 * first or last name. A short name left by dropping a title (Joe, from Mrs.
 * Joe) is *weak*: it gives way to anyone whose first or last name it is.
 */
const namesOf = (person: Character): { name: string; kind: 'own' | 'short' | 'weak' }[] => {
  const out = new Map<string, 'own' | 'short' | 'weak'>();
  for (const name of [person.name, ...person.aliases]) {
    const trimmed = name.trim();
    if (!trimmed) continue;
    out.set(trimmed, 'own');
    const words = trimmed.split(/\s+/);
    if (words.length > 1) {
      const titled = words.some((word) => TITLES.test(word));
      const rest = words.filter((word) => !TITLES.test(word));
      for (const word of [rest[0], rest[rest.length - 1]]) {
        if (word && word.length > 2 && !out.has(word)) out.set(word, titled && rest.length === 1 ? 'weak' : 'short');
      }
    }
  }
  return [...out.entries()].map(([name, kind]) => ({ name, kind })).sort((a, b) => b.name.length - a.name.length);
};

interface Span {
  start: number;
  end: number;
  innerStart: number;
  innerEnd: number;
  /** No closing mark: the speech runs on into the next paragraph. */
  open: boolean;
}

const isLetter = (char: string | undefined) => !!char && /[\p{L}\p{N}]/u.test(char);

/** The quoted spans of a paragraph, by the project's dialogue style. */
export const quotedSpans = (text: string, style: DialogueStyle): Span[] => {
  const spans: Span[] = [];
  if (style === 'dash') {
    const lead = /^\s*(—|–|--)\s*/.exec(text);
    if (!lead) return spans;
    // —Speech —tag—. Speech again: segments after each dash alternate, speech first.
    const parts: { start: number; end: number }[] = [];
    const dash = /\s?(—|–|--)\s?/g;
    let at = lead[0].length;
    dash.lastIndex = at;
    let match: RegExpExecArray | null;
    while ((match = dash.exec(text))) {
      parts.push({ start: at, end: match.index });
      at = match.index + match[0].length;
    }
    parts.push({ start: at, end: text.length });
    parts.forEach((part, index) => {
      if (index % 2 === 0 && part.end > part.start) {
        spans.push({ start: index === 0 ? 0 : part.start, end: part.end, innerStart: part.start, innerEnd: part.end, open: false });
      }
    });
    return spans;
  }
  const [opens, closes] = style === 'single' ? [['‘', "'"], ['’', "'"]] : [['“', '"', '«'], ['”', '"', '»']];
  let index = 0;
  while (index < text.length) {
    const char = text[index]!;
    const before = text[index - 1];
    const opening = opens.includes(char) && (char !== "'" || !isLetter(before)) && (char !== '"' || !isLetter(before));
    if (!opening) {
      index += 1;
      continue;
    }
    let close = -1;
    for (let at = index + 1; at < text.length; at += 1) {
      const one = text[at]!;
      if (!closes.includes(one)) continue;
      // A single closing mark between letters is an apostrophe (don’t), not the end of speech.
      if ((one === '’' || one === "'") && isLetter(text[at + 1]) && isLetter(text[at - 1])) continue;
      close = at;
      break;
    }
    if (close < 0) {
      spans.push({ start: index, end: text.length, innerStart: index + 1, innerEnd: text.length, open: true });
      break;
    }
    spans.push({ start: index, end: close + 1, innerStart: index + 1, innerEnd: close, open: false });
    index = close + 1;
  }
  return spans;
};

/** A title or scare quote rather than speech: a few words, no speech punctuation, inside a sentence. */
const isScareQuote = (text: string, span: Span): boolean => {
  const inner = text.slice(span.innerStart, span.innerEnd).trim();
  const words = inner.split(/\s+/).filter(Boolean).length;
  if (words > 3 || span.open) return false;
  if (/[,.!?…—–]$/.test(inner)) return false;
  const lead = text.slice(0, span.start).trim();
  return lead.length > 0 && !/[.!?:]$/.test(lead);
};

interface Tag {
  speakerId: string | null;
  reason: SpeakerReason;
  manner: DetectedLine['manner'];
}

/** The speaker a paragraph's narration names, by its speech tag. */
const tagOf = (narration: string, people: { id: string; names: string[] }[], narratorId: string | null): Tag => {
  const found: { id: string; at: number; length: number; verb: boolean }[] = [];
  for (const person of people) {
    for (const name of person.names) {
      const token = escape(name);
      const near = [
        new RegExp(`\\b${token}\\b(?:\\s+[\\p{L}’']+){0,5}?\\s+(?:${VERBS})\\b`, 'giu'),
        new RegExp(`\\b(?:${VERBS})\\b(?:\\s+[\\p{L}’']+)?\\s+${token}\\b`, 'giu'),
      ];
      for (const pattern of near) {
        for (const match of narration.matchAll(pattern)) {
          const offset = match[0].toLowerCase().indexOf(name.toLowerCase());
          found.push({ id: person.id, at: match.index! + Math.max(0, offset), length: name.length, verb: true });
        }
      }
      for (const match of narration.matchAll(new RegExp(`\\b${token}\\b`, 'giu'))) {
        found.push({ id: person.id, at: match.index!, length: name.length, verb: false });
      }
    }
  }
  // A shorter name inside a longer one (Joe in Mrs. Joe) is the longer one's.
  const kept = found.filter((one) => !found.some((other) => other.length > one.length && other.at <= one.at && other.at + other.length >= one.at + one.length));
  const manner = (() => {
    const match = new RegExp(`\\b(?:${VERBS})\\b\\s+([\\p{L}]+ly)\\b`, 'iu').exec(narration);
    if (!match || NOT_MANNER.has(match[1]!.toLowerCase()) || match[1]!.length < 5) return null;
    // Where it is in the paragraph itself: the narration has the quotes taken out.
    const start = match.index + match[0].length - match[1]!.length;
    return { word: match[1]!, start, end: start + match[1]!.length };
  })();
  const tagged = kept.filter((one) => one.verb);
  if (tagged.length > 0) return { speakerId: tagged.sort((a, b) => a.at - b.at)[0]!.id, reason: 'tagged', manner };
  // “I said” in a first-person novel names the narrator, once the writer has said who that is.
  if (narratorId && new RegExp(`\\bI\\b(?:\\s+[\\p{L}’']+){0,2}?\\s+(?:${VERBS})\\b|\\b(?:${VERBS})\\b\\s+I\\b`, 'u').test(narration)) {
    return { speakerId: narratorId, reason: 'tagged', manner };
  }
  if (new RegExp(`\\b(?:${PRONOUNS})\\b\\s+(?:${VERBS})\\b|\\b(?:${VERBS})\\b\\s+(?:${PRONOUNS})\\b`, 'iu').test(narration)) {
    return { speakerId: null, reason: 'pronoun', manner };
  }
  const named = [...new Set(kept.map((one) => one.id))];
  if (named.length === 1) return { speakerId: named[0]!, reason: 'named_nearby', manner };
  return { speakerId: null, reason: 'unknown', manner };
};

const peopleOf = (novel: ProjectFile) => {
  const living = novel.characters.filter((one) => !one.deletedAt).map((one) => ({ id: one.id as string, names: namesOf(one) }));
  const holders = (name: string, kinds: readonly string[]) =>
    living.filter((person) => person.names.some((one) => one.name.toLowerCase() === name.toLowerCase() && kinds.includes(one.kind))).map((person) => person.id);
  return living.map((person) => ({
    id: person.id,
    names: person.names
      .filter(({ name, kind }) => {
        if (kind === 'own') return true;
        // Never another character's own name; a weak one gives way to a real first or last name;
        // and a short name two characters share names neither.
        if (holders(name, ['own']).some((id) => id !== person.id)) return false;
        if (kind === 'weak') return !holders(name, ['short']).some((id) => id !== person.id) && holders(name, ['weak']).length === 1;
        return holders(name, ['short']).length === 1;
      })
      .map(({ name }) => name),
  }));
};

/**
 * The dialogue in some of a novel's chapters, each line with its suggested
 * speaker and how sure the app is. Lines already sent, and lines the writer
 * rejected, are left out.
 */
export const detectDialogue = (
  novel: ProjectFile,
  adaptation: Adaptation,
  only: { unitIds?: readonly string[]; elementIds?: ReadonlySet<string> } = {},
): DetectedLine[] => {
  const people = peopleOf(novel);
  const corrections = adaptation.speakerCorrections ?? {};
  const rejected = new Set(adaptation.rejectedLines ?? []);
  const sent = liveLinks(adaptation).filter((link) => link.label === 'dialogue' || link.label === 'voice_over' || link.label === 'character');
  const out: DetectedLine[] = [];
  const units = unitsInStoryOrder(novel).filter((unit) => !only.unitIds || only.unitIds.includes(unit.id as string));
  for (const unit of units) {
    // The exchange so far: who spoke, in order, and who has been named.
    let speakers: (string | null)[] = [];
    let named: string[] = [];
    let carry: { speakerId: string | null; confidence: Confidence } | null = null;
    for (const beat of beatsForUnit(novel, unit.id)) {
      for (const paragraph of beat.manuscript.elements) {
        const text = paragraph.text;
        const spans = quotedSpans(text, adaptation.dialogueStyle).filter((span) => !isScareQuote(text, span));
        if (spans.length === 0) {
          // A long stretch of narration ends the exchange.
          if (text.split(/\s+/).length > 40) speakers = [];
          for (const person of people) if (person.names.some((name) => new RegExp(`\\b${escape(name)}\\b`, 'iu').test(text))) named = [...named.filter((id) => id !== person.id), person.id];
          carry = null;
          continue;
        }
        // The paragraph with its quotes blanked out, same length, so positions in it are positions in the paragraph.
        let narration = text;
        for (const span of spans) narration = `${narration.slice(0, span.start)}${'|'.padEnd(span.end - span.start, ' ')}${narration.slice(span.end)}`;
        const tag = tagOf(narration, people, adaptation.narratorId ?? null);
        let speakerId: string | null = null;
        let confidence: Confidence = 'check';
        let reason: SpeakerReason = tag.reason;
        const continuing = carry && /^\s*[“"‘'«—–]/.test(text) && tag.reason === 'unknown';
        if (tag.reason === 'tagged') {
          speakerId = tag.speakerId;
          confidence = 'confident';
        } else if (continuing && carry) {
          speakerId = carry.speakerId;
          confidence = carry.confidence;
          reason = 'continued';
        } else if (tag.reason === 'named_nearby') {
          speakerId = tag.speakerId;
        } else if (tag.reason === 'pronoun') {
          // From who is in the scene: the latest named who is not the last speaker.
          const lastSpeaker = speakers[speakers.length - 1] ?? null;
          speakerId = [...named].reverse().find((id) => id !== lastSpeaker) ?? null;
        } else {
          // Alternating turns in an exchange of two.
          const recent = speakers.filter((id): id is string => Boolean(id));
          const a = recent[recent.length - 1];
          const b = [...recent].reverse().find((id) => id !== a);
          if (a && b) {
            speakerId = b;
            reason = 'alternating';
          } else if (a && adaptation.narratorId && a !== adaptation.narratorId) {
            // One speaker so far, in a first-person book: the reply is likeliest the narrator's.
            speakerId = adaptation.narratorId;
            reason = 'alternating';
          }
        }
        let paragraphSpeaker: string | null = speakerId;
        spans.forEach((span, index) => {
          const spoken = text.slice(span.innerStart, span.innerEnd).trim();
          const key = `${paragraph.id}|${spoken}`;
          let lineSpeaker = paragraphSpeaker;
          let lineConfidence = confidence;
          let lineReason: SpeakerReason = index === 0 ? reason : reason === 'tagged' || reason === 'continued' ? 'continued' : reason;
          if (corrections[key]) {
            lineSpeaker = corrections[key]!;
            lineConfidence = 'confident';
            lineReason = 'corrected';
            paragraphSpeaker = lineSpeaker;
          }
          const isSent = sent.some((link) => link.anchor.elementId === paragraph.id && link.anchor.start < span.end && link.anchor.end > span.start);
          if (!isSent && !rejected.has(key) && (!only.elementIds || only.elementIds.has(paragraph.id as string))) {
            out.push({
              key,
              elementId: paragraph.id as string,
              unitId: unit.id as string,
              start: span.start,
              end: span.end,
              spoken,
              speakerId: lineSpeaker,
              confidence: lineSpeaker ? lineConfidence : 'check',
              reason: lineSpeaker ? lineReason : 'unknown',
              manner: index === 0 ? tag.manner : null,
            });
          }
        });
        if (paragraphSpeaker) {
          speakers = [...speakers, paragraphSpeaker];
          named = [...named.filter((id) => id !== paragraphSpeaker), paragraphSpeaker];
        } else speakers = [...speakers, null];
        const lastSpan = spans[spans.length - 1]!;
        carry = lastSpan.open ? { speakerId: paragraphSpeaker, confidence: paragraphSpeaker ? confidence : 'check' } : null;
      }
    }
  }
  return out;
};

// --------------------------------------------------------- writer's choices

const withAdaptation = (file: ProjectFile, adaptationId: string, change: (one: Adaptation) => Adaptation): ProjectFile => ({
  ...file,
  adaptations: (file.adaptations ?? []).map((one) => (one.id === adaptationId ? { ...change(one), updatedAt: new Date().toISOString() } : one)),
});

/** The writer names the speaker: it wins, and the untagged lines after it are worked out again. */
export const correctSpeaker = (file: ProjectFile, adaptationId: string, key: string, speakerId: string): ProjectFile =>
  withAdaptation(file, adaptationId, (one) => ({ ...one, speakerCorrections: { ...one.speakerCorrections, [key]: speakerId } }));

/** Not dialogue: it stops being suggested. */
export const rejectLine = (file: ProjectFile, adaptationId: string, key: string): ProjectFile =>
  withAdaptation(file, adaptationId, (one) => ({ ...one, rejectedLines: [...new Set([...(one.rejectedLines ?? []), key])] }));

/**
 * Accept a line: sent as Dialogue, with its speaker's cue, and with the tag's
 * adverb as a parenthetical when the writer turned that on.
 */
export const acceptLine = (file: ProjectFile, adaptationId: string, line: DetectedLine, speakerId: string | null = line.speakerId): ProjectFile => {
  const adaptation = adaptationOf(file, adaptationId);
  if (!adaptation) return file;
  let next = file;
  if (speakerId) next = correctSpeaker(next, adaptationId, line.key, speakerId);
  if (speakerId && line.manner && adaptation.suggestParentheticals) {
    next = sendPassage(next, adaptationId, { elementId: line.elementId, start: line.start, end: line.end, label: 'character', speakerId }).file;
    next = sendPassage(next, adaptationId, { elementId: line.elementId, start: line.manner.start, end: line.manner.end, label: 'parenthetical', speakerId }).file;
  }
  return sendPassage(next, adaptationId, { elementId: line.elementId, start: line.start, end: line.end, label: 'dialogue', speakerId }).file;
};

/** Accept every Confident line given, in order: one step to undo. */
export const acceptConfident = (file: ProjectFile, adaptationId: string, lines: readonly DetectedLine[]): ProjectFile =>
  lines.filter((line) => line.confidence === 'confident' && line.speakerId).reduce((next, line) => acceptLine(next, adaptationId, line), file);

export const setSuggestParentheticals = (file: ProjectFile, adaptationId: string, on: boolean): ProjectFile =>
  withAdaptation(file, adaptationId, (one) => ({ ...one, suggestParentheticals: on }));

/** Who “I” is, in a first-person novel. */
export const setNarrator = (file: ProjectFile, adaptationId: string, narratorId: string | null): ProjectFile =>
  withAdaptation(file, adaptationId, (one) => ({ ...one, narratorId }));

export const setDialogueStyle = (file: ProjectFile, adaptationId: string, style: DialogueStyle): ProjectFile =>
  withAdaptation(file, adaptationId, (one) => ({ ...one, dialogueStyle: style }));

// ------------------------------------------------------------ Today's writing

const print = (text: string): string => {
  let hash = 5381;
  for (let index = 0; index < text.length; index += 1) hash = ((hash << 5) + hash + text.charCodeAt(index)) | 0;
  return `${text.length}:${(hash >>> 0).toString(36)}`;
};

/**
 * **Today's writing**: the paragraphs added or changed since the last pass,
 * in story order. Null before the first pass, when the page shows a chapter.
 */
export const todaysWriting = (novel: ProjectFile, adaptation: Adaptation): string[] | null => {
  const prints = adaptation.passPrints ?? {};
  if (Object.keys(prints).length === 0) return null;
  const out: string[] = [];
  for (const unit of unitsInStoryOrder(novel)) {
    for (const beat of beatsForUnit(novel, unit.id)) {
      for (const paragraph of beat.manuscript.elements) {
        if (paragraph.text.trim() && prints[paragraph.id as string] !== print(paragraph.text)) out.push(paragraph.id as string);
      }
    }
  }
  return out;
};

/** The pass is done: what is there now is what the next Today's writing is measured from. */
export const finishPass = (file: ProjectFile, adaptationId: string): ProjectFile => {
  const prints: Record<string, string> = {};
  for (const beat of file.beats) for (const paragraph of beat.manuscript.elements) prints[paragraph.id as string] = print(paragraph.text);
  return withAdaptation(file, adaptationId, (one) => ({ ...one, passPrints: prints, lastPassAt: new Date().toISOString() }));
};

// ------------------------------------------------------------ scene headings

/**
 * A heading for a chapter's screenplay scene from the place on file, for the
 * writer to confirm or change: a Location or Places card linked to the
 * chapter, else the first one its text names. Null when nothing is on file.
 */
export const suggestedHeading = (novel: ProjectFile, unitId: string): { text: string; place: string; from: 'linked' | 'named' } | null => {
  const placeCategories = new Set(novel.researchCategories.filter((one) => /place|location|setting|world/i.test(one.name)).map((one) => one.id as string));
  const placeCards = novel.researchItems.filter((item) => !item.deletedAt && placeCategories.has(item.categoryId as string));
  const locations = (novel.locations ?? []).filter((one) => !one.deletedAt && one.name.trim());
  const linkedCard = placeCards.find((card) =>
    (novel.links ?? []).some(
      (link) =>
        (link.from.type === 'research_item' && link.from.id === card.id && link.to.type === 'unit' && link.to.id === unitId) ||
        (link.to.type === 'research_item' && link.to.id === card.id && link.from.type === 'unit' && link.from.id === unitId),
    ),
  );
  const heading = (place: string, setting = 'INT.', time = 'DAY') => `${setting.trim() || 'INT.'} ${place.toUpperCase()} - ${(time.trim() || 'DAY').toUpperCase()}`;
  if (linkedCard) {
    const record = locations.find((one) => one.name.toLowerCase() === linkedCard.title.toLowerCase());
    return { text: heading(linkedCard.title, record?.setting, record?.time), place: linkedCard.title, from: 'linked' };
  }
  const text = beatsForUnit(novel, unitId as never).flatMap((beat) => beat.manuscript.elements.map((one) => one.text)).join('\n');
  let best: { at: number; place: string; setting?: string; time?: string } | null = null;
  for (const one of [...locations.map((place) => ({ name: place.name, setting: place.setting, time: place.time })), ...placeCards.map((card) => ({ name: card.title, setting: undefined, time: undefined }))]) {
    const match = new RegExp(`\\b${escape(one.name)}\\b`, 'iu').exec(text);
    if (match && (!best || match.index < best.at)) best = { at: match.index, place: one.name, setting: one.setting, time: one.time };
  }
  return best ? { text: heading(best.place, best.setting, best.time), place: best.place, from: 'named' } : null;
};

