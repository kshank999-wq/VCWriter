import { describe, expect, it } from 'vitest';
import {
  addCharacter,
  addResearchItem,
  beatsForUnit,
  bringMaterialOver,
  buildProjectFromImport,
  changedParagraphs,
  createAdaptation,
  draftOf,
  exportScreenplay,
  followRename,
  followSceneMoves,
  keepSceneOrder,
  keepScreenplayName,
  keepScreenplayVersion,
  linkedScreenplayScenes,
  liveLinks,
  materialChanges,
  moveUnit,
  passageChanges,
  renameOffers,
  sceneMoveOffer,
  sendPassage,
  setDraft,
  setScreenplayVersion,
  textToProse,
  unitsInStoryOrder,
  unlinkChange,
  updateBeat,
  updateCharacter,
  updateFromNovel,
  type ProjectFile,
} from '../index.js';

/** Novel to screenplay, Phase 4: change tracking (the spec's Phase 4 acceptance tests and table). */

const NOVEL = `Chapter One

The kitchen was cold. Mara set the letter on the counter.

“You opened it,” Dell said.

Chapter Two

Morning came grey over the harbour.

Chapter Three

Dell drove to the coast alone.`;

const start = () => {
  let file = buildProjectFromImport(textToProse(NOVEL), { format: 'novel', title: 'The Letter', author: 'K' }).file;
  file = addCharacter(file, { name: 'Dell' });
  const made = createAdaptation(file);
  return { file: made.file, id: made.adaptation.id, dell: made.file.characters.find((one) => one.name === 'Dell')!.id as string };
};
const elements = (file: ProjectFile) => unitsInStoryOrder(file).flatMap((unit) => beatsForUnit(file, unit.id).flatMap((beat) => beat.manuscript.elements));
const para = (file: ProjectFile, words: string) => elements(file).find((one) => one.text.includes(words))!;
const range = (file: ProjectFile, words: string, part: string) => {
  const element = para(file, words);
  const at = element.text.indexOf(part);
  return { elementId: element.id as string, start: at, end: at + part.length };
};
const edit = (file: ProjectFile, words: string, change: (text: string) => string | null): ProjectFile => {
  const target = para(file, words);
  const beat = file.beats.find((one) => one.manuscript.elements.some((element) => element.id === target.id))!;
  const next = change(target.text);
  return updateBeat(file, beat.id, {
    manuscript: { elements: next === null ? beat.manuscript.elements.filter((one) => one.id !== target.id) : beat.manuscript.elements.map((one) => (one.id === target.id ? { ...one, text: next } : one)) },
  });
};
const screenplayLines = (file: ProjectFile) => elements(draftOf(file.adaptations[0]!)).map((one) => one.text);

const sent = () => {
  const { file: first, id, dell } = start();
  let file = sendPassage(first, id, { ...range(first, 'kitchen', 'The kitchen was cold.'), label: 'scene_heading' }).file;
  file = sendPassage(file, id, { ...range(file, 'kitchen', 'Mara set the letter on the counter.'), label: 'description' }).file;
  file = sendPassage(file, id, { ...range(file, 'You opened', '“You opened it,”'), label: 'dialogue', speakerId: dell }).file;
  return { file, id, dell };
};

describe('linked novel text is edited', () => {
  it('flags the link Changed, leaves the screenplay untouched, and works out the new words', () => {
    const { file: before, id } = sent();
    const file = edit(before, 'kitchen', (text) => text.replace('on the counter', 'face down on the counter'));
    expect(screenplayLines(file)).toEqual(screenplayLines(before));
    const changes = passageChanges(file, file.adaptations[0]!);
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({ kind: 'changed', oldText: 'Mara set the letter on the counter.', newText: 'Mara set the letter face down on the counter.', screenplayEdited: false });
    // The heading's words, untouched in the same paragraph, are not flagged.
    expect(changedParagraphs(file, file.adaptations[0]!).has(para(file, 'kitchen').id as string)).toBe(true);
    // Typing elsewhere in the paragraph flags nothing.
    expect(passageChanges(edit(before, 'kitchen', (text) => `${text} Outside, gulls.`), before.adaptations[0]!)).toEqual([]);
    expect(id).toBeTruthy();
  });

  it('Update brings the new words over in the screenplay’s conventions; Keep mine and Unlink clear the flag', () => {
    const { file: before, id } = sent();
    const file = edit(before, 'You opened', (text) => text.replace('“You opened it,”', '“You read it,”'));
    const [change] = passageChanges(file, file.adaptations[0]!);
    expect(change!.newText).toBe('“You read it,”');
    const updated = updateFromNovel(file, id, change!.key);
    expect(screenplayLines(updated)).toContain('You read it.');
    expect(screenplayLines(updated)).toContain('DELL');
    expect(passageChanges(updated, updated.adaptations[0]!)).toEqual([]);
    const kept = keepScreenplayVersion(file, id, change!.key);
    expect(screenplayLines(kept)).toContain('You opened it.');
    expect(passageChanges(kept, kept.adaptations[0]!)).toEqual([]);
    const unlinked = unlinkChange(file, id, change!.key);
    expect(passageChanges(unlinked, unlinked.adaptations[0]!)).toEqual([]);
    expect(screenplayLines(unlinked)).toContain('You opened it.');
  });

  it('never overwrites a screenplay edit without a choice', () => {
    const { file: before, id } = sent();
    // The writer reworks the line in the screenplay.
    const draft = draftOf(before.adaptations[0]!);
    const line = elements(draft).find((one) => one.text === 'Mara set the letter on the counter.')!;
    const beat = draft.beats.find((one) => one.manuscript.elements.some((element) => element.id === line.id))!;
    let file = setDraft(before, id, updateBeat(draft, beat.id, { manuscript: { elements: beat.manuscript.elements.map((one) => (one.id === line.id ? { ...one, text: 'MARA drops the letter.' } : one)) } }));
    file = edit(file, 'kitchen', (text) => text.replace('on the counter', 'on the table'));
    const [change] = passageChanges(file, file.adaptations[0]!);
    expect(change).toMatchObject({ screenplayEdited: true, screenplayText: 'MARA drops the letter.' });
    expect(screenplayLines(updateFromNovel(file, id, change!.key))).toContain('MARA drops the letter.');
    expect(screenplayLines(updateFromNovel(file, id, change!.key, { overwrite: true }))).toContain('Mara set the letter on the table.');
  });
});

describe('linked novel text is deleted', () => {
  it('keeps the screenplay line and marks it Source removed', () => {
    const { file: before } = sent();
    const file = edit(before, 'You opened', () => null);
    const changes = passageChanges(file, file.adaptations[0]!);
    expect(changes.map((one) => one.kind)).toEqual(['source_removed']);
    expect(screenplayLines(file)).toContain('You opened it.');
  });
});

describe('a scene marked Screenplay version', () => {
  it('raises no change flags, keeps its link, and shows what changed once the mark is off', () => {
    const { file: before, id } = sent();
    const [scene] = linkedScreenplayScenes(before.adaptations[0]!);
    let file = setScreenplayVersion(before, id, scene!.unitId, true);
    file = edit(file, 'kitchen', (text) => text.replace('on the counter', 'on the floor'));
    expect(passageChanges(file, file.adaptations[0]!)).toEqual([]);
    expect(liveLinks(file.adaptations[0]!).length).toBe(liveLinks(before.adaptations[0]!).length);
    file = setScreenplayVersion(file, id, scene!.unitId, false);
    expect(passageChanges(file, file.adaptations[0]!)).toHaveLength(1);
  });
});

describe('a novel scene is moved', () => {
  it('keeps links and offers, once, to move the screenplay scenes into the novel’s order', () => {
    const { file: first, id } = start();
    let file = sendPassage(first, id, { ...range(first, 'kitchen', 'The kitchen was cold.'), label: 'scene_heading' }).file;
    file = sendPassage(file, id, { ...range(file, 'Morning', 'Morning came grey'), label: 'scene_heading' }).file;
    file = sendPassage(file, id, { ...range(file, 'Dell drove', 'Dell drove to the coast'), label: 'scene_heading' }).file;
    expect(sceneMoveOffer(file, file.adaptations[0]!)).toBeNull();
    // Chapter Three moves to the front of the novel.
    const units = unitsInStoryOrder(file);
    file = moveUnit(file, { unitId: units[2]!.id, toTrackId: units[2]!.trackId, index: 0 });
    expect(sceneMoveOffer(file, file.adaptations[0]!)).not.toBeNull();
    const headings = (one: ProjectFile) => elements(draftOf(one.adaptations[0]!)).filter((line) => line.type === 'scene_heading').map((line) => line.text);
    expect(headings(file)).toEqual(['THE KITCHEN WAS COLD.', 'MORNING CAME GREY', 'DELL DROVE TO THE COAST']);
    const followed = followSceneMoves(file, id);
    expect(headings(followed)).toEqual(['DELL DROVE TO THE COAST', 'THE KITCHEN WAS COLD.', 'MORNING CAME GREY']);
    expect(sceneMoveOffer(followed, followed.adaptations[0]!)).toBeNull();
    const kept = keepSceneOrder(file, id);
    expect(headings(kept)).toEqual(headings(file));
    expect(sceneMoveOffer(kept, kept.adaptations[0]!)).toBeNull();
  });
});

describe('a character is renamed in the novel', () => {
  it('offers to rename the screenplay character and their cues; a screenplay rename never asks', () => {
    const { file: before, id, dell } = sent();
    // Renamed in the screenplay: no offer, and the novel is untouched.
    const draft = draftOf(before.adaptations[0]!);
    const played = draft.characters.find((one) => one.name === 'Dell')!;
    const renamedThere = setDraft(before, id, updateCharacter(draft, played.id, { name: 'Dellie' }));
    expect(renameOffers(renamedThere, renamedThere.adaptations[0]!)).toEqual([]);
    // Renamed in the novel: offered.
    const file = updateCharacter(before, dell as never, { name: 'Odell' });
    expect(renameOffers(file, file.adaptations[0]!)).toMatchObject([{ from: 'Dell', to: 'Odell' }]);
    const followed = followRename(file, id, dell);
    expect(draftOf(followed.adaptations[0]!).characters.find((one) => one.id === played.id)!.name).toBe('Odell');
    expect(screenplayLines(followed)).toContain('ODELL');
    expect(renameOffers(followed, followed.adaptations[0]!)).toEqual([]);
    const kept = keepScreenplayName(file, id, dell);
    expect(renameOffers(kept, kept.adaptations[0]!)).toEqual([]);
    expect(screenplayLines(kept)).toContain('DELL');
  });
});

describe('sending more Outliner, Research and Sculptor later', () => {
  it('lists what is new or changed since the export, brings over what is picked, and shows both when both changed', () => {
    let { file, id } = start();
    file = addResearchItem(file, { categoryId: file.researchCategories[0]!.id, title: 'The harbour', body: 'Grey stone.' });
    file = exportScreenplay(file, id, { path: '/x.vcw', novelPath: null, research: true, outlineAndSculptor: true }).file;
    expect(materialChanges(file, file.adaptations[0]!)).toEqual([]);
    // The novel gains an item and edits one.
    file = addResearchItem(file, { categoryId: file.researchCategories[0]!.id, title: 'The letter', body: 'Never opened.' });
    const harbour = file.researchItems.find((one) => one.title === 'The harbour')!;
    file = { ...file, researchItems: file.researchItems.map((one) => (one.id === harbour.id ? { ...one, body: 'Grey stone, black water.' } : one)) };
    const changes = materialChanges(file, file.adaptations[0]!);
    expect(changes.map((one) => [one.title, one.kind, one.both]).sort()).toEqual([
      ['The harbour', 'changed', false],
      ['The letter', 'new', false],
    ]);
    // Only what is picked comes over.
    const newKey = changes.find((one) => one.kind === 'new')!.key;
    let picked = bringMaterialOver(file, id, [newKey]);
    expect(draftOf(picked.adaptations[0]!).researchItems.map((one) => one.title)).toContain('The letter');
    expect(materialChanges(picked, picked.adaptations[0]!).map((one) => one.title)).toEqual(['The harbour']);
    // Edited in the screenplay too: both versions, and no overwrite without a choice.
    const draft = draftOf(picked.adaptations[0]!);
    picked = setDraft(picked, id, { ...draft, researchItems: draft.researchItems.map((one) => (one.id === harbour.id ? { ...one, body: 'Fog.' } : one)) });
    const both = materialChanges(picked, picked.adaptations[0]!)[0]!;
    expect(both).toMatchObject({ both: true, novelSummary: 'Grey stone, black water.', screenplaySummary: 'Fog.' });
    expect(draftOf(bringMaterialOver(picked, id, [both.key]).adaptations[0]!).researchItems.find((one) => one.id === harbour.id)!.body).toBe('Fog.');
    expect(draftOf(bringMaterialOver(picked, id, [both.key], [both.key]).adaptations[0]!).researchItems.find((one) => one.id === harbour.id)!.body).toBe('Grey stone, black water.');
  });
});
