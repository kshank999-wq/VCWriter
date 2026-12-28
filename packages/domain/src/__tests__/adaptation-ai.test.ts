import { describe, expect, it } from 'vitest';
import {
  acceptAiSuggestion,
  beatsForUnit,
  buildProjectFromImport,
  createAdaptation,
  draftOf,
  guardSuggestions,
  keepSuggestions,
  markAiSuggestion,
  openSuggestions,
  paragraphsForReading,
  sendPassage,
  setAiOn,
  textToProse,
  unitsInStoryOrder,
  wordsInParagraphs,
} from '../index.js';

/** Novel to screenplay, Phase 5: AI labels on existing text only (the spec's Phase 5 acceptance tests). */

const start = () => {
  const file = buildProjectFromImport(textToProse('Chapter One\n\nThe kitchen was cold and grey.\n\nMara set the letter down. She thought of her mother.\n\nYears ago, the house had been an inn.'), { format: 'novel', title: 'T', author: 'K' }).file;
  const made = createAdaptation(file);
  return { file: made.file, id: made.adaptation.id, unit: unitsInStoryOrder(made.file)[0]!.id as string };
};

describe('AI labels', () => {
  it('is off until turned on, and a reading is given only the chapter’s unhandled paragraphs, word for word', () => {
    const { file, id, unit } = start();
    expect(file.adaptations[0]!.aiOn).toBe(false);
    expect(setAiOn(file, id, true).adaptations[0]!.aiOn).toBe(true);
    const all = paragraphsForReading(file, file.adaptations[0]!, unit);
    expect(all.map((one) => one.text)).toEqual(['The kitchen was cold and grey.', 'Mara set the letter down. She thought of her mother.', 'Years ago, the house had been an inn.']);
    const first = all[0]!;
    const sent = sendPassage(file, id, { elementId: first.id, start: 0, end: first.text.length, label: 'description' }).file;
    expect(paragraphsForReading(sent, sent.adaptations[0]!, unit)).toHaveLength(2);
    expect(wordsInParagraphs(all)).toBe(24);
  });

  it('keeps only quotes found word for word in their own paragraph', () => {
    const { file, unit } = start();
    const paragraphs = paragraphsForReading(file, file.adaptations[0]!, unit);
    const [kitchen, letter, inn] = paragraphs;
    const guarded = guardSuggestions(paragraphs, [
      { elementId: letter!.id, quote: 'She thought of her mother.', part: 'thought' },
      { elementId: inn!.id, quote: 'Years ago, the house had been an inn.', part: 'backstory' },
      // A paraphrase, a quote from another paragraph, and an unknown part are dropped.
      { elementId: kitchen!.id, quote: 'The kitchen was chilly.', part: 'setting' },
      { elementId: kitchen!.id, quote: 'Mara set the letter down.', part: 'action' },
      { elementId: letter!.id, quote: 'Mara set the letter down.', part: 'plot twist' },
    ]);
    expect(guarded.dropped).toBe(3);
    expect(guarded.kept.map((one) => [one.part, one.quote, letter!.text.slice(one.start, one.end) === one.quote || inn!.text.slice(one.start, one.end) === one.quote])).toEqual([
      ['thought', 'She thought of her mother.', true],
      ['backstory', 'Years ago, the house had been an inn.', true],
    ]);
  });

  it('accepting sends exactly the quoted words with the part’s label; rejecting leaves them', () => {
    const { file, id, unit } = start();
    const paragraphs = paragraphsForReading(file, file.adaptations[0]!, unit);
    const kept = keepSuggestions(file, id, [
      { elementId: paragraphs[1]!.id, quote: 'Mara set the letter down.', part: 'action' },
      { elementId: paragraphs[1]!.id, quote: 'She thought of her mother.', part: 'thought' },
    ]).file;
    const open = openSuggestions(kept, kept.adaptations[0]!, unit);
    expect(open).toHaveLength(2);
    const accepted = acceptAiSuggestion(kept, id, open[0]!.id);
    const draft = draftOf(accepted.adaptations[0]!);
    const lines = unitsInStoryOrder(draft).flatMap((u) => beatsForUnit(draft, u.id).flatMap((b) => b.manuscript.elements.map((e) => [e.type, e.text])));
    expect(lines).toEqual([['action', 'Mara set the letter down.']]);
    // The novel is untouched.
    expect(accepted.beats).toEqual(kept.beats);
    const rejected = markAiSuggestion(accepted, id, open[1]!.id, 'rejected');
    expect(openSuggestions(rejected, rejected.adaptations[0]!, unit)).toEqual([]);
  });
});
