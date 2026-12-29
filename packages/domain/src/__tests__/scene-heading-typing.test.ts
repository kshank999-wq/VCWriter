import { describe, expect, it } from 'vitest';
import {
  acceptHeadingSuggestion,
  advanceHeading,
  cueMatches,
  cueSuggestions,
  beatsForUnit,
  buildProjectFromImport,
  createAdaptation,
  createProjectFile,
  draftOf,
  exportScreenplay,
  headingSlotAt,
  headingSuggestions,
  knownPlaces,
  knownTimes,
  onEnter,
  onTab,
  retreatHeading,
  scenesAtHeadings,
  sendPassage,
  setDraft,
  styleShortcuts,
  textToProse,
  unitsInStoryOrder,
  updateBeat,
  wordsInto,
  type ProjectFile,
} from '../index.js';
import type { ManuscriptElement } from '../entities/manuscript.js';

/**
 * Scene headings typed in their parts, slug lines, and sending to the
 * screenplay's cursor (from Ken, 29 December 2026).
 */

const el = (type: ManuscriptElement['type'], text: string): ManuscriptElement => ({
  id: crypto.randomUUID() as never,
  type,
  text,
  characterId: null,
  attributes: {},
});

const known = { places: ['KITCHEN', 'KITCHEN GARDEN', 'OFFICE'], times: ['DAY', 'NIGHT', 'MORNING', 'CONTINUOUS'] };

describe('typing a scene heading in its parts', () => {
  it('offers INT. for I and EXT. for E, ignoring the stops', () => {
    expect(headingSuggestions(headingSlotAt('I', 1), known)).toEqual(['INT.', 'INT./EXT.']);
    expect(headingSuggestions(headingSlotAt('e', 1), known)).toEqual(['EXT.', 'EXT./INT.']);
    expect(headingSuggestions(headingSlotAt('INT', 3), known)).toEqual(['INT.', 'INT./EXT.']);
    expect(headingSuggestions(headingSlotAt('', 0), known)).toEqual([]);
  });

  it('Tab takes the setting and puts the caret at the place', () => {
    const slot = headingSlotAt('I', 1);
    expect(acceptHeadingSuggestion('I', slot, 'INT.')).toEqual({ text: 'INT. ', caret: 5 });
    // Typed out in full, Tab tidies it.
    expect(advanceHeading('int', headingSlotAt('int', 3))).toEqual({ text: 'INT. ', caret: 5 });
  });

  it('offers the places it knows as the place is typed, and every one before anything is', () => {
    expect(headingSlotAt('INT. KIT', 8)).toMatchObject({ part: 'place', typed: 'KIT' });
    expect(headingSuggestions(headingSlotAt('INT. KIT', 8), known)).toEqual(['KITCHEN', 'KITCHEN GARDEN']);
    expect(headingSuggestions(headingSlotAt('INT. ', 5), known)).toEqual(known.places);
  });

  it('Tab from the place writes the dash and moves to the time, which offers the times of day', () => {
    const placed = acceptHeadingSuggestion('INT. KIT', headingSlotAt('INT. KIT', 8), 'KITCHEN');
    expect(placed).toEqual({ text: 'INT. KITCHEN', caret: 12 });
    const onward = advanceHeading(placed.text, headingSlotAt(placed.text, placed.caret));
    expect(onward).toEqual({ text: 'INT. KITCHEN - ', caret: 15 });
    expect(headingSlotAt(onward!.text, onward!.caret).part).toBe('time');
    expect(headingSuggestions(headingSlotAt('INT. KITCHEN - N', 16), known)).toEqual(['NIGHT']);
    expect(acceptHeadingSuggestion('INT. KITCHEN - N', headingSlotAt('INT. KITCHEN - N', 16), 'NIGHT')).toEqual({ text: 'INT. KITCHEN - NIGHT', caret: 20 });
    // From the time there is nowhere further.
    expect(advanceHeading('INT. KITCHEN - NIGHT', headingSlotAt('INT. KITCHEN - NIGHT', 20))).toBeNull();
  });

  it('Tab from the place prints it in capitals', () => {
    expect(advanceHeading('INT. forge', headingSlotAt('INT. forge', 10))).toEqual({ text: 'INT. FORGE - ', caret: 13 });
  });

  it('Tab into a place that already has its time goes to the time without a second dash', () => {
    expect(advanceHeading('INT. OFFICE - DAY', headingSlotAt('INT. OFFICE - DAY', 7))).toEqual({ text: 'INT. OFFICE - DAY', caret: 14 });
  });

  it('Shift+Tab goes back a part', () => {
    expect(retreatHeading('INT. OFFICE - DAY', headingSlotAt('INT. OFFICE - DAY', 16))).toEqual({ text: 'INT. OFFICE - DAY', caret: 11 });
    expect(retreatHeading('INT. OFFICE - DAY', headingSlotAt('INT. OFFICE - DAY', 8))).toEqual({ text: 'INT. OFFICE - DAY', caret: 4 });
    expect(retreatHeading('INT', headingSlotAt('INT', 2))).toBeNull();
  });

  it('a heading with no setting at the front is all place', () => {
    expect(headingSlotAt('MONTAGE OF', 10).part).toBe('place');
  });

  it('knows the places in the script and its locations, and the usual times first', () => {
    let file = createProjectFile({ title: 'T', format: 'screenplay' });
    file = updateBeat(file, file.beats[0]!.id, {
      manuscript: { elements: [el('scene_heading', 'INT. OFFICE - DAY'), el('scene_heading', 'EXT. PIER - MAGIC HOUR')] },
    });
    file = { ...file, locations: [{ ...(file.locations[0] ?? {}), id: 'loc' as never, name: 'Miller House' } as ProjectFile['locations'][number]] };
    expect(knownPlaces(file)).toEqual(['MILLER HOUSE', 'OFFICE', 'PIER']);
    expect(knownTimes(file).slice(0, 2)).toEqual(['DAY', 'NIGHT']);
    expect(knownTimes(file)).toContain('MAGIC HOUR');
    // The heading being typed is not offered back to itself.
    const pier = file.beats[0]!.manuscript.elements[1]!.id as string;
    expect(knownTimes(file, pier)).not.toContain('MAGIC HOUR');
    expect(knownPlaces(file, pier)).not.toContain('PIER');
  });
});

describe('slug lines', () => {
  it('are a screenplay style of their own: Ctrl+8, Return and Tab go on to action', () => {
    expect(styleShortcuts('screenplay')['8']).toBe('slug_line');
    expect(styleShortcuts('series')['8']).toBe('slug_line');
    expect(onEnter('screenplay', 'slug_line', false).type).toBe('action');
    expect(onTab('screenplay', 'slug_line', { empty: false }).type).toBe('action');
  });

  it('never open a scene on export, where a scene heading does', () => {
    let file = createProjectFile({ title: 'T', format: 'screenplay' });
    file = updateBeat(file, file.beats[0]!.id, {
      manuscript: {
        elements: [
          el('scene_heading', 'INT. HOUSE - NIGHT'),
          el('action', 'A boy sleeps.'),
          el('slug_line', 'THE CLOSET'),
          el('action', 'Darkness.'),
          el('scene_heading', 'EXT. STREET - NIGHT'),
          el('action', 'Rain.'),
          el('scene_heading', ''),
        ],
      },
    });
    const split = scenesAtHeadings(file);
    const scenes = unitsInStoryOrder(split).map((unit) => beatsForUnit(split, unit.id).flatMap((beat) => beat.manuscript.elements.map((one) => one.text)));
    expect(scenes).toEqual([
      ['INT. HOUSE - NIGHT', 'A boy sleeps.', 'THE CLOSET', 'Darkness.'],
      // An empty heading line is not a scene yet.
      ['EXT. STREET - NIGHT', 'Rain.', ''],
    ]);
  });
});

const NOVEL = `Chapter One

A boy, twelve, sleeps under a pile of covers. Light leaks through the blinds.

A stern voice in the darkness. His eye cracks open.`;

const lines = (file: ProjectFile, id: string) => {
  const draft = draftOf(file.adaptations.find((one) => one.id === id)!);
  return unitsInStoryOrder(draft).map((unit) => beatsForUnit(draft, unit.id).flatMap((beat) => beat.manuscript.elements.map((one) => `${one.type}: ${one.text}`)));
};

const setUp = () => {
  const novel = buildProjectFromImport(textToProse(NOVEL), { format: 'novel', title: 'Closet', author: 'K' }).file;
  const made = createAdaptation(novel);
  const id = made.adaptation.id;
  const paragraph = (words: string) =>
    unitsInStoryOrder(made.file).flatMap((unit) => beatsForUnit(made.file, unit.id).flatMap((beat) => beat.manuscript.elements)).find((one) => one.text.includes(words))!;
  const range = (words: string, part: string) => {
    const element = paragraph(words);
    const start = element.text.indexOf(part);
    return { elementId: element.id as string, start, end: start + part.length };
  };
  return { file: made.file, id, range };
};

/** Put lines straight into the draft's first beat, as if typed there. */
const typed = (file: ProjectFile, id: string, elements: ManuscriptElement[]): ProjectFile => {
  const draft = draftOf(file.adaptations.find((one) => one.id === id)!);
  const beat = draft.beats[0]!;
  return setDraft(file, id, updateBeat(draft, beat.id, { manuscript: { elements } }));
};

describe('sending to the screenplay cursor', () => {
  it('puts words into a line of action at the caret, with spaces', () => {
    const { file: start, id, range } = setUp();
    const action = el('action', 'A boy sleeps. Silence.');
    let file = typed(start, id, [el('scene_heading', 'INT. BEDROOM - NIGHT'), action]);
    file = sendPassage(file, id, { ...range('pile', 'under a pile of covers'), label: 'description', afterScreenplayElementId: action.id as string, screenplayCaret: 'A boy sleeps'.length }).file;
    expect(lines(file, id)[0]).toEqual(['scene_heading: INT. BEDROOM - NIGHT', 'action: A boy sleeps under a pile of covers. Silence.']);
  });

  it('fills an empty line the writer made for it, in the label’s style', () => {
    const { file: start, id, range } = setUp();
    const empty = el('action', '');
    let file = typed(start, id, [el('scene_heading', 'INT. BEDROOM - NIGHT'), el('action', 'A boy sleeps.'), empty]);
    file = sendPassage(file, id, { ...range('stern', 'A stern voice in the darkness.'), label: 'description', afterScreenplayElementId: empty.id as string, screenplayCaret: 0 }).file;
    expect(lines(file, id)[0]).toEqual(['scene_heading: INT. BEDROOM - NIGHT', 'action: A boy sleeps.', 'action: A stern voice in the darkness.']);
  });

  it('next to a name, gives action on the next line', () => {
    const { file: start, id, range } = setUp();
    const cue = el('character', 'MICHAEL');
    let file = typed(start, id, [el('scene_heading', 'INT. BEDROOM - NIGHT'), cue, el('dialogue', 'Oh no.')]);
    file = sendPassage(file, id, { ...range('stern', 'His eye cracks open.'), label: 'description', afterScreenplayElementId: cue.id as string, screenplayCaret: 3 }).file;
    expect(lines(file, id)[0]).toEqual(['scene_heading: INT. BEDROOM - NIGHT', 'character: MICHAEL', 'action: His eye cracks open.', 'dialogue: Oh no.']);
  });

  it('a slug line goes into the scene the cursor is in, not a new one', () => {
    const { file: start, id, range } = setUp();
    const action = el('action', 'A boy sleeps.');
    let file = typed(start, id, [el('scene_heading', 'INT. BEDROOM - NIGHT'), action]);
    file = sendPassage(file, id, { ...range('blinds', 'the blinds'), label: 'slug_line', afterScreenplayElementId: action.id as string }).file;
    expect(lines(file, id)).toEqual([['scene_heading: INT. BEDROOM - NIGHT', 'action: A boy sleeps.', 'slug_line: THE BLINDS']]);
  });

  it('on export, a heading typed mid-page becomes a scene of its own', () => {
    const { file: start, id } = setUp();
    const file = typed(start, id, [el('scene_heading', 'INT. BEDROOM - NIGHT'), el('action', 'A boy sleeps.'), el('scene_heading', 'INT. CLOSET - CONTINUOUS'), el('action', 'Darkness.')]);
    const exported = exportScreenplay(file, id, { path: '/x.vcw', novelPath: null, research: false, outlineAndSculptor: false });
    expect(unitsInStoryOrder(exported.screenplay).map((unit) => beatsForUnit(exported.screenplay, unit.id)[0]!.manuscript.elements[0]!.text)).toEqual([
      'INT. BEDROOM - NIGHT',
      'INT. CLOSET - CONTINUOUS',
    ]);
  });

  it('wordsInto leaves punctuation alone and spaces the words', () => {
    expect(wordsInto('He waits.', 8, 'in the dark')).toBe('He waits in the dark.');
    expect(wordsInto('', 0, ' words ')).toBe('words');
    expect(wordsInto('Start', 0, 'At the')).toBe('At the Start');
  });
});

describe('character names as they are typed', () => {
  const ranked = cueSuggestions(['MARA QUINN', 'MICHAEL', 'DELL', 'MOTHER'], ['MICHAEL', 'MARA QUINN']);

  it('offers the names that start with what is typed, in the beat’s order', () => {
    // Michael spoke before Mara, who spoke last: Michael is likelier next.
    expect(cueMatches(ranked, 'm')).toEqual(['MICHAEL', 'MOTHER', 'MARA QUINN']);
    expect(cueMatches(ranked, 'MA')).toEqual(['MARA QUINN']);
    expect(cueMatches(ranked, 'd')).toEqual(['DELL']);
  });

  it('offers nothing before a letter, and not the name already typed out', () => {
    expect(cueMatches(ranked, '')).toEqual([]);
    expect(cueMatches(ranked, 'DELL')).toEqual([]);
    expect(cueMatches(['MIC', 'MICHAEL'], 'mic')).toEqual(['MICHAEL']);
  });

  it('offers names bare, and their voices once a bracket is typed', () => {
    const withVoices = ['JOHNNY', 'JUDY', 'JOHNNY (V.O.)', 'JOHNNY (O.S.)'];
    expect(cueMatches(withVoices, 'j')).toEqual(['JOHNNY', 'JUDY']);
    expect(cueMatches(withVoices, 'johnny (')).toEqual(['JOHNNY (V.O.)', 'JOHNNY (O.S.)']);
  });
});
