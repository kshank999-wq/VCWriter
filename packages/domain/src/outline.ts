import { tx } from './say.js';
import { newId } from './ids.js';
import { nowIso } from './entities/common.js';
import { initialOrderKeys, orderKeyBetween } from './ordering.js';
import { outlineSchema, type Outline, type OutlineItem } from './entities/outline.js';
import { retitleScript } from './planning.js';
import { isInstructional, isWordProcessor } from './formats.js';
import type { ProjectFormat } from './entities/project.js';
import type { ResearchItem } from './entities/research.js';
import type { ProjectFile } from './project-file.js';
import type { OutlineId, OutlineItemId, ResearchItemId } from './ids.js';

/**
 * The Outliner (addendum 06), stages 1 and 4: the document, its shape rules,
 * and the research dragged into it.
 *
 * **A tree of typed rows.** A row's *type* says what it is and its *parent*
 * says how deep it is, and neither constrains the other (§4) — which is what
 * lets a Character sit under a beat, a Note under that Character, and an Idea
 * under the Note, without any of it being a special case.
 *
 * Everything here is pure and returns a new `ProjectFile`, like the rest of
 * the domain. Nothing in this file knows what an outline looks like.
 */

// -------------------------------------------------------- the document

/**
 * A new outline: a name and nothing in it.
 *
 * **No template** — the Sculptor refuses to offer a paradigm (addendum 03
 * §11) and this refuses for the same reason. A writer who wants three acts
 * types three rows.
 */
export const createOutline = (
  file: ProjectFile,
  input: { name?: string } = {},
): { file: ProjectFile; outline: Outline } => {
  const at = nowIso();
  const outline = outlineSchema.parse({
    id: newId<OutlineId>(),
    projectId: file.project.id,
    name: input.name ?? 'Outline',
    items: [],
    createdAt: at,
    updatedAt: at,
  });
  return { file: { ...file, outlines: [...(file.outlines ?? []), outline] }, outline };
};

export const outlinesOf = (file: ProjectFile): Outline[] => file.outlines ?? [];

export const findOutline = (file: ProjectFile, outlineId: OutlineId): Outline | null =>
  outlinesOf(file).find((outline) => outline.id === outlineId) ?? null;

const touch = <T extends { updatedAt: string }>(row: T): T => ({ ...row, updatedAt: nowIso() });

/** Whether a row stands for something real: a unit, a beat, or a chapter marker. */
const bound = (item: OutlineItem): boolean =>
  item.boundUnitId !== null || item.boundBeatId !== null || item.boundMarkerId !== null;

/**
 * **A chapter cannot hang under anything** (addendum 19 §2): a chapter inside a
 * section is not a thing a book can print, so it is the one kind whose place is
 * fixed at the top. Every move and every retyping asks this before acting.
 */
const mayHang = (kind: string, parentId: OutlineItemId | null): boolean => kind !== 'chapter' || parentId === null;

const withOutline = (
  file: ProjectFile,
  outlineId: OutlineId,
  change: (outline: Outline) => Outline,
): ProjectFile => {
  const outline = findOutline(file, outlineId);
  if (!outline) return file;
  const next = touch(change(outline));
  return {
    ...file,
    outlines: outlinesOf(file).map((candidate) => (candidate.id === outlineId ? next : candidate)),
    project: { ...file.project, updatedAt: nowIso() },
  };
};

// --------------------------------------------------------- reading it

const byOrder = (a: { orderKey: string }, b: { orderKey: string }): number =>
  a.orderKey < b.orderKey ? -1 : a.orderKey > b.orderKey ? 1 : 0;

/** The rows directly under one, or the top of the outline when null. */
export const outlineChildren = (outline: Outline, parentId: OutlineItemId | null): OutlineItem[] =>
  outline.items
    .filter((item) => item.parentId === parentId)
    // Ties break on the id, so two rows that share a key still have one order.
    .sort((a, b) => byOrder(a, b) || ((a.id as string) < (b.id as string) ? -1 : (a.id as string) > (b.id as string) ? 1 : 0));

/**
 * **Where a row lands on the track, read from its depth** (from Ken,
 * 11 November: *you have a scene or chapter that's the overall scene or
 * section box. Then you have a subsection or a beat. Anything else below that
 * is within that beat or subsection in a right-hand menu list that needs to be
 * dropped into the main manuscript or script*).
 *
 * - a **chapter** row is the chapter band;
 * - the first structural level under it (or at the top, without chapters) is a
 *   **section** — a box on the track — whether its row says Scene or Beat;
 * - the level under that is a **subsection**, a beat in the box;
 * - anything deeper is **beneath** its subsection: not on the track, but in
 *   that subsection's list beside the page, to be worked into the writing.
 *
 * A structural row hanging under a note or an idea is planning, and has no
 * level (`null`), as before.
 */
export type TrackLevel = 'chapter' | 'unit' | 'beat' | 'beneath';

const STRUCTURAL = new Set(['scene', 'beat']);

export const trackLevelOf = (outline: Outline, item: OutlineItem): TrackLevel | null => {
  if (item.kind === 'chapter') return 'chapter';
  if (!STRUCTURAL.has(item.kind)) return null;
  let depth = 0;
  let at = item.parentId ? outline.items.find((one) => one.id === item.parentId) : undefined;
  for (let step = 0; at && step <= outline.items.length; step += 1) {
    if (at.kind === 'chapter') break;
    if (!STRUCTURAL.has(at.kind)) return null;
    depth += 1;
    const parentId: OutlineItemId | null = at.parentId;
    at = parentId ? outline.items.find((one) => one.id === parentId) : undefined;
  }
  return depth === 0 ? 'unit' : depth === 1 ? 'beat' : 'beneath';
};

/** The section row a row stands in: the nearest row above it at the section level. */
export const sectionRowOf = (outline: Outline, item: OutlineItem): OutlineItem | null => {
  let at = item.parentId ? outline.items.find((one) => one.id === item.parentId) : undefined;
  for (let step = 0; at && step <= outline.items.length; step += 1) {
    if (trackLevelOf(outline, at) === 'unit') return at;
    const parentId: OutlineItemId | null = at.parentId;
    at = parentId ? outline.items.find((one) => one.id === parentId) : undefined;
  }
  return null;
};

/** The subsection row a row deeper than a subsection stands in, for its list beside the page. */
export const subsectionRowOf = (outline: Outline, item: OutlineItem): OutlineItem | null => {
  let at = item.parentId ? outline.items.find((one) => one.id === item.parentId) : undefined;
  for (let step = 0; at && step <= outline.items.length; step += 1) {
    if (trackLevelOf(outline, at) === 'beat') return at;
    const parentId: OutlineItemId | null = at.parentId;
    at = parentId ? outline.items.find((one) => one.id === parentId) : undefined;
  }
  return null;
};

const KEY_CHARS = /^[0-9A-Za-z]+$/;

/**
 * **The rows under one parent, given keys that can be put between** (from
 * Ken: *dragging the sections around doesn't work, it just snaps back… even
 * the little arrows don't work all the time*).
 *
 * A move works out a key between two neighbours, and that refuses — throws —
 * where two rows share a key or carry one it cannot read. An outline built over
 * months by imports, sends and syncs can hold such a pair, and then every move
 * near them failed whole and the row stayed where it was. So before a move
 * the siblings are checked, and where any pair is not strictly in order they
 * are re-keyed evenly in the order they are drawn: nothing on the screen
 * moves, and the move that follows has room.
 */
const withSpacedSiblings = (file: ProjectFile, outlineId: OutlineId, parentId: OutlineItemId | null): ProjectFile => {
  const outline = findOutline(file, outlineId);
  if (!outline) return file;
  const siblings = outlineChildren(outline, parentId);
  const sound = siblings.every(
    (item, index) =>
      KEY_CHARS.test(item.orderKey) &&
      !item.orderKey.endsWith('0') &&
      (index === 0 || (siblings[index - 1] as OutlineItem).orderKey < item.orderKey),
  );
  if (sound) return file;
  const keys = initialOrderKeys(siblings.length);
  const keyOf = new Map(siblings.map((item, index) => [item.id as string, keys[index] as string]));
  return withOutline(file, outlineId, (current) => ({
    ...current,
    items: current.items.map((item) =>
      keyOf.has(item.id as string) ? { ...item, orderKey: keyOf.get(item.id as string) as string } : item,
    ),
  }));
};

export const findOutlineItem = (outline: Outline, itemId: OutlineItemId): OutlineItem | null =>
  outline.items.find((item) => item.id === itemId) ?? null;

/** A row's parent, or null where it is at the top. */
export const outlineParent = (outline: Outline, item: OutlineItem): OutlineItem | null =>
  item.parentId === null ? null : findOutlineItem(outline, item.parentId);

export interface OutlineRow {
  item: OutlineItem;
  /** How far in it is drawn: zero at the top. */
  depth: number;
  /** How many rows hang under it, so a folded one can say what it hides. */
  childCount: number;
}

/**
 * The outline as it reads, top to bottom, with the depth of each row.
 *
 * **Depth is computed, never stored** (§4). A folded row's children are left
 * out entirely — the writer folded them — and their order is untouched, so
 * unfolding puts everything back exactly as it was.
 */
export const outlineRows = (outline: Outline, only?: ReadonlySet<string>): OutlineRow[] => {
  const rows: OutlineRow[] = [];
  const walk = (parentId: OutlineItemId | null, depth: number): void => {
    for (const item of outlineChildren(outline, parentId)) {
      if (only && !only.has(item.id as string)) continue;
      const children = outlineChildren(outline, item.id);
      rows.push({ item, depth, childCount: children.length });
      // A filtered outline ignores what is folded: hiding a row the writer
      // has just searched for, because it happens to sit inside something
      // they folded an hour ago, is the filter failing to do its one job.
      if (only || !item.collapsed) walk(item.id, depth + 1);
    }
  };
  walk(null, 0);
  return rows;
};

// --------------------------------------------------- searching it (§8)

/** What a search is looking for. Everything given must match. */
export interface OutlineFilter {
  /** Free text, matched against what a row says and what it is called. */
  query?: string;
  /** Only rows of these types. */
  kinds?: readonly string[];
  /** Only rows with this status. */
  status?: string;
  /** Only rows that came off the research shelf. */
  linked?: boolean;
  /** Only rows that are in the script, or only rows that are not. */
  promoted?: boolean;
}

const asks = (filter: OutlineFilter): boolean =>
  (filter.query ?? '').trim().length > 0 ||
  (filter.kinds?.length ?? 0) > 0 ||
  (filter.status ?? '').length > 0 ||
  filter.linked !== undefined ||
  filter.promoted !== undefined;

/**
 * Which rows a search finds, **and the rows they hang under** (§8).
 *
 * An outline row on its own says half of what it means: *Mara is calm* is a
 * different observation under *she enters the empty warehouse* than under *she
 * runs*. So a match brings its parents with it, and the hierarchy above a
 * result stays readable rather than the results arriving as a flat list that
 * has thrown away where each of them was.
 *
 * The ancestors are along for the ride and are not themselves results, which
 * is why they are not marked; what the writer searched for is.
 *
 * An empty filter finds everything, because a search nobody has typed into is
 * not a search.
 */
export const filterOutline = (
  file: ProjectFile,
  outline: Outline,
  filter: OutlineFilter,
): { shown: Set<string>; hits: Set<string> } => {
  if (!asks(filter)) {
    const all = new Set(outline.items.map((item) => item.id as string));
    return { shown: all, hits: new Set() };
  }

  const query = (filter.query ?? '').trim().toLowerCase();
  const hits = new Set<string>();

  for (const item of outline.items) {
    if (filter.kinds?.length && !filter.kinds.includes(item.kind)) continue;
    if (filter.status && item.status !== filter.status) continue;
    if (filter.linked !== undefined && (item.source?.type === 'research_item') !== filter.linked) continue;
    if (filter.promoted !== undefined && bound(item) !== filter.promoted) continue;
    if (query.length > 0) {
      // The name it shows, which for a linked row is the research item's.
      const said = `${rowTitle(file, item)} ${item.body}`.toLowerCase();
      if (!said.includes(query)) continue;
    }
    hits.add(item.id as string);
  }

  const shown = new Set(hits);
  for (const id of hits) {
    let walk = findOutlineItem(outline, id as unknown as OutlineItemId);
    for (let step = 0; walk?.parentId && step <= outline.items.length; step += 1) {
      shown.add(walk.parentId as string);
      walk = findOutlineItem(outline, walk.parentId);
    }
  }
  return { shown, hits };
};

/** Every status in use, so the filter can offer what is actually there. */
export const statusesIn = (outline: Outline): string[] =>
  [...new Set(outline.items.map((item) => item.status).filter((status) => status.length > 0))].sort();

// ------------------------------------------------ more than one at once

/**
 * Several rows taken out at once (§8).
 *
 * A selection may hold both a row and something under it; removing the outer
 * one takes the inner with it, so the subtrees are gathered first and removed
 * together rather than one call tripping over the last one's work.
 */
export const removeItems = (
  file: ProjectFile,
  outlineId: OutlineId,
  itemIds: readonly OutlineItemId[],
): ProjectFile => {
  const outline = findOutline(file, outlineId);
  if (!outline) return file;

  const doomed = new Set<string>();
  for (const itemId of itemIds) {
    if (!findOutlineItem(outline, itemId)) continue;
    for (const item of outlineSubtree(outline, itemId)) doomed.add(item.id as string);
  }
  if (doomed.size === 0) return file;

  return withOutline(file, outlineId, (current) => ({
    ...current,
    items: current.items.filter((item) => !doomed.has(item.id as string)),
  }));
};

/**
 * What a Delete would take, asked of the outline before the writer is asked
 * anything (addendum 19 §4).
 *
 * The Sculptor's `whatGoesWith` pointed at a tree. A selection may hold a row
 * and something under it, and the subtrees are gathered exactly as
 * `removeItems` gathers them, so this counts what would actually go rather
 * than what was clicked. A promoted row is counted apart because it is the
 * one the question has to be different for: the unit or beat it stands for
 * stays in the manuscript whatever happens here (addendum 06 §10), and saying
 * so is what keeps the question from being frightening.
 */
export interface WhatGoesRows {
  /** Rows, the chosen ones included. */
  rows: number;
  /** Of those, how many stand for a real unit or beat — which stays. */
  promoted: number;
  /** The chosen rows' titles, for the question; blank where untitled. */
  titles: string[];
}

export const whatGoesWithRows = (outline: Outline, itemIds: readonly OutlineItemId[]): WhatGoesRows => {
  const doomed = new Map<string, OutlineItem>();
  const titles: string[] = [];
  for (const itemId of itemIds) {
    const item = findOutlineItem(outline, itemId);
    if (!item) continue;
    titles.push(item.title.trim());
    for (const one of outlineSubtree(outline, itemId)) doomed.set(one.id as string, one);
  }
  const going = [...doomed.values()];
  return {
    rows: going.length,
    promoted: going.filter(bound).length,
    titles,
  };
};

/** The question, said before anything goes: what is chosen, and what goes with it. */
export const rowsRemovalQuestion = (going: WhatGoesRows): string => {
  if (going.rows === 0) return tx('Nothing is chosen.');
  const one = going.titles.length === 1;
  const name = one
    ? tx('“{title}”', { title: going.titles[0] || tx('this row') })
    : tx('these {count} rows', { count: going.titles.length });
  const under = going.rows - going.titles.length;
  if (under <= 0) return tx('Delete {name}?', { name });
  if (under === 1) {
    return one
      ? tx('Delete {name}? It takes {count} row under it too.', { name, count: under })
      : tx('Delete {name}? It takes {count} row under them too.', { name, count: under });
  }
  return one
    ? tx('Delete {name}? It takes {count} rows under it too.', { name, count: under })
    : tx('Delete {name}? It takes {count} rows under them too.', { name, count: under });
};

/**
 * What stays, where something chosen is already real. Null where nothing is,
 * because a comfort about nothing is noise. `manuscript` is the noun table's
 * word for this format — Script, Manuscript, Book — never assumed here.
 */
export const rowsRemovalComfort = (going: WhatGoesRows, manuscript: string): string | null => {
  if (going.promoted === 0) return null;
  const where = tx(manuscript).toLowerCase();
  return going.promoted === 1
    ? tx('One of them is already in the {where}; what it stands for stays there.', { where })
    : tx('{count} of them are already in the {where}; what they stand for stays there.', { count: going.promoted, where });
};

/** How far along several rows are, said once (§8). */
export const setRowsStatus = (
  file: ProjectFile,
  outlineId: OutlineId,
  itemIds: readonly OutlineItemId[],
  status: string,
): ProjectFile => {
  const wanted = new Set(itemIds.map((id) => id as string));
  if (wanted.size === 0) return file;
  return withOutline(file, outlineId, (outline) => ({
    ...outline,
    items: outline.items.map((item) =>
      wanted.has(item.id as string) && item.status !== status ? touch({ ...item, status }) : item,
    ),
  }));
};

/** Every row under this one, at any depth, itself included. */
export const outlineSubtree = (outline: Outline, itemId: OutlineItemId): OutlineItem[] => {
  const held = new Set<string>([itemId as string]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const item of outline.items) {
      if (item.parentId !== null && held.has(item.parentId as string) && !held.has(item.id as string)) {
        held.add(item.id as string);
        grew = true;
      }
    }
  }
  return outline.items.filter((item) => held.has(item.id as string));
};

/** Whether one row is somewhere under another: the check every move needs. */
export const isUnder = (outline: Outline, itemId: OutlineItemId, ancestorId: OutlineItemId): boolean => {
  let walk = findOutlineItem(outline, itemId);
  for (let step = 0; walk && step <= outline.items.length; step += 1) {
    if (walk.id === ancestorId) return step > 0;
    walk = walk.parentId ? findOutlineItem(outline, walk.parentId) : null;
  }
  return false;
};

/** How deep a row sits, counted from its parents rather than stored. */
export const depthOf = (outline: Outline, item: OutlineItem): number => {
  let depth = 0;
  let walk = outlineParent(outline, item);
  for (; walk && depth <= outline.items.length; depth += 1) walk = outlineParent(outline, walk);
  return depth;
};

/** Where a dragged row is dropped against a target row. */
export type DropZone = 'before' | 'after' | 'into';

/** Chapter above section above subsection; everything else is free. */
const STRUCTURE_RANK: Record<string, number> = { chapter: 0, heading: 0, scene: 1, beat: 2 };

/**
 * Where a dragged row actually lands, keeping the book's shape (from Ken:
 * *subsections should move with a section; fix the chapter, section,
 * subsection drag movement*).
 *
 * A row always moves with everything under it (`moveItem` changes only its
 * own parent). This decides the parent so the structure reads right:
 *
 *  - dropped on a row **deeper** in the structure than itself — a section on
 *    a subsection — it goes beside that row's own section instead, before or
 *    after it as the drop said; a section is never tucked into a subsection;
 *  - dropped **into** a row of its own rank or deeper, it goes after it
 *    instead, one section never hanging inside another;
 *  - dropped **beside** a row shallower than itself — a subsection beside a
 *    section — it goes into a section: the top of that one just below its
 *    line, the end of the one before just above it; a subsection never
 *    stands loose among sections.
 *
 * Notes, ideas and the rest have no rank and land exactly where dropped.
 */
export const dropPlacement = (
  outline: Outline,
  heldId: OutlineItemId,
  targetId: OutlineItemId,
  zone: DropZone,
): { parentId: OutlineItemId | null; afterId?: OutlineItemId | null; beforeId?: OutlineItemId | null } | null => {
  const held = findOutlineItem(outline, heldId);
  let target = findOutlineItem(outline, targetId);
  if (!held || !target || held.id === target.id) return null;
  const rank = STRUCTURE_RANK[held.kind];
  const plain = (row: OutlineItem, where: DropZone) => ({
    parentId: where === 'into' ? row.id : row.parentId,
    ...(where === 'before' ? { beforeId: row.id } : {}),
    ...(where === 'after' ? { afterId: row.id } : {}),
  });
  if (rank === undefined) return plain(target, zone);

  // Up to the row of the dragged row's own rank, or the one above it.
  let where = zone;
  for (let step = 0; step <= outline.items.length; step += 1) {
    const targetRank = STRUCTURE_RANK[target.kind];
    if (targetRank === undefined || targetRank > rank) {
      const parent = outlineParent(outline, target);
      if (!parent) break;
      target = parent;
      // Dropped among a section's subsections, a section goes after that
      // section: anywhere in its block reads as *after this one*.
      where = 'after';
      continue;
    }
    break;
  }
  if (target.id === held.id || isUnder(outline, target.id, held.id)) return null;

  const targetRank = STRUCTURE_RANK[target.kind];
  if (targetRank === rank || targetRank === undefined) {
    // **Dropped on a row of its own level, it takes that row's place**: above
    // it when dragged up, below it when dragged down. It went *after* the
    // row whatever the direction, so 1.2 dropped on 1.1 landed where it had
    // been — the snap back Ken saw.
    if (where === 'into') where = readsBefore(outline, held.id, target.id) ? 'after' : 'before';
    return plain(target, where);
  }
  // A shallower row: the dragged one goes inside it. Just below a section's
  // own line is the top of that section; just above it is the end of the
  // section before, where there is one of the same rank.
  if (where === 'before') {
    const siblings = outlineChildren(outline, target.parentId);
    const before = siblings[siblings.findIndex((one) => one.id === target!.id) - 1];
    if (before && STRUCTURE_RANK[before.kind] === targetRank && before.id !== held.id) return { parentId: before.id };
  }
  if (where === 'into') return { parentId: target.id };
  const first = outlineChildren(outline, target.id).find((one) => one.id !== held.id);
  return first ? { parentId: target.id, beforeId: first.id } : { parentId: target.id };
};

/**
 * A row dropped on the outline, by two rules a writer can predict (from Ken:
 * *if you drag onto an element it puts it as a sub element of that element;
 * if you drag in between, a line shows up to show where it is, and drops it
 * as the same level*).
 *
 * - **Onto** a row (`into`): it goes inside that row, as its last child, and
 *   takes the level under it — a section dropped on a chapter stays a
 *   section, a section dropped on a section becomes its subsection — with
 *   everything it carries moving down with it. A folded row opens.
 * - **Between** two rows (`before` / `after`): it goes beside the row the
 *   line is at, at that row's level.
 *
 * A row already on the track keeps its kind (and so does everything under
 * it): retyping a section that is a scene would part the plan from the
 * writing. It still moves, and the track follows (`alignScriptToOutline`).
 * Null where the drop makes no sense: onto itself or into its own branch.
 */
export const dropOutlineRow = (
  file: ProjectFile,
  outlineId: OutlineId,
  heldId: OutlineItemId,
  targetId: OutlineItemId,
  zone: DropZone,
  levels: readonly string[] = [],
): ProjectFile | null => {
  const outline = findOutline(file, outlineId);
  const held = outline ? findOutlineItem(outline, heldId) : null;
  const target = outline ? findOutlineItem(outline, targetId) : null;
  if (!outline || !held || !target || held.id === target.id) return null;
  if (isUnder(outline, target.id, held.id)) return null;
  const onTrack = outlineSubtree(outline, held.id).some((row) => row.boundUnitId || row.boundBeatId || row.boundMarkerId);
  const structural = (row: OutlineItem) => levels.includes(row.kind);

  if (zone === 'into') {
    const kind = structural(held) && !onTrack ? levelUnder(levels, target.kind) : null;
    if ((kind ?? held.kind) === 'chapter') return null;
    let next = relevel(file, outlineId, held.id, kind, levels);
    if (target.collapsed) {
      next = withOutline(next, outlineId, (current) => ({
        ...current,
        items: current.items.map((candidate) => (candidate.id === target.id ? touch({ ...candidate, collapsed: false }) : candidate)),
      }));
    }
    const moved = moveItem(next, outlineId, held.id, { parentId: target.id, afterId: null });
    return moved === next ? null : moved;
  }

  const kind = structural(held) && structural(target) && !onTrack ? target.kind : null;
  if ((kind ?? held.kind) === 'chapter' && target.parentId !== null) return null;
  const next = relevel(file, outlineId, held.id, kind, levels);
  const moved = moveItem(next, outlineId, held.id, {
    parentId: target.parentId,
    ...(zone === 'before' ? { beforeId: target.id } : { afterId: target.id }),
  });
  return moved === next && kind === null ? null : moved;
};

/** Whether one row reads above another, top to bottom, folds ignored. */
const readsBefore = (outline: Outline, a: OutlineItemId, b: OutlineItemId): boolean => {
  const order: string[] = [];
  const walk = (parentId: OutlineItemId | null): void => {
    for (const child of outlineChildren(outline, parentId)) {
      order.push(child.id as string);
      walk(child.id);
    }
  };
  walk(null);
  return order.indexOf(a as string) < order.indexOf(b as string);
};

// --------------------------------------------------------- writing it

/**
 * Where a row lands among its siblings.
 *
 * `afterId` puts it directly after the row named, and **null means the end**,
 * which is where a row added with nothing selected belongs. `beforeId` is the
 * other half, and exists because "the end" cannot express *first*: dropping
 * something above the opening scene is an ordinary thing to want and there was
 * no way to say it. Where both are given, `beforeId` wins.
 */
const keyFor = (
  siblings: readonly OutlineItem[],
  at: { afterId?: OutlineItemId | null; beforeId?: OutlineItemId | null },
): string => {
  if (siblings.length === 0) return initialOrderKeys(1)[0] as string;

  if (at.beforeId !== undefined && at.beforeId !== null) {
    const index = siblings.findIndex((item) => item.id === at.beforeId);
    if (index !== -1) {
      return orderKeyBetween(siblings[index - 1]?.orderKey ?? null, siblings[index]?.orderKey ?? null);
    }
  }

  const afterId = at.afterId ?? null;
  if (afterId === null) return orderKeyBetween(siblings[siblings.length - 1]?.orderKey ?? null, null);
  const index = siblings.findIndex((item) => item.id === afterId);
  if (index === -1) return orderKeyBetween(siblings[siblings.length - 1]?.orderKey ?? null, null);
  return orderKeyBetween(siblings[index]?.orderKey ?? null, siblings[index + 1]?.orderKey ?? null);
};

export const madeItem = (input: {
  outlineId: OutlineId;
  parentId: OutlineItemId | null;
  orderKey: string;
  kind: string;
  title: string;
}): OutlineItem => {
  const at = nowIso();
  return {
    id: newId<OutlineItemId>(),
    outlineId: input.outlineId,
    parentId: input.parentId,
    orderKey: input.orderKey,
    kind: input.kind,
    title: input.title,
    body: '',
    status: '',
    collapsed: false,
    boundUnitId: null,
    boundBeatId: null,
    boundMarkerId: null,
    source: null,
    createdAt: at,
    updatedAt: at,
  };
};

/**
 * A row, of any type, anywhere in the tree.
 *
 * There is one function rather than one per type, because **the type is a
 * word and the position is the position** (§4). `addScene` and `addCharacter`
 * would be the same function twice with the hierarchy baked into their names.
 */
export const addItem = (
  file: ProjectFile,
  outlineId: OutlineId,
  input: { parentId?: OutlineItemId | null; afterId?: OutlineItemId | null; kind?: string; title?: string } = {},
): { file: ProjectFile; itemId: OutlineItemId | null } => {
  if (!findOutline(file, outlineId)) return { file, itemId: null };
  file = withSpacedSiblings(file, outlineId, input.parentId ?? null);
  const outline = findOutline(file, outlineId) as Outline;

  const parentId = input.parentId ?? null;
  if (parentId !== null && !findOutlineItem(outline, parentId)) return { file, itemId: null };
  const kind = input.kind ?? 'note';
  if (!mayHang(kind, parentId)) return { file, itemId: null };

  const item = madeItem({
    outlineId,
    parentId,
    orderKey: keyFor(outlineChildren(outline, parentId), { afterId: input.afterId ?? null }),
    kind,
    title: input.title ?? '',
  });

  return {
    file: withOutline(file, outlineId, (current) => ({ ...current, items: [...current.items, item] })),
    itemId: item.id,
  };
};

/**
 * What a row says, and what it is. Anything not given is left alone.
 *
 * Retitling a **promoted** row retitles the scene, beat or chapter it is (§6,
 * addendum 19 §2): they are one object, so there is no version of this where
 * the row and the script say different things.
 *
 * A nested row cannot be retyped into a chapter (addendum 19 §2); the rest of
 * the patch still lands, so nothing else typed alongside is lost.
 */
export const updateItem = (
  file: ProjectFile,
  outlineId: OutlineId,
  itemId: OutlineItemId,
  patch: Partial<Pick<OutlineItem, 'title' | 'body' | 'kind' | 'status' | 'collapsed'>>,
): ProjectFile => {
  const outline = findOutline(file, outlineId);
  const before = outline ? findOutlineItem(outline, itemId) : null;
  const { kind, ...rest } = patch;
  const allowed = kind !== undefined && before && mayHang(kind, before.parentId) ? { ...rest, kind } : rest;
  const next = withOutline(file, outlineId, (current) => ({
    ...current,
    items: current.items.map((item) => (item.id === itemId ? touch({ ...item, ...allowed }) : item)),
  }));
  if (patch.title === undefined || !before) return next;
  if (before.boundUnitId !== null) return retitleScript(next, { unitId: before.boundUnitId }, patch.title);
  if (before.boundBeatId !== null) return retitleScript(next, { beatId: before.boundBeatId }, patch.title);
  if (before.boundMarkerId !== null) return retitleScript(next, { markerId: before.boundMarkerId }, patch.title);
  return next;
};

/**
 * A row and everything under it, taken out of the outline.
 *
 * **Nothing in the script is touched** — a row is a plan until it is promoted,
 * and even a promoted one only loses its plan here (§10). The scene stays.
 */
export const removeItem = (file: ProjectFile, outlineId: OutlineId, itemId: OutlineItemId): ProjectFile => {
  const outline = findOutline(file, outlineId);
  if (!outline || !findOutlineItem(outline, itemId)) return file;
  const doomed = new Set(outlineSubtree(outline, itemId).map((item) => item.id as string));
  return withOutline(file, outlineId, (current) => ({
    ...current,
    items: current.items.filter((item) => !doomed.has(item.id as string)),
  }));
};

/**
 * A row moved to a new parent and a new place among its siblings, **with
 * everything under it**.
 *
 * The one rule that makes a tree a tree: **a row cannot be moved inside
 * itself.** Dropping a scene onto one of its own beats would cut the branch
 * off from the trunk and leave a ring of rows that is no longer reachable from
 * the top, so it is refused rather than repaired.
 */
export const moveItem = (
  file: ProjectFile,
  outlineId: OutlineId,
  itemId: OutlineItemId,
  to: { parentId: OutlineItemId | null; afterId?: OutlineItemId | null; beforeId?: OutlineItemId | null },
): ProjectFile => {
  const outline = findOutline(file, outlineId);
  const item = outline ? findOutlineItem(outline, itemId) : null;
  if (!outline || !item) return file;
  if (to.parentId !== null && !findOutlineItem(outline, to.parentId)) return file;
  if (to.parentId === itemId) return file;
  if (to.parentId !== null && isUnder(outline, to.parentId, itemId)) return file;
  if (!mayHang(item.kind, to.parentId)) return file;

  file = withSpacedSiblings(file, outlineId, to.parentId);
  const spaced = findOutline(file, outlineId) as Outline;
  // The dragged row is lifted out of the list before the key is worked out,
  // so "after the row below me" is a real move rather than a no-op.
  const siblings = outlineChildren(spaced, to.parentId).filter((candidate) => candidate.id !== itemId);
  const orderKey = keyFor(siblings, to);

  return withOutline(file, outlineId, (current) => ({
    ...current,
    items: current.items.map((candidate) =>
      candidate.id === itemId ? touch({ ...candidate, parentId: to.parentId, orderKey }) : candidate,
    ),
  }));
};

/**
 * One step deeper: under the row above it, as its last child.
 *
 * **The row above is the only place it can go.** A row indented past a
 * sibling it is not next to would be under something that is not above it on
 * the screen, which is not what the key means. The first row of a group has
 * nothing above it at its own level, and nothing happens.
 */
export const indentItem = (
  file: ProjectFile,
  outlineId: OutlineId,
  itemId: OutlineItemId,
  levels: readonly string[] = [],
): ProjectFile => {
  const outline = findOutline(file, outlineId);
  const item = outline ? findOutlineItem(outline, itemId) : null;
  if (!outline || !item) return file;

  const siblings = outlineChildren(outline, item.parentId);
  const at = siblings.findIndex((candidate) => candidate.id === itemId);
  const above = at > 0 ? siblings[at - 1] : null;
  if (!above) return file;

  // Only a row that is part of the structure is retyped on the way in.
  const kind = levels.includes(item.kind) ? levelUnder(levels, above.kind) : null;
  const retyped = relevel(file, outlineId, itemId, kind, levels);
  // **It stays where it stands** (from Ken: *when you tab, it drops it to
  // the bottom; it needs to stay in its position*). Under an open row the
  // last child is the line it is already on. Under a folded one the row is
  // standing right below the fold, so it goes in first and the fold opens —
  // last, it vanished into the folded branch and turned up at its foot.
  if (above.collapsed) {
    const opened = withOutline(retyped, outlineId, (current) => ({
      ...current,
      items: current.items.map((candidate) => (candidate.id === above.id ? touch({ ...candidate, collapsed: false }) : candidate)),
    }));
    const first = outlineChildren(findOutline(opened, outlineId) as Outline, above.id).find((one) => one.id !== itemId);
    return moveItem(opened, outlineId, itemId, first ? { parentId: above.id, beforeId: first.id } : { parentId: above.id });
  }
  return moveItem(retyped, outlineId, itemId, { parentId: above.id, afterId: null });
};

/**
 * The structural level a row takes under a parent of this kind (from Ken:
 * *if you hit Tab then it moves in to section or subsection*): the level one
 * down from the parent's, or the top level under nothing. Null where the
 * parent is not part of the structure, which leaves the row's kind alone.
 */
const levelUnder = (levels: readonly string[], parentKind: string | null): string | null => {
  if (levels.length === 0) return null;
  if (parentKind === null) return levels[0] ?? null;
  const at = levels.indexOf(parentKind);
  if (at === -1) return null;
  return levels[Math.min(at + 1, levels.length - 1)] ?? null;
};

/**
 * Retype a structural row to a new level, and everything structural under it
 * by the same number of steps, so a chapter moved in becomes a section and its
 * sections become subsections. Rows outside the structure keep their kind.
 */
const relevel = (file: ProjectFile, outlineId: OutlineId, itemId: OutlineItemId, kind: string | null, levels?: readonly string[]): ProjectFile => {
  const outline = findOutline(file, outlineId);
  const item = outline ? findOutlineItem(outline, itemId) : null;
  if (!outline || !item || kind === null || item.kind === kind) return file;
  const ladder = levels ?? LADDERS.find((one) => one.includes(item.kind) && one.includes(kind)) ?? [];
  const from = ladder.indexOf(item.kind);
  const to = ladder.indexOf(kind);
  if (from === -1 || to === -1) return file;
  const shift = to - from;
  const under = new Set(outlineSubtree(outline, itemId).map((one) => one.id as string));
  return withOutline(file, outlineId, (current) => ({
    ...current,
    items: current.items.map((candidate) => {
      if (!under.has(candidate.id as string)) return candidate;
      const at = ladder.indexOf(candidate.kind);
      if (at === -1) return candidate;
      const next = ladder[Math.max(0, Math.min(ladder.length - 1, at + shift))]!;
      return next === candidate.kind ? candidate : touch({ ...candidate, kind: next });
    }),
  }));
};

/**
 * The structural levels of a format's outline, top first: what Tab and
 * Shift+Tab step a row through. A book's chapter, section and subsection; a
 * story's scene and beat; nothing in a document, whose headings are free.
 */
export const outlineLevels = (format: ProjectFormat): readonly string[] =>
  isInstructional(format) ? ['chapter', 'scene', 'beat'] : isWordProcessor(format) ? [] : ['scene', 'beat'];

/** The structural ladders the outline knows: a book's, and a story's. */
const LADDERS: ReadonlyArray<readonly string[]> = [
  ['chapter', 'scene', 'beat'],
  ['scene', 'beat'],
];

/**
 * One step out: a sibling of its parent, directly after it.
 *
 * **Directly after, rather than at the end**, because a row outdented out of
 * the middle of a scene belongs where the scene is, not at the bottom of the
 * outline. Rows that were under it come with it; rows that were *after* it
 * stay where they were, under the parent — outdenting moves one branch, not
 * the rest of the trunk.
 */
export const outdentItem = (
  file: ProjectFile,
  outlineId: OutlineId,
  itemId: OutlineItemId,
  levels: readonly string[] = [],
): ProjectFile => {
  const outline = findOutline(file, outlineId);
  const item = outline ? findOutlineItem(outline, itemId) : null;
  const parent = outline && item ? outlineParent(outline, item) : null;
  if (!outline || !item || !parent) return file;

  const grand = parent.parentId ? findOutlineItem(outline, parent.parentId) : null;
  // Only a row that is part of the structure is retyped on the way out.
  const kind = levels.includes(item.kind) ? levelUnder(levels, grand?.kind ?? null) : null;
  const retyped = relevel(file, outlineId, itemId, kind, levels);
  return moveItem(retyped, outlineId, itemId, { parentId: parent.parentId, afterId: parent.id });
};

/** A row moved one place among its siblings, keeping everything under it. */
export const nudgeItem = (
  file: ProjectFile,
  outlineId: OutlineId,
  itemId: OutlineItemId,
  direction: -1 | 1,
): ProjectFile => {
  const found = findOutline(file, outlineId);
  const item = found ? findOutlineItem(found, itemId) : null;
  if (!found || !item) return file;

  file = withSpacedSiblings(file, outlineId, item.parentId);
  const outline = findOutline(file, outlineId) as Outline;
  const siblings = outlineChildren(outline, item.parentId);
  const at = siblings.findIndex((candidate) => candidate.id === itemId);
  const to = at + direction;
  if (at === -1) return file;
  if (to < 0 || to >= siblings.length) {
    // **Past the end of its own group, into the next one** (from Ken: *even
    // the little arrows don't work all the time*): the first subsection of a
    // section goes up to the end of the section above, the last goes down to
    // the top of the section below — beside rows of its parent's own kind only.
    const parent = item.parentId ? findOutlineItem(outline, item.parentId) : null;
    if (!parent) return file;
    const uncles = outlineChildren(outline, parent.parentId);
    const next = uncles[uncles.findIndex((one) => one.id === parent.id) + direction];
    if (!next || next.kind !== parent.kind) return file;
    const inside = outlineChildren(outline, next.id);
    return moveItem(
      file,
      outlineId,
      itemId,
      direction === -1 ? { parentId: next.id, afterId: null } : inside[0] ? { parentId: next.id, beforeId: inside[0].id } : { parentId: next.id },
    );
  }

  const before = direction === 1 ? siblings[to]?.orderKey ?? null : siblings[to - 1]?.orderKey ?? null;
  const after = direction === 1 ? siblings[to + 1]?.orderKey ?? null : siblings[to]?.orderKey ?? null;

  return withOutline(file, outlineId, (current) => ({
    ...current,
    items: current.items.map((candidate) =>
      candidate.id === itemId ? touch({ ...candidate, orderKey: orderKeyBetween(before, after) }) : candidate,
    ),
  }));
};

/** Fold or unfold everything at once (§8). */
export const foldAll = (file: ProjectFile, outlineId: OutlineId, collapsed: boolean): ProjectFile =>
  withOutline(file, outlineId, (outline) => ({
    ...outline,
    items: outline.items.map((item) =>
      // Only rows that hold something can be folded; folding a leaf would
      // leave a disclosure arrow with nothing behind it.
      item.collapsed === collapsed || outlineChildren(outline, item.id).length === 0
        ? item
        : touch({ ...item, collapsed }),
    ),
  }));

export const renameOutline = (file: ProjectFile, outlineId: OutlineId, name: string): ProjectFile =>
  withOutline(file, outlineId, (outline) => ({ ...outline, name }));

/** How much of the outline is in the script, for the header (§6). */
export const outlineTally = (outline: Outline): { rows: number; scenes: number; promoted: number } => ({
  rows: outline.items.length,
  scenes: outline.items.filter((item) => item.kind === 'scene').length,
  promoted: outline.items.filter(bound).length,
});

// ------------------------------------ research, dragged in (§5)

/**
 * What a research item becomes when it is dropped into the outline.
 *
 * The category it is filed under says it: a name from **Characters** arrives
 * as a Character, a place from **Locations** as a Setting. That is the whole
 * of the guess, and where the folder is the writer's own — a system key it has
 * no equivalent for — it arrives as a Note, which is the type that claims
 * least about what the thing is.
 */
const FROM_CATEGORY: Record<string, string> = {
  characters: 'character',
  locations: 'setting',
  props: 'prop',
  ideas: 'idea',
  plot_points: 'beat',
  themes: 'note',
};

export const kindForResearch = (systemKey: string | null): string =>
  (systemKey ? FROM_CATEGORY[systemKey] : undefined) ?? 'note';

/**
 * A row that **references** a research item rather than copying it (§5).
 *
 * The reference is the point. A copy would be the same words in two places,
 * and the moment the writer edits one of them the outline is telling a
 * different story from the shelf — which is exactly what §5 of the source
 * specification means by "linked reference rather than an unrelated copy".
 *
 * So the row's **name is the research item's** and is read through to it, and
 * its **body is its own**: *what this character wants in this scene* is not a
 * fact about the character, and belongs to the row.
 *
 * The same item can be dropped in more than once. A character appears in many
 * scenes, and each of those is a different thing to say about them; this is
 * not the Sculptor's one-claim rule, because a reference is not a claim.
 */
export const addResearchRow = (
  file: ProjectFile,
  outlineId: OutlineId,
  researchItemId: ResearchItemId,
  input: { parentId?: OutlineItemId | null; afterId?: OutlineItemId | null; beforeId?: OutlineItemId | null } = {},
): { file: ProjectFile; itemId: OutlineItemId | null } => {
  const outline = findOutline(file, outlineId);
  const source = file.researchItems.find((candidate) => candidate.id === researchItemId);
  if (!outline || !source) return { file, itemId: null };

  const parentId = input.parentId ?? null;
  if (parentId !== null && !findOutlineItem(outline, parentId)) return { file, itemId: null };

  const category = file.researchCategories.find((candidate) => candidate.id === source.categoryId);
  const at = nowIso();
  const item: OutlineItem = {
    id: newId<OutlineItemId>(),
    outlineId,
    parentId,
    orderKey: keyFor(outlineChildren(outline, parentId), input),
    kind: kindForResearch(category?.systemKey ?? null),
    // Kept as well as referenced, so an outline still reads if the item is
    // ever removed from the shelf — the reference is what is read, and this
    // is what is left when there is nothing to read through to.
    title: source.title,
    body: '',
    status: '',
    collapsed: false,
    boundUnitId: null,
    boundBeatId: null,
    boundMarkerId: null,
    source: { type: 'research_item', id: researchItemId as string },
    createdAt: at,
    updatedAt: at,
  };

  return {
    file: withOutline(file, outlineId, (current) => ({ ...current, items: [...current.items, item] })),
    itemId: item.id,
  };
};

/**
 * What a row is called: the research item's name where it has one.
 *
 * **Read through rather than copied across**, so renaming on the shelf renames
 * every row that references it and there is no version of this where the two
 * disagree. A row that references something no longer on the shelf falls back
 * to the name it arrived with, which is better than going blank.
 */
export const rowTitle = (file: ProjectFile, item: OutlineItem): string => {
  if (item.source?.type !== 'research_item') return item.title;
  const source = file.researchItems.find((candidate) => (candidate.id as string) === item.source?.id);
  return source ? source.title : item.title;
};

/** The research item a row references, where it still exists. */
export const rowSource = (file: ProjectFile, item: OutlineItem): ResearchItem | null => {
  if (item.source?.type !== 'research_item') return null;
  return file.researchItems.find((candidate) => (candidate.id as string) === item.source?.id) ?? null;
};

/** Every row referencing this research item, so the shelf can say it is in use. */
export const rowsUsing = (outline: Outline, researchItemId: ResearchItemId): OutlineItem[] =>
  outline.items.filter(
    (item) => item.source?.type === 'research_item' && item.source.id === (researchItemId as string),
  );
