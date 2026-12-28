import { describe, expect, it } from 'vitest';
import {
  addCharacter,
  addItem,
  breakdown,
  buildProjectFromImport,
  createAdaptation,
  createBoard,
  createOutline,
  addNode,
  draftChangedSinceSync,
  draftOf,
  ensureCharacter,
  exportScreenplay,
  introductionCandidates,
  isWritersAct,
  linkCharacter,
  misplacedIntroductions,
  passageStatus,
  placeIntroduction,
  recordSync,
  resolveAnchor,
  sendPassage,
  setDraft,
  textToProse,
  unitsInStoryOrder,
  beatsForUnit,
  updateBeat,
  updateCharacter,
  unlinkedCopy,
  addResearchItem,
  type ProjectFile,
} from '../index.js';

/**
 * Novel to screenplay, Phase 1 (the adaptation spec, from Ken, 24 December
 * 2026). The acceptance tests that are about the rules, one by one.
 */

const NOVEL = `Chapter One

Mara set the letter on the counter. The kitchen was cold.

“You opened it,” Dell said quietly from the doorway.

She thought of her mother, who had never once apologised.

Chapter Two

Morning. Dell drove to the coast alone.`;

const novel = (): ProjectFile => {
  let file = buildProjectFromImport(textToProse(NOVEL), { format: 'novel', title: 'The Letter', author: 'K' }).file;
  file = addCharacter(file, { name: 'Mara Quinn', description: 'Thirty-four, a postmistress.' });
  file = addCharacter(file, { name: 'Dell', description: 'Her brother.' });
  const mara = file.characters.find((one) => one.name === 'Mara Quinn')!;
  file = updateCharacter(file, mara.id, { role: 'Lead', aliases: ['Mara'], background: { age: '30s', look: 'Ink on her fingers', history: '' } });
  return file;
};

const paragraphs = (file: ProjectFile) =>
  unitsInStoryOrder(file).flatMap((unit) => beatsForUnit(file, unit.id).flatMap((beat) => beat.manuscript.elements));
const para = (file: ProjectFile, words: string) => paragraphs(file).find((one) => one.text.includes(words))!;
const manuscriptText = (file: ProjectFile) => paragraphs(file).map((one) => `${one.id}:${one.text}`).join('\n');
const screenplayLines = (file: ProjectFile, id: string) => {
  const draft = draftOf(file.adaptations.find((one) => one.id === id)!);
  return unitsInStoryOrder(draft).flatMap((unit) => beatsForUnit(draft, unit.id).flatMap((beat) => beat.manuscript.elements.map((one) => [one.type, one.text])));
};
const range = (file: ProjectFile, words: string, part: string) => {
  const element = para(file, words);
  const start = element.text.indexOf(part);
  return { elementId: element.id as string, start, end: start + part.length };
};

describe('sending a passage', () => {
  it('copies, leaving the novel text identical character for character, and formats it for its label', () => {
    const made = createAdaptation(novel());
    const id = made.adaptation.id;
    const before = manuscriptText(made.file);
    let file = made.file;
    file = sendPassage(file, id, { ...range(file, 'Mara set', 'The kitchen was cold.'), label: 'scene_heading' }).file;
    file = sendPassage(file, id, { ...range(file, 'Mara set', 'Mara set the letter on the counter.'), label: 'description' }).file;
    expect(manuscriptText(file)).toBe(before);
    expect(screenplayLines(file, id)).toEqual([
      ['scene_heading', 'THE KITCHEN WAS COLD.'],
      ['action', 'Mara set the letter on the counter.'],
    ]);
  });

  it('splits one paragraph into description, character and dialogue, the speaker made once and reused', () => {
    const made = createAdaptation(novel());
    const id = made.adaptation.id;
    const dell = made.file.characters.find((one) => one.name === 'Dell')!;
    let file = made.file;
    file = sendPassage(file, id, { ...range(file, 'You opened it', 'from the doorway'), label: 'description' }).file;
    const first = sendPassage(file, id, { ...range(file, 'You opened it', '“You opened it,”'), label: 'dialogue', speakerId: dell.id as string });
    file = first.file;
    expect(first.createdCharacterId).not.toBeNull();
    file = sendPassage(file, id, { ...range(file, 'You opened it', 'quietly'), label: 'parenthetical', speakerId: dell.id as string }).file;
    const again = sendPassage(file, id, { ...range(file, 'Morning. Dell', 'Dell drove to the coast alone.'), label: 'dialogue', speakerId: dell.id as string });
    file = again.file;
    expect(again.createdCharacterId).toBeNull();
    const draft = draftOf(file.adaptations[0]!);
    expect(draft.characters.filter((one) => one.name === 'Dell')).toHaveLength(1);
    const lines = screenplayLines(file, id);
    expect(lines.slice(0, 4)).toEqual([
      ['action', 'from the doorway'],
      ['character', 'DELL'],
      ['dialogue', 'You opened it.'],
      ['parenthetical', '(quietly)'],
    ]);
    expect(passageStatus(file.adaptations[0]!, para(file, 'You opened it').id as string)).toBe('sent');
    expect(passageStatus(file.adaptations[0]!, para(file, 'She thought').id as string)).toBe('unhandled');
  });

  it('records a skip, and returns a passage to unhandled when its screenplay element is deleted', () => {
    const made = createAdaptation(novel());
    const id = made.adaptation.id;
    let file = sendPassage(made.file, id, { ...range(made.file, 'She thought', 'She thought of her mother'), label: 'skip' }).file;
    expect(passageStatus(file.adaptations[0]!, para(file, 'She thought').id as string)).toBe('skipped');
    file = sendPassage(file, id, { ...range(file, 'Mara set', 'Mara set the letter'), label: 'description' }).file;
    expect(passageStatus(file.adaptations[0]!, para(file, 'Mara set').id as string)).toBe('sent');
    const draft = draftOf(file.adaptations[0]!);
    const emptied = draft.beats.reduce((one, beat) => updateBeat(one, beat.id, { manuscript: { elements: [] } }), draft);
    file = setDraft(file, id, emptied);
    expect(passageStatus(file.adaptations[0]!, para(file, 'Mara set').id as string)).toBe('unhandled');
  });

  it('is an undoable act', () => {
    const made = createAdaptation(novel());
    const after = sendPassage(made.file, made.adaptation.id, { ...range(made.file, 'Mara set', 'Mara set'), label: 'description' }).file;
    expect(isWritersAct(made.file, after)).toBe(true);
    // The sync bookkeeping is not.
    expect(isWritersAct(after, recordSync(after, made.adaptation.id, 'abc'))).toBe(false);
  });
});

describe('anchors', () => {
  it('still point at the right words after 1,000 words are typed above them', () => {
    const made = createAdaptation(novel());
    const id = made.adaptation.id;
    let file = sendPassage(made.file, id, { ...range(made.file, 'Morning. Dell', 'Dell drove to the coast'), label: 'description' }).file;
    const link = file.adaptations[0]!.links[0]!;
    // A thousand words typed into an earlier paragraph, and more in front of the words in their own.
    const first = para(file, 'Mara set');
    const beat = file.beats.find((one) => one.manuscript.elements.some((element) => element.id === first.id))!;
    file = updateBeat(file, beat.id, { manuscript: { elements: beat.manuscript.elements.map((element) => (element.id === first.id ? { ...element, text: `${'word '.repeat(1000)}${element.text}` } : element)) } });
    const own = para(file, 'Morning. Dell');
    const ownBeat = file.beats.find((one) => one.manuscript.elements.some((element) => element.id === own.id))!;
    file = updateBeat(file, ownBeat.id, { manuscript: { elements: ownBeat.manuscript.elements.map((element) => (element.id === own.id ? { ...element, text: `It was early. ${element.text}` } : element)) } });
    const at = resolveAnchor(file, link.anchor)!;
    expect(para(file, 'Morning. Dell').text.slice(at.start, at.end)).toBe('Dell drove to the coast');
  });
});

describe('characters', () => {
  it('carry every filled-in field across, and a screenplay rename or merge leaves the novel\'s list alone', () => {
    const made = createAdaptation(novel());
    const id = made.adaptation.id;
    const mara = made.file.characters.find((one) => one.name === 'Mara Quinn')!;
    const dell = made.file.characters.find((one) => one.name === 'Dell')!;
    let file = ensureCharacter(made.file, id, mara.id as string).file;
    const copy = draftOf(file.adaptations[0]!).characters[0]!;
    expect(copy).toMatchObject({ name: 'Mara Quinn', role: 'Lead', aliases: ['Mara'], description: 'Thirty-four, a postmistress.', background: { age: '30s', look: 'Ink on her fingers' } });
    expect(copy.id).not.toBe(mara.id);
    // Renamed for the screen, and Dell merged into her.
    const draft = draftOf(file.adaptations[0]!);
    file = setDraft(file, id, updateCharacter(draft, copy.id, { name: 'MARA' }));
    file = linkCharacter(file, id, dell.id as string, copy.id as string);
    expect(file.characters.map((one) => one.name)).toEqual(['Mara Quinn', 'Dell']);
    const line = sendPassage(file, id, { ...range(file, 'Morning. Dell', 'Dell drove'), label: 'dialogue', speakerId: dell.id as string });
    expect(line.createdCharacterId).toBeNull();
    expect(screenplayLines(line.file, id)).toContainEqual(['character', 'MARA']);
  });

  it('places a confirmed introduction at the first appearance, the name in capitals with the age', () => {
    const made = createAdaptation(novel());
    const id = made.adaptation.id;
    const mara = made.file.characters.find((one) => one.name === 'Mara Quinn')!;
    let file = sendPassage(made.file, id, { ...range(made.file, 'Mara set', 'The kitchen was cold.'), label: 'scene_heading' }).file;
    file = sendPassage(file, id, { ...range(file, 'You opened it', '“You opened it,”'), label: 'dialogue', speakerId: mara.id as string }).file;
    const candidates = introductionCandidates(file, mara.id as string);
    const likeliest = candidates.find((one) => one.likeliest)!;
    expect(likeliest.text).toContain('Mara set the letter');
    file = placeIntroduction(file, id, mara.id as string, [range(file, 'Mara set', 'Mara set the letter on the counter.')]);
    const lines = screenplayLines(file, id);
    expect(lines.slice(0, 3)).toEqual([
      ['scene_heading', 'THE KITCHEN WAS COLD.'],
      ['action', 'MARA QUINN (30s) set the letter on the counter.'],
      ['character', 'MARA QUINN'],
    ]);
    expect(file.adaptations[0]!.characterLinks[0]!.introductionStatus).toBe('done');
    expect(misplacedIntroductions(file.adaptations[0]!)).toEqual([]);
  });
});

describe('the Breakdown', () => {
  it('lists every labelled item under its own novel scene, in an imported novel', () => {
    const made = createAdaptation(novel());
    const id = made.adaptation.id;
    const dell = made.file.characters.find((one) => one.name === 'Dell')!;
    let file = sendPassage(made.file, id, { ...range(made.file, 'Mara set', 'Mara set the letter'), label: 'description' }).file;
    file = sendPassage(file, id, { ...range(file, 'You opened it', '“You opened it,”'), label: 'dialogue', speakerId: dell.id as string }).file;
    file = sendPassage(file, id, { ...range(file, 'She thought', 'She thought'), label: 'skip' }).file;
    file = sendPassage(file, id, { ...range(file, 'Morning. Dell', 'Morning.'), label: 'scene_heading' }).file;
    const scenes = breakdown(file, file.adaptations[0]!);
    expect(scenes).toHaveLength(2);
    // A line of dialogue brings its cue with it, listed once.
    expect(scenes[0]!.items.map((one) => one.kind).sort()).toEqual(['description', 'dialogue', 'skipped']);
    expect(scenes[0]!.unhandled).toBe(0);
    expect(scenes[1]!.items.map((one) => one.kind)).toEqual(['setting']);
  });
});

describe('the linked screenplay file', () => {
  const withMaterial = () => {
    let file = novel();
    file = addResearchItem(file, { categoryId: file.researchCategories[0]!.id, title: 'The letter', body: 'Never opened in the book.' });
    const outline = createOutline(file);
    file = addItem(outline.file, outline.outline.id, { kind: 'note', title: 'Keep the letter sealed' }).file;
    const board = createBoard(file, { name: 'Map' });
    file = addNode(board.file, board.board.id, { kind: 'plot_point', title: 'The letter arrives' }).file;
    return file;
  };

  it('carries the Outliner, Research and Sculptor as separate copies, and knows where it came from', () => {
    const made = createAdaptation(withMaterial());
    const id = made.adaptation.id;
    const exported = exportScreenplay(made.file, id, { path: '/drive/The Letter (screenplay).vcw', novelPath: '/drive/The Letter.vcw', research: true, outlineAndSculptor: true });
    const screenplay = exported.screenplay;
    expect(screenplay.project.format).toBe('screenplay');
    expect(screenplay.adaptedFrom).toMatchObject({ novelTitle: 'The Letter', novelPath: '/drive/The Letter.vcw' });
    expect(screenplay.researchItems.map((one) => one.title)).toContain('The letter');
    expect(screenplay.outlines[0]!.items.map((one) => one.title)).toEqual(['Keep the letter sealed']);
    expect(screenplay.boards[0]!.nodes.map((one) => one.title)).toContain('The letter arrives');
    // Separate copies: editing the screenplay's leaves the novel's.
    const edited = { ...screenplay, researchItems: screenplay.researchItems.map((one) => ({ ...one, title: 'Changed' })) };
    expect(exported.file.researchItems.map((one) => one.title)).toContain('The letter');
    expect(edited.researchItems.every((one) => one.title === 'Changed')).toBe(true);
    // Later sends go into the same draft, and the export is not repeated.
    expect(exported.file.adaptations[0]!.screenplayPath).toBe('/drive/The Letter (screenplay).vcw');
    expect(unlinkedCopy(screenplay).adaptedFrom).toBeNull();
  });

  it('leaves Research out when it is unticked, and knows when the draft needs writing again', () => {
    const made = createAdaptation(withMaterial());
    const id = made.adaptation.id;
    let file = exportScreenplay(made.file, id, { path: '/x.vcw', novelPath: null, research: false, outlineAndSculptor: true }).file;
    expect(draftOf(file.adaptations[0]!).researchItems.map((one) => one.title)).not.toContain('The letter');
    file = recordSync(file, id, 'h1');
    expect(draftChangedSinceSync(file, id)).toBe(false);
    file = sendPassage(file, id, { ...range(file, 'Mara set', 'Mara set'), label: 'description' }).file;
    expect(draftChangedSinceSync(file, id)).toBe(true);
  });
});

describe('a scene heading built from its parts', () => {
  it('sends INT./EXT., the place and the time, which the track reads back', async () => {
    const { sceneHeadingOf } = await import('../index.js');
    const made = createAdaptation(novel());
    const file = sendPassage(made.file, made.adaptation.id, {
      ...range(made.file, 'Mara set', 'The kitchen was cold.'),
      label: 'scene_heading',
      heading: { setting: 'INT.', place: 'the kitchen', time: 'NIGHT' },
    }).file;
    const draft = draftOf(file.adaptations[0]!);
    expect(screenplayLines(file, made.adaptation.id)[0]).toEqual(['scene_heading', 'INT. THE KITCHEN - NIGHT']);
    expect(sceneHeadingOf(draft, unitsInStoryOrder(draft)[0]!.id)).toEqual({ setting: 'INT.', place: 'THE KITCHEN', time: 'NIGHT' });
    expect(passageStatus(file.adaptations[0]!, para(file, 'Mara set').id as string)).toBe('sent');
  });
});

describe('a speaker picked as the line is sent', () => {
  it('takes a character made in the screenplay alone, and leaves the novel’s list alone', async () => {
    const { addScreenplayCharacter } = await import('../index.js');
    const made = createAdaptation(novel());
    const named = addScreenplayCharacter(made.file, made.adaptation.id, 'Christian');
    expect(named.file.characters.map((one) => one.name)).toEqual(made.file.characters.map((one) => one.name));
    const sent = sendPassage(named.file, made.adaptation.id, {
      ...range(named.file, 'You opened', '“You opened it,”'),
      label: 'dialogue',
      screenplaySpeakerId: named.characterId,
    }).file;
    expect(screenplayLines(sent, made.adaptation.id)).toEqual([
      ['character', 'CHRISTIAN'],
      ['dialogue', 'You opened it.'],
    ]);
    // The same name again is the same person.
    expect(addScreenplayCharacter(sent, made.adaptation.id, 'christian').characterId).toBe(named.characterId);
  });
});
