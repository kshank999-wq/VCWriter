import type { ProjectFile } from './project-file.js';
import { beatsForUnit, unitsInStoryOrder } from './selectors.js';
import { newId } from './ids.js';
import type { StructuralUnitId } from './ids.js';
import type { InnerLifeAnswer, InnerLifeNote, InnerLifePrompt, MustShowItem } from './entities/inner-life.js';

/**
 * **Inner life on screen and the Must show list** (the adaptation spec,
 * Phase 2). Rules over a screenplay file: the notes a Thought leaves, the
 * dialog's answers, solving a note with the line that shows it, and the list
 * of what the audience must see about each character, with the script text
 * tagged as showing it. The app asks and keeps track; it never proposes an
 * idea and never guesses whether something has been shown.
 */

const now = () => new Date().toISOString();

/** The questions the dialog asks, in words. */
export const PROMPT_WORDS: Record<InnerLifePrompt, { approach: string; question: string }> = {
  behaviour: { approach: 'Behaviour', question: 'What does the character do, or avoid doing, because of this thought?' },
  object: { approach: 'Object', question: 'Is there something they could hold, hide, keep or destroy that carries it?' },
  dialogue: { approach: 'Dialogue', question: 'Could they say something that means this without saying it, or lie about it?' },
  another_character: { approach: 'Another character', question: 'Who could notice it, provoke it or misread it?' },
  setting: { approach: 'Setting', question: 'What in the place, light, weather or sound could echo it?' },
  contrast: { approach: 'Contrast', question: 'What if they act the opposite of what they feel, and we can tell?' },
  earlier_scene: { approach: 'Earlier scene', question: 'Could we show the event behind the thought instead?' },
  voice_over: { approach: 'Voice-over', question: 'Does it need to be heard in their own words?' },
  cut: { approach: 'Cut', question: 'Does the scene already make this clear without it?' },
};

const elementIds = (file: ProjectFile): Set<string> =>
  new Set(file.beats.flatMap((beat) => beat.manuscript.elements.map((element) => element.id as string)));

const elementText = (file: ProjectFile, elementId: string): string | null => {
  for (const beat of file.beats) {
    const found = beat.manuscript.elements.find((element) => (element.id as string) === elementId);
    if (found) return found.text;
  }
  return null;
};

// ------------------------------------------------------------- notes

/**
 * A Thought's note, at that point in the scene, holding the novel passage word
 * for word — and, without being added by hand, an item on its character's
 * Must show list.
 */
export const addInnerLifeNote = (
  file: ProjectFile,
  input: { unitId: string; afterElementId: string | null; characterId: string | null; passage: string; novelElementId?: string | null },
): { file: ProjectFile; note: InnerLifeNote } => {
  const at = now();
  const note: InnerLifeNote = {
    id: newId(),
    unitId: input.unitId,
    afterElementId: input.afterElementId,
    characterId: input.characterId,
    passage: input.passage,
    novelElementId: input.novelElementId ?? null,
    answers: [],
    status: 'open',
    solvedElementId: null,
    createdAt: at,
    updatedAt: at,
  };
  const item: MustShowItem = {
    id: newId(),
    characterId: input.characterId,
    text: input.passage,
    noteId: note.id,
    plannedUnitId: input.unitId,
    tags: [],
    leftOut: false,
    createdAt: at,
    updatedAt: at,
  };
  return {
    file: { ...file, innerLifeNotes: [...(file.innerLifeNotes ?? []), note], mustShowItems: [...(file.mustShowItems ?? []), item] },
    note,
  };
};

const withNote = (file: ProjectFile, noteId: string, change: (note: InnerLifeNote) => InnerLifeNote): ProjectFile => ({
  ...file,
  innerLifeNotes: (file.innerLifeNotes ?? []).map((note) => (note.id === noteId ? { ...change(note), updatedAt: now() } : note)),
});

/** The dialog's answers, saved as they stand: unstarred ideas are kept. Empty boxes are not kept. */
export const setNoteAnswers = (file: ProjectFile, noteId: string, answers: InnerLifeAnswer[]): ProjectFile =>
  withNote(file, noteId, (note) => ({ ...note, answers: answers.filter((answer) => answer.text.trim().length > 0 || answer.starred) }));

/** Star the idea to use; one at a time. */
export const starAnswer = (answers: InnerLifeAnswer[], answerId: string): InnerLifeAnswer[] =>
  answers.map((answer) => ({ ...answer, starred: answer.id === answerId ? !answer.starred : false }));

export const starredIdea = (note: InnerLifeNote): InnerLifeAnswer | null => note.answers.find((answer) => answer.starred) ?? null;

/** Solved: linked to the screenplay line that shows it, and its Must show item used. */
export const solveNote = (file: ProjectFile, noteId: string, elementId: string): ProjectFile =>
  withNote(file, noteId, (note) => ({ ...note, status: 'solved', solvedElementId: elementId }));

export const leaveOutNote = (file: ProjectFile, noteId: string): ProjectFile =>
  withNote(file, noteId, (note) => ({ ...note, status: 'left_out' }));

export const reopenNote = (file: ProjectFile, noteId: string): ProjectFile =>
  withNote(file, noteId, (note) => ({ ...note, status: 'open', solvedElementId: null }));

export type NoteStatus = 'open' | 'solved' | 'left_out';

/** A solved note whose line was deleted is open again. */
export const noteStatus = (file: ProjectFile, note: InnerLifeNote): NoteStatus =>
  note.status === 'solved' && (!note.solvedElementId || !elementIds(file).has(note.solvedElementId)) ? 'open' : note.status;

/**
 * Where a note sits in the script: after a line, or before the scene's first
 * line. When its line is gone it moves to the top of its scene. Null when the
 * scene is empty or gone (it is still on the Inner life list).
 */
export const notePlace = (file: ProjectFile, note: InnerLifeNote): { elementId: string; where: 'after' | 'before' } | null => {
  if (note.afterElementId && elementIds(file).has(note.afterElementId)) return { elementId: note.afterElementId, where: 'after' };
  const first = beatsForUnit(file, note.unitId as StructuralUnitId).flatMap((beat) => beat.manuscript.elements)[0];
  return first ? { elementId: first.id as string, where: 'before' } : null;
};

/** Every note in script order: scene by scene, line by line. */
export const notesInOrder = (file: ProjectFile): InnerLifeNote[] => {
  const order = new Map<string, number>();
  let index = 0;
  for (const unit of unitsInStoryOrder(file)) {
    order.set(`unit:${unit.id}`, index++);
    for (const beat of beatsForUnit(file, unit.id)) for (const element of beat.manuscript.elements) order.set(element.id as string, index++);
  }
  const key = (note: InnerLifeNote) => {
    const place = notePlace(file, note);
    if (!place) return order.get(`unit:${note.unitId}`) ?? Number.MAX_SAFE_INTEGER;
    return (order.get(place.elementId) ?? 0) + (place.where === 'after' ? 0.5 : -0.5);
  };
  return [...(file.innerLifeNotes ?? [])].sort((a, b) => key(a) - key(b) || a.createdAt.localeCompare(b.createdAt));
};

/** The open notes either side of one, for the dialog's Next and Previous. */
export const neighbouringOpenNotes = (file: ProjectFile, noteId: string): { previous: string | null; next: string | null } => {
  const all = notesInOrder(file);
  const at = all.findIndex((note) => note.id === noteId);
  const open = (note: InnerLifeNote) => noteStatus(file, note) === 'open';
  const previous = [...all.slice(0, Math.max(0, at))].reverse().find(open)?.id ?? null;
  const next = all.slice(at + 1).find(open)?.id ?? null;
  return { previous, next };
};

// ------------------------------------------------------------- Must show

export const addMustShowItem = (file: ProjectFile, input: { characterId: string | null; text: string; plannedUnitId?: string | null }): { file: ProjectFile; item: MustShowItem } => {
  const at = now();
  const item: MustShowItem = {
    id: newId(),
    characterId: input.characterId,
    text: input.text.trim(),
    noteId: null,
    plannedUnitId: input.plannedUnitId ?? null,
    tags: [],
    leftOut: false,
    createdAt: at,
    updatedAt: at,
  };
  return { file: { ...file, mustShowItems: [...(file.mustShowItems ?? []), item] }, item };
};

export const updateMustShowItem = (file: ProjectFile, itemId: string, patch: Partial<Pick<MustShowItem, 'text' | 'characterId' | 'plannedUnitId' | 'leftOut'>>): ProjectFile => ({
  ...file,
  mustShowItems: (file.mustShowItems ?? []).map((item) => (item.id === itemId ? { ...item, ...patch, updatedAt: now() } : item)),
});

export const removeMustShowItem = (file: ProjectFile, itemId: string): ProjectFile => ({
  ...file,
  mustShowItems: (file.mustShowItems ?? []).filter((item) => item.id !== itemId),
});

/**
 * Tag script text as showing an item: the line, and the words selected in it
 * (all of it when nothing is selected). One item can be tagged in several
 * places, and one line can show several items.
 */
export const tagMustShow = (file: ProjectFile, itemId: string, at: { elementId: string; start?: number; end?: number }): ProjectFile => {
  const text = elementText(file, at.elementId);
  if (text === null) return file;
  const from = Math.max(0, Math.min(at.start ?? 0, at.end ?? text.length));
  const to = Math.min(text.length, Math.max(at.start ?? 0, at.end ?? text.length));
  const quote = to > from ? text.slice(from, to) : text;
  return {
    ...file,
    mustShowItems: (file.mustShowItems ?? []).map((item) =>
      item.id === itemId && !item.tags.some((tag) => tag.elementId === at.elementId && tag.quote === quote)
        ? { ...item, tags: [...item.tags, { elementId: at.elementId, quote }], updatedAt: now() }
        : item,
    ),
  };
};

export const untagMustShow = (file: ProjectFile, itemId: string, elementId: string): ProjectFile => ({
  ...file,
  mustShowItems: (file.mustShowItems ?? []).map((item) =>
    item.id === itemId ? { ...item, tags: item.tags.filter((tag) => tag.elementId !== elementId), updatedAt: now() } : item,
  ),
});

export type MustShowStatus = 'not_used' | 'planned' | 'used' | 'check' | 'left_out';

/**
 * Where an item stands, from the script as it is now:
 * - *Left out* when the writer let it go;
 * - *Check* when a tagged line has been rewritten so the tagged words are gone;
 * - *Used* when a tagged line is there, or its note was solved by a line that is;
 * - *Planned* for a chosen scene;
 * - else *Not used* — which is where it goes back to when its tagged text is deleted.
 */
export const mustShowStatus = (file: ProjectFile, item: MustShowItem): MustShowStatus => {
  if (item.leftOut) return 'left_out';
  const present = elementIds(file);
  const live = item.tags.filter((tag) => present.has(tag.elementId));
  if (live.some((tag) => !(elementText(file, tag.elementId) ?? '').includes(tag.quote))) return 'check';
  if (live.length > 0) return 'used';
  const note = item.noteId ? (file.innerLifeNotes ?? []).find((one) => one.id === item.noteId) : null;
  if (note && noteStatus(file, note) === 'solved') return 'used';
  if (note && noteStatus(file, note) === 'left_out') return 'left_out';
  return item.plannedUnitId ? 'planned' : 'not_used';
};

export const MUST_SHOW_WORDS: Record<MustShowStatus, string> = {
  not_used: 'Not used',
  planned: 'Planned',
  used: 'Used',
  check: 'Check',
  left_out: 'Left out',
};

/** Items whose tagged text was deleted: the app says so (the spec: *it stays honest*). */
export const lostTags = (file: ProjectFile): { item: MustShowItem; quote: string }[] => {
  const present = elementIds(file);
  return (file.mustShowItems ?? []).flatMap((item) => item.tags.filter((tag) => !present.has(tag.elementId)).map((tag) => ({ item, quote: tag.quote })));
};

/** The notice read: the dead tags are let go. */
export const forgetLostTags = (file: ProjectFile): ProjectFile => {
  const present = elementIds(file);
  return {
    ...file,
    mustShowItems: (file.mustShowItems ?? []).map((item) =>
      item.tags.some((tag) => !present.has(tag.elementId)) ? { ...item, tags: item.tags.filter((tag) => present.has(tag.elementId)) } : item,
    ),
  };
};

/** Still to be shown: Not used, Planned or Check — what reminders and the final check count. */
export const isUnused = (status: MustShowStatus) => status === 'not_used' || status === 'planned' || status === 'check';

/**
 * **The final check** before printing or exporting: everything still unused,
 * by character (those with no character last). It never blocks the export.
 */
export const unusedByCharacter = (file: ProjectFile): { characterId: string | null; name: string; items: MustShowItem[] }[] => {
  const groups = new Map<string | null, MustShowItem[]>();
  for (const item of file.mustShowItems ?? []) {
    if (!isUnused(mustShowStatus(file, item))) continue;
    groups.set(item.characterId, [...(groups.get(item.characterId) ?? []), item]);
  }
  const name = (id: string | null) => (id ? (file.characters.find((one) => (one.id as string) === id)?.name ?? '') : '');
  return [...groups.entries()]
    .map(([characterId, items]) => ({ characterId, name: name(characterId), items }))
    .sort((a, b) => (a.characterId === null ? 1 : b.characterId === null ? -1 : a.name.localeCompare(b.name)));
};

/** Reminders: unused items for one character, or planned for one scene. */
export const unusedCount = (file: ProjectFile, by: { characterId?: string; unitId?: string }): number =>
  (file.mustShowItems ?? []).filter(
    (item) =>
      isUnused(mustShowStatus(file, item)) &&
      (by.characterId === undefined || item.characterId === by.characterId) &&
      (by.unitId === undefined || item.plannedUnitId === by.unitId),
  ).length;

/** The items planned for a scene and not yet used: shown when the scene is opened. */
export const plannedFor = (file: ProjectFile, unitId: string): MustShowItem[] =>
  (file.mustShowItems ?? []).filter((item) => item.plannedUnitId === unitId && isUnused(mustShowStatus(file, item)));

/** The items a screenplay line is tagged as showing. */
export const itemsTaggedOn = (file: ProjectFile, elementId: string): MustShowItem[] =>
  (file.mustShowItems ?? []).filter((item) => item.tags.some((tag) => tag.elementId === elementId));
