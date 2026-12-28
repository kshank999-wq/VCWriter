import type { ProjectFile } from './project-file.js';
import { AI_PARTS, type Adaptation, type AdaptationLabel, type AiPart, type AiSuggestion } from './entities/adaptation.js';
import { adaptationOf, liveLinks, sendPassage } from './adaptation.js';
import { beatsForUnit } from './selectors.js';
import { newId } from './ids.js';
import type { StructuralUnitId } from './ids.js';

/**
 * **AI assist** (the adaptation spec, Phase 5): an optional reading that
 * identifies the parts of the prose — description, action, thought,
 * backstory, setting, a character's introduction — as labels for the writer
 * to approve. It never writes, rewrites, shortens or proposes anything: what
 * comes back is a quote and a part, and a quote that is not, word for word, in
 * its paragraph is dropped. Off until the writer turns it on for the project;
 * paid for in edit credits, apart from the subscription (from Ken: *all AI is
 * a separate cost*).
 */



/** The label each part is sent as when the writer accepts it. */
export const PART_LABEL: Record<AiPart, AdaptationLabel> = {
  description: 'description',
  action: 'description',
  thought: 'thought',
  // Backstory is not on screen either: it waits as an inner-life note, to be shown or left out.
  backstory: 'thought',
  setting: 'scene_heading',
  introduction: 'description',
};



/** What is sent for a reading: a chapter's paragraphs not yet handled, word for word, and the cast's names. */
export interface AdaptationPartsInput {
  paragraphs: { id: string; text: string }[];
  characters: string[];
}

/** What comes back: parts quoted from those paragraphs, and what the reading cost. */
export interface AdaptationPartsAnswer {
  suggestions: { elementId: string; quote: string; part: AiPart; character?: string | null }[];
  dropped: number;
  words: number;
  charged: number;
  balance: number;
}

const handled = (adaptation: Adaptation, elementId: string) =>
  liveLinks(adaptation).some((link) => link.anchor.elementId === elementId) || adaptation.skips.some((skip) => skip.anchor.elementId === elementId);

/** A chapter's paragraphs not yet sent or skipped: all that a reading needs, and all it is given. */
export const paragraphsForReading = (novel: ProjectFile, adaptation: Adaptation, unitId: string): { id: string; text: string }[] =>
  beatsForUnit(novel, unitId as StructuralUnitId)
    .flatMap((beat) => beat.manuscript.elements)
    .filter((one) => one.text.trim().length > 0 && !handled(adaptation, one.id as string))
    .map((one) => ({ id: one.id as string, text: one.text }));

export const wordsInParagraphs = (paragraphs: readonly { text: string }[]): number =>
  paragraphs.reduce((sum, one) => sum + (one.text.match(/\S+/g)?.length ?? 0), 0);

/**
 * **The guard** (the spec's *sent text matches the novel word for word*):
 * only a quote found exactly in its own paragraph is kept, placed where it
 * is; anything else — a paraphrase, a quote from elsewhere, an unknown part —
 * is dropped and counted.
 */
export const guardSuggestions = (
  paragraphs: readonly { id: string; text: string }[],
  raw: readonly { elementId: string; quote: string; part: string; character?: string | null }[],
): { kept: Omit<AiSuggestion, 'id' | 'state'>[]; dropped: number } => {
  const kept: Omit<AiSuggestion, 'id' | 'state'>[] = [];
  let dropped = 0;
  for (const one of raw) {
    const paragraph = paragraphs.find((p) => p.id === one.elementId);
    const part = (AI_PARTS as readonly string[]).includes(one.part) ? (one.part as AiPart) : null;
    const quote = one.quote.trim();
    const start = paragraph && quote ? paragraph.text.indexOf(quote) : -1;
    if (!paragraph || !part || start < 0) {
      dropped += 1;
      continue;
    }
    kept.push({ elementId: one.elementId, start, end: start + quote.length, quote, part, character: one.character?.trim() || null });
  }
  return { kept, dropped };
};

const withAdaptation = (file: ProjectFile, adaptationId: string, change: (one: Adaptation) => Adaptation): ProjectFile => ({
  ...file,
  adaptations: (file.adaptations ?? []).map((one) => (one.id === adaptationId ? { ...change(one), updatedAt: new Date().toISOString() } : one)),
});

/** Turn the reading on or off for this project. Off, nothing is ever sent. */
export const setAiOn = (file: ProjectFile, adaptationId: string, on: boolean): ProjectFile =>
  withAdaptation(file, adaptationId, (one) => ({ ...one, aiOn: on }));

/** Keep a reading's suggestions, guarded against the paragraphs as they are now; a paragraph read again replaces its open ones. */
export const keepSuggestions = (file: ProjectFile, adaptationId: string, raw: AdaptationPartsAnswer['suggestions']): { file: ProjectFile; dropped: number } => {
  const adaptation = adaptationOf(file, adaptationId);
  if (!adaptation) return { file, dropped: raw.length };
  const ids = new Set(raw.map((one) => one.elementId));
  const paragraphs = file.beats.flatMap((beat) => beat.manuscript.elements).filter((one) => ids.has(one.id as string)).map((one) => ({ id: one.id as string, text: one.text }));
  const guarded = guardSuggestions(paragraphs, raw);
  return {
    file: withAdaptation(file, adaptationId, (one) => ({
      ...one,
      aiSuggestions: [
        ...(one.aiSuggestions ?? []).filter((s) => !(ids.has(s.elementId) && s.state === 'open')),
        ...guarded.kept.map((s) => ({ ...s, id: newId(), state: 'open' as const })),
      ],
    })),
    dropped: guarded.dropped,
  };
};

/** The open suggestions still on words that are there, in a chapter. */
export const openSuggestions = (novel: ProjectFile, adaptation: Adaptation, unitId?: string): AiSuggestion[] => {
  const inUnit = unitId ? new Set(beatsForUnit(novel, unitId as StructuralUnitId).flatMap((beat) => beat.manuscript.elements.map((one) => one.id as string))) : null;
  const text = new Map(novel.beats.flatMap((beat) => beat.manuscript.elements.map((one) => [one.id as string, one.text] as const)));
  return (adaptation.aiSuggestions ?? []).filter(
    (one) => one.state === 'open' && (!inUnit || inUnit.has(one.elementId)) && text.get(one.elementId)?.slice(one.start, one.end) === one.quote,
  );
};

/** Accept: sent with its part's label, exactly the words quoted. A setting needs its heading built, so the page sends that itself. */
export const acceptAiSuggestion = (file: ProjectFile, adaptationId: string, suggestionId: string): ProjectFile => {
  const adaptation = adaptationOf(file, adaptationId);
  const one = adaptation?.aiSuggestions?.find((s) => s.id === suggestionId);
  if (!adaptation || !one) return file;
  const sent = PART_LABEL[one.part] === 'scene_heading' ? file : sendPassage(file, adaptationId, { elementId: one.elementId, start: one.start, end: one.end, label: PART_LABEL[one.part] }).file;
  return markAiSuggestion(sent, adaptationId, suggestionId, 'accepted');
};

export const markAiSuggestion = (file: ProjectFile, adaptationId: string, suggestionId: string, state: AiSuggestion['state']): ProjectFile =>
  withAdaptation(file, adaptationId, (one) => ({
    ...one,
    aiSuggestions: (one.aiSuggestions ?? []).map((s) => (s.id === suggestionId ? { ...s, state } : s)),
  }));
