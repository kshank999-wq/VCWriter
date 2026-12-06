import { tx } from './say.js';
import { addBeat, markResearchUsed, setResearchArchived, updateBeat } from './mutations.js';
import { beatsForUnit, noteOnTrack, shelvedItems } from './selectors.js';
import { onlyLiving } from './graveyard.js';
import { outlineNumbers } from './numbering.js';
import { addItem, findOutline, findOutlineItem, outlineRows, outlineChildren, rowTitle, trackLevelOf, updateItem } from './outline.js';
import { canPromote, divisionSpan, promoteRow } from './outline-binding.js';
import { defaultElementType } from './editing.js';
import { contentsShelf, placeKey, placeNow, placeOf, placeStillThere, type NotePlace } from './chapter-notes.js';
import { nowIso } from './entities/common.js';
import { manuscriptElementSchema } from './entities/manuscript.js';
import { researchItemSchema } from './entities/research.js';
import { newId } from './ids.js';
import type { Outline, OutlineItem } from './entities/outline.js';
import type { ResearchItem } from './entities/research.js';
import type { ProjectFile } from './project-file.js';
import type { BeatId, ManuscriptElementId, OutlineId, OutlineItemId, ResearchItemId, StructuralUnitId } from './ids.js';

/**
 * The outline beside the notes, and the rewrite screen (addendum 28 §7).
 *
 * From Ken: *I want to be able to bundle ideas in folders by dragging from the
 * notes screen into the right side bar which will have the sections or
 * categories from the outline — chapter and subsections. This is especially
 * important for instructional books… When you click on a note within a folder
 * — double click it — it brings up a rewrite screen like the beat screen with a
 * side split showing you the original note so you can cut and paste or rewrite,
 * and you can place that on the track.*
 *
 * And: *until it is in the timeline track it will show as not used — when used
 * a red X will be placed in the corner and it moves to the "used in book"
 * folder.* That is `noteOnTrack`, read off the beats.
 *
 * Filing is still `fileNoteUnder`: one field on the note, a reference to the
 * outline row, read through the row's binding (`placeNow`), so the table of
 * contents and this sidebar are one answer to where a note belongs.
 */

/** What an outline row is, in the sidebar's words. */
export type FolderKind = 'chapter' | 'section' | 'subsection' | 'idea' | 'heading';

const FOLDER_KINDS: Record<string, FolderKind> = {
  chapter: 'chapter',
  scene: 'section',
  beat: 'subsection',
  idea: 'idea',
  heading: 'heading',
};

/** One folder of the sidebar: an outline row, or a part of the book the outline does not have. */
export interface OutlineFolder {
  /** `placeKey` of where a note dropped here is filed. */
  key: string;
  place: NotePlace;
  /** `1`, `1.2`, `1.2.1` — derived, stored nowhere. Empty for an idea. */
  number: string;
  title: string;
  kind: FolderKind;
  depth: number;
  /** True where it came from the Outliner; false for a part of the book the outline lacks. */
  fromOutline: boolean;
  /** The notes filed here, in the order they were filed. */
  notes: ResearchItem[];
  /** How many of those are on the track. */
  used: number;
}

/**
 * Every folder a note can be dragged into: the Outliner's chapters, sections,
 * subsections and ideas in the outline's order, each at its own depth, then any
 * chapter or section of the book the outline does not have.
 *
 * A row that has been added to the track files under what it became, so
 * nothing is lost on promotion and the table of contents agrees with this.
 */
export const outlineFolders = (file: ProjectFile): OutlineFolder[] => {
  const filed = new Map<string, ResearchItem[]>();
  for (const item of onlyLiving(file.researchItems)) {
    // A note already worked into the outline is archived (§9): processed.
    if (item.archived) continue;
    const place = placeNow(file, placeOf(item.place));
    if (!place || !placeStillThere(file, place)) continue;
    const key = placeKey(place);
    filed.set(key, [...(filed.get(key) ?? []), item]);
  }

  const folders: OutlineFolder[] = [];
  const seen = new Set<string>();
  const add = (folder: Omit<OutlineFolder, 'key' | 'notes' | 'used'>): void => {
    const key = placeKey(folder.place);
    if (seen.has(key)) return;
    seen.add(key);
    const notes = filed.get(key) ?? [];
    folders.push({ ...folder, key, notes, used: notes.filter((note) => noteOnTrack(file, note)).length });
  };

  for (const outline of file.outlines ?? []) {
    const numbers = outlineNumbers(file, outline);
    const everything = new Set(outline.items.map((item) => item.id as string));
    const byId = new Map(outline.items.map((item) => [item.id as string, item]));
    const depthOf = (item: OutlineItem): number => {
      let depth = 0;
      let parent = item.parentId ? byId.get(item.parentId as string) : undefined;
      while (parent) {
        if (FOLDER_KINDS[parent.kind]) depth += 1;
        parent = parent.parentId ? byId.get(parent.parentId as string) : undefined;
      }
      return depth;
    };
    for (const { item } of outlineRows(outline, everything)) {
      const kind = FOLDER_KINDS[item.kind];
      if (!kind) continue;
      const place = placeNow(file, { kind: 'plan', itemId: item.id }) as NotePlace;
      add({
        place,
        number: kind === 'idea' ? '' : (numbers.get(item.id as string) ?? ''),
        title: rowTitle(file, item),
        kind,
        depth: depthOf(item),
        fromOutline: true,
      });
    }
  }

  for (const row of contentsShelf(file)) {
    if (row.planned) continue;
    add({
      place: row.place,
      number: row.number,
      title: row.title,
      kind: row.place.kind === 'chapter' ? 'chapter' : 'section',
      depth: row.depth,
      fromOutline: false,
    });
  }

  return folders;
};

// ------------------------------------------------------------ the rewrite

/** Keep the writer's rewrite of a note. The note's own words are untouched. */
export const setNoteRewrite = (file: ProjectFile, itemId: ResearchItemId, rewrite: string): ProjectFile => {
  const item = file.researchItems.find((one) => (one.id as string) === (itemId as string));
  if (!item || item.rewrite === rewrite) return file;
  return {
    ...file,
    researchItems: file.researchItems.map((one) =>
      one === item ? researchItemSchema.parse({ ...one, rewrite, updatedAt: nowIso() }) : one,
    ),
  };
};

/** What placing would put on the track: the rewrite where there is one, else the note. */
export const textToPlace = (item: ResearchItem): string => (item.rewrite.trim() ? item.rewrite : item.body).trim();

export type PlaceOnTrack =
  | { ok: true; file: ProjectFile; beatId: BeatId; unitId: StructuralUnitId }
  | { ok: false; why: string };

type Target = { unitId: StructuralUnitId; index: number } | { why: string } | { promote: { outline: Outline; item: OutlineItem } };

/** The beats in a unit that some outline row is bound to — a subsection's own beat. */
const boundBeats = (file: ProjectFile): Set<string> =>
  new Set(
    (file.outlines ?? []).flatMap((outline) =>
      outline.items.flatMap((row) => (row.boundBeatId ? [row.boundBeatId as string] : [])),
    ),
  );

/** Just after a subsection's beat, and after anything already placed there. */
const afterBeat = (file: ProjectFile, beatId: BeatId): { unitId: StructuralUnitId; index: number } | null => {
  const beat = file.beats.find((one) => one.id === beatId);
  if (!beat) return null;
  const order = beatsForUnit(file, beat.unitId);
  const at = order.findIndex((one) => one.id === beatId);
  const bound = boundBeats(file);
  const next = order.findIndex((one, index) => index > at && bound.has(one.id as string));
  return { unitId: beat.unitId, index: next === -1 ? order.length : next };
};

const endOfUnit = (file: ProjectFile, unitId: StructuralUnitId) => ({ unitId, index: beatsForUnit(file, unitId).length });

const targetFor = (file: ProjectFile, item: ResearchItem, afterBeatId: BeatId | null): Target => {
  const place = placeNow(file, placeOf(item.place));
  if (!place || !placeStillThere(file, place)) {
    const after = afterBeatId ? afterBeat(file, afterBeatId) : null;
    if (after) return after;
    return { why: tx('Drag it into a chapter or section first, so it knows where in the book it goes.') };
  }
  if (place.kind === 'section') return endOfUnit(file, place.unitId);
  if (place.kind === 'chapter') {
    const span = divisionSpan(file, place.markerId);
    const last = span[span.length - 1];
    return last ? endOfUnit(file, last.id) : { why: tx('That chapter has no section to write in yet.') };
  }

  const outline = (file.outlines ?? []).find((one) => one.items.some((row) => row.id === place.itemId));
  const row = outline?.items.find((one) => one.id === place.itemId);
  if (!outline || !row) return { why: tx('That part of the outline is not there any more.') };
  // The row and everything above it, nearest first.
  const chain: OutlineItem[] = [];
  for (let at: OutlineItem | undefined = row; at; at = at.parentId ? outline.items.find((one) => one.id === at!.parentId) : undefined) {
    chain.push(at);
  }
  for (const one of chain) {
    if (one.boundBeatId) {
      const after = afterBeat(file, one.boundBeatId);
      if (after) return after;
    }
    if (one.boundUnitId && file.units.some((unit) => unit.id === one.boundUnitId)) return endOfUnit(file, one.boundUnitId);
    if (one.boundMarkerId) {
      const span = divisionSpan(file, one.boundMarkerId);
      const last = span[span.length - 1];
      if (last) return endOfUnit(file, last.id);
    }
  }
  // Nothing above it is in the book yet: add the highest part that can go,
  // which brings its sections and subsections with it.
  let refusal: string | null = null;
  for (const one of [...chain].reverse()) {
    if (one.kind !== 'chapter' && one.kind !== 'scene' && one.kind !== 'beat') continue;
    const why = canPromote(file, outline, one);
    if (why === null) return { promote: { outline, item: one } };
    refusal ??= why;
    if (one.kind !== 'chapter') break;
  }
  if (refusal === 'a chapter starts on a section, and this one has none yet') {
    return { why: tx('Add a section under this chapter in the Outliner first, so the writing has somewhere to start.') };
  }
  if (refusal === 'there is no track to put a scene in') return { why: tx('There is no track to put it on yet.') };
  return { why: tx('It is filed under an idea that is not in the book. Drag it into a chapter or section to place it.') };
};

/** The words as manuscript lines, a paragraph each. */
const linesOf = (file: ProjectFile, text: string) => {
  const type = defaultElementType(file.project.format);
  return text
    .split(/\n\s*\n|\r\n\s*\r\n/)
    .map((paragraph) => paragraph.replace(/\s*\n\s*/g, ' ').trim())
    .filter((paragraph) => paragraph.length > 0)
    .map((paragraph) =>
      manuscriptElementSchema.parse({ id: newId<ManuscriptElementId>(), type, text: paragraph, characterId: null, attributes: {} }),
    );
};

/**
 * **Place on the track**: the rewrite (or the note, where nobody has rewritten
 * it) becomes a beat where the note is filed, and the note reads used.
 *
 * Where it is filed under a part of the outline that is still a plan, that
 * part is added to the track first — the Outliner's own *Add to track*, which
 * brings its sections and subsections with it — so the beat lands in the
 * section it was sorted into. A subsection's note goes just after that
 * subsection's beat, after anything placed there before it.
 */
export const placeNoteOnTrack = (
  file: ProjectFile,
  itemId: ResearchItemId,
  options: { text?: string; afterBeatId?: BeatId | null } = {},
): PlaceOnTrack => {
  const item = onlyLiving(file.researchItems).find((one) => (one.id as string) === (itemId as string));
  if (!item) return { ok: false, why: tx('That note is not on the shelf any more.') };
  const text = (options.text ?? textToPlace(item)).trim();
  if (!text) return { ok: false, why: tx('There is nothing written to place yet.') };

  let current = file;
  let target = targetFor(current, item, options.afterBeatId ?? null);
  for (let round = 0; round < 3 && 'promote' in target; round += 1) {
    current = promoteRow(current, target.promote.outline.id, target.promote.item.id).file;
    target = targetFor(current, item, options.afterBeatId ?? null);
  }
  if ('why' in target) return { ok: false, why: target.why };
  if ('promote' in target) return { ok: false, why: tx('That part of the outline could not be added to the track.') };

  const added = addBeat(current, { unitId: target.unitId, title: item.title, index: target.index });
  current = updateBeat(added.file, added.beat.id, { manuscript: { elements: linesOf(current, text) } });
  current = markResearchUsed(current, { itemId: item.id, beatId: added.beat.id });
  return { ok: true, file: current, beatId: added.beat.id, unitId: target.unitId };
};

// ------------------------------------------------- sorting in the Outliner

/**
 * The notes filed under one part of the outline and still to be worked in
 * (addendum 28 §9, from Ken: *when you click on one of the sections or
 * subsections that has those notes in it… it'll open up in that split screen…
 * and when you clean it up and rewrite it, then you add it, and it'll add as a
 * subsection or a note in the outliner*). Archived notes are done.
 */
export const notesToProcess = (file: ProjectFile, place: NotePlace): ResearchItem[] => {
  const here = placeNow(file, place);
  if (!here) return [];
  const key = placeKey(here);
  return onlyLiving(file.researchItems).filter((item) => {
    if (item.archived) return false;
    const at = placeNow(file, placeOf(item.place));
    return at !== null && placeKey(at) === key;
  });
};

/**
 * The notes nobody has sorted yet: on the shelf, not archived, and filed
 * nowhere that still exists. What the Outliner's shelf lists to drag from;
 * a note dropped into the outline leaves this list.
 */
export const unsortedNotes = (file: ProjectFile): ResearchItem[] =>
  shelvedItems(file).filter((item) => {
    if (item.archived) return false;
    const at = placeNow(file, placeOf(item.place));
    return !(at && placeStillThere(file, at));
  });

/**
 * **Add to the outline**: the rewrite (or the note) becomes a row under the
 * part of the outline it was sorted into — a subsection, a note, whatever kind
 * was asked for — titled with the note's title and carrying the words as its
 * own. The note is then archived: worked in, kept, out of the way.
 */
export const addNoteToOutline = (
  file: ProjectFile,
  itemId: ResearchItemId,
  outlineId: OutlineId,
  parentId: OutlineItemId,
  kind: string,
): { file: ProjectFile; rowId: OutlineItemId | null } => {
  const item = onlyLiving(file.researchItems).find((one) => (one.id as string) === (itemId as string));
  const outline = findOutline(file, outlineId);
  if (!item || !outline || !findOutlineItem(outline, parentId)) return { file, rowId: null };
  const made = addItem(file, outlineId, { parentId, kind, title: item.title });
  if (!made.itemId) return { file, rowId: null };
  const written = updateItem(made.file, outlineId, made.itemId, { body: textToPlace(item) });
  // Worked in: used (from Ken: *once the research note has been moved into
  // the outline, that will be considered used*) and archived, out of the way.
  const used = markResearchUsed(written, { itemId: item.id, confirmed: true });
  return { file: setResearchArchived(used, item.id, true), rowId: made.itemId };
};

// ------------------------------------------- the notes of one part, beside it

/**
 * The notes filed to one section or scene (from Ken: the scene or section box
 * *has the same right hand menu with imported notes*): those dropped on it,
 * and those dropped on the outline row it came from. In the order filed,
 * each once.
 */
export const notesForSection = (file: ProjectFile, unitId: string): ResearchItem[] => {
  const seen = new Set<string>();
  const out: ResearchItem[] = [];
  for (const folder of outlineFolders(file)) {
    const here =
      (folder.place.kind === 'section' && (folder.place.unitId as string) === unitId) ||
      (folder.place.kind === 'plan' && boundUnitOf(file, folder.place.itemId as string) === unitId);
    if (!here) continue;
    for (const note of folder.notes) {
      if (seen.has(note.id as string)) continue;
      seen.add(note.id as string);
      out.push(note);
    }
  }
  return out;
};

/** The outline rows that are a beat (bound to it), in every outline. */
const rowsBoundToBeat = (file: ProjectFile, beatId: string) =>
  (file.outlines ?? []).flatMap((outline) =>
    outline.items.filter((item) => (item.boundBeatId as string | null) === beatId).map((item) => ({ outline, item })),
  );

const boundUnitOf = (file: ProjectFile, itemId: string): string | null => {
  for (const outline of file.outlines ?? []) {
    const item = outline.items.find((one) => (one.id as string) === itemId);
    if (item) return (item.boundUnitId as string | null) ?? null;
  }
  return null;
};

/** The notes filed to one beat or subsection: those dropped on the outline row it came from. */
export const notesForBeat = (file: ProjectFile, beatId: string): ResearchItem[] => {
  const rows = new Set(rowsBoundToBeat(file, beatId).map(({ item }) => item.id as string));
  if (rows.size === 0) return [];
  const out: ResearchItem[] = [];
  for (const folder of outlineFolders(file)) {
    if (folder.place.kind === 'plan' && rows.has(folder.place.itemId as string)) out.push(...folder.notes);
  }
  return out;
};

/** Where a note beside a part's page was filed: on the part itself, or on the section or chapter it is in. */
export type NoteReach = 'here' | 'passage' | 'section' | 'chapter';

export interface PartNote {
  note: ResearchItem;
  from: NoteReach;
  /** The passage it was dropped on, for one that came up from a passage. */
  passage?: string;
}

/**
 * **Every note for one part, its section's and its chapter's too** (from Ken,
 * 6 December: *the notes will be sorted into the chapters, but it needs to be
 * under all subsections in a list in the right-hand menu so you can see those
 * notes … you need to see it under every subsection or beat*).
 *
 * A note dropped on a chapter in the outline used to show nowhere a writer
 * writes: only a section's box and a beat's own row were read. Now a beat's
 * list holds the notes filed to it, then those filed to its section, then
 * those filed to its chapter — each once, in the shelf's order within each, so
 * moving a note up or down (`moveNoteBeside`) is the order it keeps. A section
 * passes no beat and gets its own and its chapter's.
 */
export const notesForPart = (file: ProjectFile, part: { beatId?: string | null; unitId?: string | null }): PartNote[] => {
  const reach = new Map<string, NoteReach>();
  const passageTitle = new Map<string, string>();
  const rank: Record<NoteReach, number> = { here: 0, passage: 1, section: 2, chapter: 3 };
  const claim = (key: string, from: NoteReach): void => {
    const had = reach.get(key);
    // The nearest wins: a key that is both the section and an ancestor row stays the section.
    if (had === undefined || rank[from] < rank[had]) reach.set(key, from);
  };
  const keyOfRow = (itemId: OutlineItemId): string | null => {
    const place = placeNow(file, { kind: 'plan', itemId });
    return place ? placeKey(place) : null;
  };
  const beat = part.beatId ? file.beats.find((one) => (one.id as string) === part.beatId) : undefined;
  const unitId = (beat?.unitId as string | undefined) ?? part.unitId ?? null;

  for (const outline of file.outlines ?? []) {
    const starts = outline.items.filter(
      (item) =>
        (beat && (item.boundBeatId as string | null) === (beat.id as string)) ||
        (!beat && unitId !== null && (item.boundUnitId as string | null) === unitId),
    );
    for (const start of starts) {
      for (
        let at: OutlineItem | undefined = start, first = true;
        at;
        at = at.parentId ? outline.items.find((one) => one.id === at!.parentId) : undefined, first = false
      ) {
        const key = keyOfRow(at.id);
        if (!key) continue;
        if (at.kind === 'chapter') claim(key, 'chapter');
        else if (first) claim(key, beat ? 'here' : 'section');
        else {
          const level = trackLevelOf(outline, at);
          if (level === 'unit') claim(key, 'section');
          else if (level === 'beat' || level === 'beneath') claim(key, 'here');
        }
      }
      // **And the passages under it** (from Ken, 6 December: *it shows
      // passages, but it doesn't show any of the notes that are dropped into
      // those subsections*): a note dropped on a passage in the outline is
      // there to be used anywhere in its subsection.
      if (beat) {
        const walk = (parentId: OutlineItemId): void => {
          for (const child of outlineChildren(outline, parentId)) {
            const key = keyOfRow(child.id);
            if (key) {
              claim(key, 'passage');
              if (reach.get(key) === 'passage') passageTitle.set(key, rowTitle(file, child));
            }
            walk(child.id);
          }
        };
        walk(start.id);
      }
    }
  }
  if (unitId !== null) {
    claim(`s:${unitId}`, 'section');
    for (const marker of file.markers) {
      if (marker.kind !== 'chapter') continue;
      if (divisionSpan(file, marker.id).some((unit) => (unit.id as string) === unitId)) claim(`c:${marker.id}`, 'chapter');
    }
  }

  const out: PartNote[] = [];
  for (const item of onlyLiving(file.researchItems)) {
    if (item.archived) continue;
    const place = placeNow(file, placeOf(item.place));
    if (!place || !placeStillThere(file, place)) continue;
    const key = placeKey(place);
    const from = reach.get(key);
    if (!from) continue;
    const title = from === 'passage' ? passageTitle.get(key) : undefined;
    out.push({ note: item, from, ...(title !== undefined ? { passage: title } : {}) });
  }
  return out.sort((a, b) => rank[a.from] - rank[b.from]);
};

/**
 * Move a note up or down among the notes beside a page (from Ken, 6 December:
 * *you can sort them however you want*): it goes just before `beforeId`, or
 * just after `afterId`, on the shelf, which is the order every list of filed
 * notes reads in.
 */
export const moveNoteBeside = (
  file: ProjectFile,
  itemId: ResearchItemId | string,
  to: { beforeId: ResearchItemId | string } | { afterId: ResearchItemId | string },
): ProjectFile => {
  const moving = file.researchItems.find((one) => (one.id as string) === (itemId as string));
  const anchorId = ('beforeId' in to ? to.beforeId : to.afterId) as string;
  if (!moving || anchorId === (itemId as string)) return file;
  const rest = file.researchItems.filter((one) => one !== moving);
  const at = rest.findIndex((one) => (one.id as string) === anchorId);
  if (at === -1) return file;
  const index = 'beforeId' in to ? at : at + 1;
  return { ...file, researchItems: [...rest.slice(0, index), moving, ...rest.slice(index)] };
};

/**
 * The outline rows beneath a beat or subsection: anything deeper than a beat,
 * which is written in the beat's own screen rather than standing on the track
 * (from Ken: *anything beneath that will be in a right hand menu with the
 * beat or subsection writing screen*).
 */
export const rowsBeneathBeat = (file: ProjectFile, beatId: string): OutlineItem[] =>
  rowsBoundToBeat(file, beatId).flatMap(({ outline, item }) => {
    // In reading order, each row followed by the rows under it — the order
    // they print in, and the order the Passages list moves them in.
    const out: OutlineItem[] = [];
    const walk = (parentId: OutlineItem['id']): void => {
      for (const child of outlineChildren(outline, parentId)) {
        out.push(child);
        walk(child.id);
      }
    };
    walk(item.id);
    return out;
  });

/**
 * **Place text**, in a beat or subsection's writing screen (from Ken: *the
 * rewrite screen text will be added at the location of the cursor but still
 * be a block that can be dragged to the correct location, and in the corner a
 * button that says "place text" — that will turn the note green*).
 *
 * The rewrite (or the note) goes in as lines of its own — a block — just
 * after the line the cursor was in, or at the end where there was none. The
 * note is marked used in this beat. Returns the new lines' ids so the screen
 * can show the block that arrived.
 */
export const placeNoteText = (
  file: ProjectFile,
  itemId: ResearchItemId,
  beatId: BeatId,
  afterElementId: ManuscriptElementId | null,
): { ok: true; file: ProjectFile; elementIds: ManuscriptElementId[] } | { ok: false; why: string } => {
  const item = onlyLiving(file.researchItems).find((one) => (one.id as string) === (itemId as string));
  if (!item) return { ok: false, why: tx('That note is not on the shelf any more.') };
  const beat = file.beats.find((one) => one.id === beatId);
  if (!beat) return { ok: false, why: tx('That is not open any more.') };
  const lines = linesOf(file, textToPlace(item));
  if (lines.length === 0) return { ok: false, why: tx('There is nothing written to place yet.') };
  const elements = beat.manuscript.elements;
  const at = afterElementId ? elements.findIndex((one) => one.id === afterElementId) : -1;
  const index = at === -1 ? elements.length : at + 1;
  const next = [...elements.slice(0, index), ...lines, ...elements.slice(index)];
  let current = updateBeat(file, beat.id, { manuscript: { ...beat.manuscript, elements: next } });
  current = markResearchUsed(current, { itemId: item.id, beatId: beat.id });
  return { ok: true, file: current, elementIds: lines.map((one) => one.id) };
};


// ------------------------------------------------------- folding, shared

/**
 * Folding the outline beside the notes the way the Outliner folds it (from
 * Ken, 11 November: *the ability to collapse the outline in the research
 * section, same functionality as in the outline page*). A folder that is a
 * row of the outline folds by the row's own `collapsed`, so folding it in
 * Research folds it in the Outliner and the other way round, and it is kept
 * with the project. A part of the book the outline lacks has no row to keep
 * it on, and the column remembers it for the session only.
 */
const rowOf = (file: ProjectFile, folder: Pick<OutlineFolder, 'place'>) => {
  if (folder.place.kind !== 'plan') return null;
  const itemId = folder.place.itemId;
  for (const outline of file.outlines ?? []) {
    const item = outline.items.find((one) => one.id === itemId);
    if (item) return { outline, item };
  }
  return null;
};

/** Whether a folder is folded on the outline itself; null where it has no row to say. */
export const folderFolded = (file: ProjectFile, folder: Pick<OutlineFolder, 'place'>): boolean | null =>
  rowOf(file, folder)?.item.collapsed ?? null;

/** Fold or unfold folders that are rows of the outline; the others are left alone. */
export const foldFolders = (
  file: ProjectFile,
  folders: ReadonlyArray<Pick<OutlineFolder, 'place'>>,
  collapsed: boolean,
): ProjectFile =>
  folders.reduce((current, folder) => {
    const found = rowOf(current, folder);
    if (!found || found.item.collapsed === collapsed) return current;
    return updateItem(current, found.outline.id, found.item.id, { collapsed });
  }, file);
