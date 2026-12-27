import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  acceptConfident,
  acceptLine,
  addCharacter,
  addResearchItem,
  addSceneHeading,
  beatsForUnit,
  buildProjectFromImport,
  correctSpeaker,
  createAdaptation,
  detectDialogue,
  draftOf,
  finishPass,
  isWritersAct,
  quotedSpans,
  rejectLine,
  setDialogueStyle,
  setNarrator,
  setSuggestParentheticals,
  suggestedHeading,
  textToProse,
  todaysWriting,
  unitsInStoryOrder,
  updateBeat,
  updateCharacter,
  type ProjectFile,
} from '../index.js';

/** Novel to screenplay, Phase 3: dialogue and speakers by rules (the spec's Phase 3 acceptance tests). */

const setUp = (text: string, people: string[]) => {
  let file = buildProjectFromImport(textToProse(text), { format: 'novel', title: 'T', author: 'K' }).file;
  for (const name of people) file = addCharacter(file, { name });
  const made = createAdaptation(file);
  const id = (name: string) => made.file.characters.find((one) => one.name === name)!.id as string;
  return { file: made.file, adaptationId: made.adaptation.id, id };
};
const lines = (file: ProjectFile) => detectDialogue(file, file.adaptations[0]!);
const screenplay = (file: ProjectFile) => {
  const draft = draftOf(file.adaptations[0]!);
  return unitsInStoryOrder(draft).flatMap((unit) => beatsForUnit(draft, unit.id).flatMap((beat) => beat.manuscript.elements.map((one) => [one.type, one.text])));
};

afterEach(() => vi.unstubAllGlobals());

describe('tagged dialogue', () => {
  it('gets the right speaker for every character on the list, however the tag is written', () => {
    const { file, id } = setUp(
      `Chapter One

“You opened it,” Dell said quietly from the doorway.

“I did,” said Mara.

Mr. Jaggers bit his forefinger and said, “Then we begin.”

“Mind your manners,” Mrs. Joe snapped.

“All right, Pip,” Joe whispered.

“Never,” cried the convict.`,
      ['Dell', 'Mara', 'Mr. Jaggers', 'Mrs. Joe', 'Joe', 'The convict'],
    );
    const found = lines(file);
    expect(found.map((one) => [one.spoken, one.speakerId, one.confidence])).toEqual([
      ['You opened it,', id('Dell'), 'confident'],
      ['I did,', id('Mara'), 'confident'],
      ['Then we begin.', id('Mr. Jaggers'), 'confident'],
      ['Mind your manners,', id('Mrs. Joe'), 'confident'],
      ['All right, Pip,', id('Joe'), 'confident'],
      ['Never,', id('The convict'), 'confident'],
    ]);
    expect(found[0]!.manner?.word).toBe('quietly');
  });

  it('knows a speaker by an alias, and keeps the rest of their words in the paragraph', () => {
    let { file, id } = setUp(
      `Chapter One

“Come here,” said the Captain. “Now.”`,
      ['Ahab'],
    );
    file = updateCharacter(file, id('Ahab') as never, { aliases: ['the Captain'] });
    expect(lines(file).map((one) => [one.spoken, one.speakerId, one.confidence, one.reason])).toEqual([
      ['Come here,', id('Ahab'), 'confident', 'tagged'],
      ['Now.', id('Ahab'), 'confident', 'continued'],
    ]);
  });
});

describe('names that could be two people', () => {
  it('gives a bare “Joe” to Joe Gargery, not Mrs. Joe, and “I said” to the narrator once named', () => {
    const { file, adaptationId, id } = setUp(
      `Chapter One

“Where have you been?” said Mrs. Joe.

“Out,” said Joe.

“Nowhere,” I said.`,
      ['Pip', 'Joe Gargery', 'Mrs. Joe'],
    );
    const found = lines(file);
    expect(found.slice(0, 2).map((one) => one.speakerId)).toEqual([id('Mrs. Joe'), id('Joe Gargery')]);
    expect(found[2]).toMatchObject({ confidence: 'check' });
    const narrated = setNarrator(file, adaptationId, id('Pip'));
    expect(lines(narrated)[2]).toMatchObject({ speakerId: id('Pip'), confidence: 'confident', reason: 'tagged' });
  });
});

describe('speakers the app can only suggest', () => {
  it('marks he said, a name nearby and alternating turns Check, and never bulk accepts them in a scene of three', () => {
    const { file, adaptationId, id } = setUp(
      `Chapter One

Ann, Ben and Cal sat round the table.

“Pass the salt,” Ann said.

“Here,” said Ben.

“Thanks.”

“You’re welcome.”

Cal frowned. “Stop it.”

“Stop what?” he asked.`,
      ['Ann', 'Ben', 'Cal'],
    );
    const found = lines(file);
    const by = (words: string) => found.find((one) => one.spoken.startsWith(words))!;
    expect(by('Thanks')).toMatchObject({ speakerId: id('Ann'), confidence: 'check', reason: 'alternating' });
    expect(by('You’re welcome')).toMatchObject({ speakerId: id('Ben'), confidence: 'check', reason: 'alternating' });
    expect(by('Stop it')).toMatchObject({ speakerId: id('Cal'), confidence: 'check', reason: 'named_nearby' });
    expect(by('Stop what')).toMatchObject({ confidence: 'check', reason: 'pronoun' });
    // Bulk accept takes only the two tagged lines.
    const accepted = acceptConfident(file, adaptationId, found);
    expect(screenplay(accepted)).toEqual([
      ['character', 'ANN'],
      ['dialogue', 'Pass the salt.'],
      ['character', 'BEN'],
      ['dialogue', 'Here.'],
    ]);
    // One act: undone in one step.
    expect(isWritersAct(file, accepted)).toBe(true);
    expect(lines(accepted).map((one) => one.spoken)).not.toContain('Pass the salt,');
  });

  it('re-evaluates the untagged lines after a corrected speaker', () => {
    const { file, adaptationId, id } = setUp(
      `Chapter One

“Morning,” Ann said.

“Is it?”

“It was.”`,
      ['Ann', 'Ben'],
    );
    const before = lines(file);
    expect(before[1]!.speakerId).toBeNull();
    const corrected = correctSpeaker(file, adaptationId, before[1]!.key, id('Ben'));
    const after = lines(corrected);
    expect(after[1]).toMatchObject({ speakerId: id('Ben'), confidence: 'confident', reason: 'corrected' });
    expect(after[2]).toMatchObject({ speakerId: id('Ann'), reason: 'alternating', confidence: 'check' });
  });
});

describe('finding spoken words', () => {
  it('leaves titles, scare quotes and apostrophes alone, and carries a quote across paragraphs', () => {
    const { file, id } = setUp(
      `Chapter One

She had read “The Raven” twice and called it “dreary” both times.

“It isn’t the poem’s fault,” Mara said. “It is mine. And I have more to say,

“so you will listen to all of it.”`,
      ['Mara'],
    );
    expect(lines(file).map((one) => [one.spoken, one.speakerId, one.reason])).toEqual([
      ['It isn’t the poem’s fault,', id('Mara'), 'tagged'],
      ['It is mine. And I have more to say,', id('Mara'), 'continued'],
      ['so you will listen to all of it.', id('Mara'), 'continued'],
    ]);
  });

  it('reads single quotes and opening dashes when the project uses them', () => {
    expect(quotedSpans('‘Don’t,’ she said. ‘It’s late.’', 'single').length).toBe(2);
    const { file, adaptationId, id } = setUp(
      `Chapter One

—Ven aquí —dijo Mara—. Ahora.`,
      ['Mara'],
    );
    const dashed = setDialogueStyle(file, adaptationId, 'dash');
    expect(detectDialogue(dashed, dashed.adaptations[0]!).map((one) => one.spoken)).toEqual(['Ven aquí', '. Ahora.']);
    expect(id('Mara')).toBeTruthy();
  });

  it('works offline: nothing is fetched', () => {
    const fetch = vi.fn(() => {
      throw new Error('no network');
    });
    vi.stubGlobal('fetch', fetch);
    const { file } = setUp(`Chapter One\n\n“Hello,” Mara said.`, ['Mara']);
    expect(lines(file)).toHaveLength(1);
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('accepting a line', () => {
  it('sends the words without quotation marks or tag, with a parenthetical only when turned on', () => {
    const { file, adaptationId } = setUp(`Chapter One\n\n“You opened it,” Dell said quietly from the doorway.`, ['Dell']);
    const [line] = lines(file);
    expect(screenplay(acceptLine(file, adaptationId, line!))).toEqual([
      ['character', 'DELL'],
      ['dialogue', 'You opened it.'],
    ]);
    const on = setSuggestParentheticals(file, adaptationId, true);
    expect(screenplay(acceptLine(on, adaptationId, lines(on)[0]!))).toEqual([
      ['character', 'DELL'],
      ['parenthetical', '(quietly)'],
      ['dialogue', 'You opened it.'],
    ]);
    // Rejected lines stop being suggested.
    expect(lines(rejectLine(file, adaptationId, line!.key))).toEqual([]);
  });
});

describe('Today’s writing and scene headings', () => {
  it('lists what was added or changed since the last pass', () => {
    const { file: start, adaptationId } = setUp(`Chapter One\n\nFirst paragraph.\n\nSecond paragraph.`, []);
    expect(todaysWriting(start, start.adaptations[0]!)).toBeNull();
    let file = finishPass(start, adaptationId);
    expect(todaysWriting(file, file.adaptations[0]!)).toEqual([]);
    const beat = file.beats.find((one) => one.manuscript.elements.some((element) => element.text === 'Second paragraph.'))!;
    file = updateBeat(file, beat.id, { manuscript: { elements: beat.manuscript.elements.map((one) => (one.text === 'Second paragraph.' ? { ...one, text: 'Second paragraph, changed.' } : one)) } });
    const changed = todaysWriting(file, file.adaptations[0]!)!;
    expect(changed).toHaveLength(1);
  });

  it('suggests a heading from a place on file, for the writer to confirm', () => {
    let { file, adaptationId } = setUp(`Chapter One\n\nThe wind came off the Marshes all night.`, []);
    const places = file.researchCategories.find((one) => /place|location|setting|world/i.test(one.name));
    const categoryId = places ? places.id : file.researchCategories[0]!.id;
    file = { ...file, researchCategories: file.researchCategories.map((one) => (one.id === categoryId ? { ...one, name: places ? one.name : 'Places' } : one)) };
    file = addResearchItem(file, { categoryId, title: 'The Marshes', body: '' });
    const unitId = unitsInStoryOrder(file)[0]!.id as string;
    const heading = suggestedHeading(file, unitId)!;
    expect(heading).toMatchObject({ text: 'INT. THE MARSHES - DAY', from: 'named' });
    const opened = addSceneHeading(file, adaptationId, unitId, 'EXT. MARSHES - NIGHT');
    expect(screenplay(opened)).toEqual([['scene_heading', 'EXT. MARSHES - NIGHT']]);
  });
});
