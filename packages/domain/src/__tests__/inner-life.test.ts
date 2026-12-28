import { describe, expect, it } from 'vitest';
import {
  addCharacter,
  addMustShowItem,
  beatsForUnit,
  buildProjectFromImport,
  createAdaptation,
  draftOf,
  exportScreenplay,
  forgetLostTags,
  isWritersAct,
  lostTags,
  mustShowStatus,
  neighbouringOpenNotes,
  notePlace,
  notesInOrder,
  noteStatus,
  passageStatus,
  sendPassage,
  setDraft,
  setNoteAnswers,
  solveNote,
  starAnswer,
  starredIdea,
  breakdown,
  tagMustShow,
  textToProse,
  unitsInStoryOrder,
  unusedByCharacter,
  updateBeat,
  updateMustShowItem,
  parseProjectFile,
  type InnerLifeAnswer,
  type ProjectFile,
} from '../index.js';

/**
 * Novel to screenplay, Phase 2: inner life on screen and the Must show list
 * (the adaptation spec's Phase 2 acceptance tests, the ones about rules).
 */

const NOVEL = `Chapter One

Mara set the letter on the counter.

She thought of her mother, who had never once apologised.

“You opened it,” Dell said.

She wondered whether Dell had always hated her.`;

const start = () => {
  let file = buildProjectFromImport(textToProse(NOVEL), { format: 'novel', title: 'The Letter', author: 'K' }).file;
  file = addCharacter(file, { name: 'Mara' });
  const made = createAdaptation(file);
  return { file: made.file, id: made.adaptation.id, mara: made.file.characters.find((one) => one.name === 'Mara')!.id as string };
};
const para = (file: ProjectFile, words: string) =>
  unitsInStoryOrder(file)
    .flatMap((unit) => beatsForUnit(file, unit.id).flatMap((beat) => beat.manuscript.elements))
    .find((one) => one.text.includes(words))!;
const whole = (file: ProjectFile, words: string) => {
  const element = para(file, words);
  return { elementId: element.id as string, start: 0, end: element.text.length };
};
const lines = (draft: ProjectFile) =>
  unitsInStoryOrder(draft).flatMap((unit) => beatsForUnit(draft, unit.id).flatMap((beat) => beat.manuscript.elements));

const withThoughts = () => {
  const { file: first, id, mara } = start();
  let file = sendPassage(first, id, { ...whole(first, 'Mara set'), label: 'description' }).file;
  file = sendPassage(file, id, { ...whole(file, 'She thought'), label: 'thought', speakerId: mara }).file;
  file = sendPassage(file, id, { ...whole(file, 'You opened'), label: 'description' }).file;
  file = sendPassage(file, id, { ...whole(file, 'She wondered'), label: 'thought', speakerId: mara }).file;
  return { file, id, mara };
};

describe('a passage labelled Thought', () => {
  it('becomes a note at the right point, word for word, and is no line of the script', () => {
    const { file, id } = withThoughts();
    const draft = draftOf(file.adaptations[0]!);
    const [first, second] = notesInOrder(draft);
    expect(first!.passage).toBe('She thought of her mother, who had never once apologised.');
    const script = lines(draft);
    expect(script.map((one) => one.text)).toEqual(['Mara set the letter on the counter.', '“You opened it,” Dell said.']);
    // After the line it followed in the novel.
    expect(notePlace(draft, first!)).toEqual({ elementId: script[0]!.id, where: 'after' });
    expect(notePlace(draft, second!)).toEqual({ elementId: script[1]!.id, where: 'after' });
    // Nothing a print, PDF or document is made from carries it.
    expect(script.some((one) => one.text.includes('apologised'))).toBe(false);
    // The novel paragraph reads Sent, and the Breakdown lists it under Thoughts.
    expect(passageStatus(file.adaptations[0]!, para(file, 'She thought').id as string)).toBe('sent');
    expect(breakdown(file, file.adaptations[0]!)[0]!.items.filter((one) => one.kind === 'thoughts')).toHaveLength(2);
    expect(id).toBeTruthy();
  });

  it('puts every new note on its character’s Must show list without being added by hand', () => {
    const { file, mara } = withThoughts();
    const draft = draftOf(file.adaptations[0]!);
    const screenplayMara = draft.characters.find((one) => one.name === 'Mara')!.id as string;
    expect(draft.mustShowItems.filter((item) => item.characterId === screenplayMara).map((item) => item.text)).toEqual([
      'She thought of her mother, who had never once apologised.',
      'She wondered whether Dell had always hated her.',
    ]);
    expect(mara).not.toBe(screenplayMara);
  });
});

describe('the Inner life dialog and list', () => {
  it('keeps the answers, starred or not, and steps through the open notes', () => {
    const { file } = withThoughts();
    let draft = draftOf(file.adaptations[0]!);
    const [first, second] = notesInOrder(draft);
    const answers: InnerLifeAnswer[] = [
      { id: 'a', prompt: 'object', text: 'She keeps the letter in her coat.', starred: false },
      { id: 'b', prompt: 'behaviour', text: 'She will not sit in her mother’s chair.', starred: false },
      { id: 'c', prompt: 'cut', text: '', starred: false },
    ];
    draft = setNoteAnswers(draft, first!.id, starAnswer(answers, 'b'));
    const saved = draft.innerLifeNotes.find((one) => one.id === first!.id)!;
    expect(saved.answers.map((one) => one.id)).toEqual(['a', 'b']);
    expect(starredIdea(saved)!.text).toBe('She will not sit in her mother’s chair.');
    expect(neighbouringOpenNotes(draft, first!.id)).toEqual({ previous: null, next: second!.id });
  });

  it('solving links the note to the line that replaced it, and uses its Must show item', () => {
    const { file } = withThoughts();
    let draft = draftOf(file.adaptations[0]!);
    const [first] = notesInOrder(draft);
    // The writer writes the line at the note.
    const beat = draft.beats.find((one) => one.manuscript.elements.some((element) => element.id === notePlace(draft, first!)!.elementId))!;
    const line = { id: 'line-1', type: 'action' as const, text: 'Mara walks past the armchair without looking at it.', characterId: null, attributes: {} };
    draft = updateBeat(draft, beat.id, { manuscript: { elements: [beat.manuscript.elements[0]!, line, ...beat.manuscript.elements.slice(1)] } });
    draft = solveNote(draft, first!.id, 'line-1');
    const solved = draft.innerLifeNotes.find((one) => one.id === first!.id)!;
    expect(noteStatus(draft, solved)).toBe('solved');
    expect(mustShowStatus(draft, draft.mustShowItems.find((item) => item.noteId === first!.id)!)).toBe('used');
    // Delete the line, and the note is open again.
    draft = updateBeat(draft, beat.id, { manuscript: { elements: beat.manuscript.elements } });
    expect(noteStatus(draft, draft.innerLifeNotes.find((one) => one.id === first!.id)!)).toBe('open');
  });
});

describe('the Must show list', () => {
  it('is Used when script text is tagged, Check when it is rewritten, and Not used with a notice when it is deleted', () => {
    const { file } = withThoughts();
    let draft = draftOf(file.adaptations[0]!);
    const mara = draft.characters.find((one) => one.name === 'Mara')!.id as string;
    const added = addMustShowItem(draft, { characterId: mara, text: 'Her temper' });
    draft = added.file;
    expect(mustShowStatus(draft, added.item)).toBe('not_used');
    const target = lines(draft)[1]!;
    draft = tagMustShow(draft, added.item.id, { elementId: target.id as string, start: 0, end: 16 });
    const item = () => draft.mustShowItems.find((one) => one.id === added.item.id)!;
    expect(item().tags[0]!.quote).toBe('“You opened it,”');
    expect(mustShowStatus(draft, item())).toBe('used');
    // Rewritten: Check.
    const beat = () => draft.beats.find((one) => one.manuscript.elements.some((element) => element.id === target.id))!;
    draft = updateBeat(draft, beat().id, { manuscript: { elements: beat().manuscript.elements.map((one) => (one.id === target.id ? { ...one, text: 'You read my letter.' } : one)) } });
    expect(mustShowStatus(draft, item())).toBe('check');
    // Deleted: Not used, and the app says so.
    draft = updateBeat(draft, beat().id, { manuscript: { elements: beat().manuscript.elements.filter((one) => one.id !== target.id) } });
    expect(mustShowStatus(draft, item())).toBe('not_used');
    expect(lostTags(draft).map((one) => one.quote)).toEqual(['“You opened it,”']);
    draft = forgetLostTags(draft);
    expect(lostTags(draft)).toEqual([]);
  });

  it('the final check lists every unused item by character, leaving out what was let go', () => {
    const { file } = withThoughts();
    let draft = draftOf(file.adaptations[0]!);
    const extra = addMustShowItem(draft, { characterId: null, text: 'The house is too big for one' });
    draft = extra.file;
    const [firstItem] = draft.mustShowItems;
    draft = updateMustShowItem(draft, firstItem!.id, { leftOut: true });
    const check = unusedByCharacter(draft);
    expect(check.map((group) => [group.name, group.items.map((item) => item.text)])).toEqual([
      ['Mara', ['She wondered whether Dell had always hated her.']],
      ['', ['The house is too big for one']],
    ]);
  });

  it('is kept in the linked file, readable with the novel closed, and editing it is an undoable act', () => {
    const { file, id } = withThoughts();
    const exported = exportScreenplay(file, id, { path: '/x.vcw', novelPath: null, research: false, outlineAndSculptor: false }).screenplay;
    const reopened = parseProjectFile(JSON.parse(JSON.stringify(exported)));
    expect(reopened.innerLifeNotes).toHaveLength(2);
    expect(reopened.mustShowItems).toHaveLength(2);
    const changed = setDraft(file, id, addMustShowItem(draftOf(file.adaptations[0]!), { characterId: null, text: 'x' }).file);
    expect(isWritersAct(file, changed)).toBe(true);
  });
});

describe('a Thought in its scene’s notes', () => {
  it('files a note under the screenplay scene, waiting there until it is used', async () => {
    const { noteUsed } = await import('../index.js');
    const { file } = withThoughts();
    const draft = draftOf(file.adaptations[0]!);
    const notes = draft.researchItems.filter((item) => item.title.startsWith('Thought:'));
    expect(notes.map((item) => item.body)).toEqual([
      'She thought of her mother, who had never once apologised.',
      'She wondered whether Dell had always hated her.',
    ]);
    expect(notes.every((item) => !noteUsed(draft, item))).toBe(true);
    // Filed under the scene the thought is in.
    const scene = draft.innerLifeNotes[0]!.unitId;
    expect(notes.every((item) => item.place?.type === 'unit' && item.place.id === scene)).toBe(true);
  });
});
