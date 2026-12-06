import { addBeat, addMarker, addUnit, moveBeat, moveUnit, removeMarker, removeUnit, updateBeat } from './mutations.js';
import { manuscriptElementSchema } from './entities/manuscript.js';
import { newId, type ManuscriptElementId } from './ids.js';
import { beatsForUnit, tracksInOrder, unitsInStoryOrder } from './selectors.js';
import { orderKeyBetween } from './ordering.js';
import { holdsWholeWorks, isCollection, isInstructional, nounsFor } from './formats.js';
import { defaultMarkerKind } from './markers.js';
import { nowIso } from './entities/common.js';
import { addItem, findOutline, findOutlineItem, outlineChildren, outlineParent, outlinesOf, sectionRowOf, trackLevelOf } from './outline.js';
import { passagesOf } from './passages.js';
import { claimedInScript, retitleScript } from './planning.js';
import { alignScriptToOutline } from './outline-link.js';
import type { Outline, OutlineItem } from './entities/outline.js';
import type { Beat, StoryMarker, StructuralUnit } from './entities/structure.js';
import type { ProjectFile } from './project-file.js';
import type { BeatId, OutlineId, OutlineItemId, StoryMarkerId, StructuralUnitId } from './ids.js';
import { N_, tx } from './say.js';

/**
 * Promotion: the outline into the script (addendum 06 §6), stage 5.
 *
 * **The point of the whole thing.** Everything before this is arranging, and
 * this is where the arrangement becomes the script — §12 says as much.
 *
 * Promotion *is* binding, the mechanism the board already uses: the same
 * one-claim rule, the same two-way rename, the same refusal to reorder the
 * script behind the writer's back. So this file is the Outliner's half of what
 * `sculptor-binding.ts` is for the board, and the rules that are about the
 * *pair* — who has claimed what, who gets renamed — live in `planning.ts`,
 * where there is one of each of them rather than two that would drift.
 */

/** What a row of this kind becomes in the script, if anything. */
export type PromoteKind = 'unit' | 'beat' | 'chapter' | null;

/**
 * What a row can become.
 *
 * **Scenes, beats — and chapters** (addendum 19 §2). Notes, Ideas, Characters,
 * Settings and Props are the writer's planning: they stay in the outline,
 * where they can be read while the scene is written, and there is nothing in
 * the script for them to turn into (§6). A chapter becomes a `chapter` story
 * marker, which is what a chapter in the manuscript has always been.
 */
export const promoteKindOf = (item: OutlineItem): PromoteKind =>
  item.kind === 'scene' ? 'unit' : item.kind === 'beat' ? 'beat' : item.kind === 'chapter' ? 'chapter' : null;

/**
 * What a row becomes, **read from where it sits** rather than from its kind
 * alone (from Ken, 11 November, `trackLevelOf`): a chapter, a section, a
 * subsection — or nothing on the track, for a row deeper than a subsection,
 * which stays in its subsection's list beside the page.
 */
export const promoteKindIn = (outline: Outline, item: OutlineItem): PromoteKind => {
  const level = trackLevelOf(outline, item);
  // A row deeper than a subsection is a **passage** of it (from Ken, 15
  // November, `passages.ts`): it goes into the book as a beat straight after
  // its subsection, untitled and unnumbered, and is not a box on the track.
  return level === 'chapter' ? 'chapter' : level === 'unit' ? 'unit' : level === 'beat' || level === 'beneath' ? 'beat' : null;
};

export const isPromoted = (item: OutlineItem): boolean =>
  item.boundUnitId !== null || item.boundBeatId !== null || item.boundMarkerId !== null;

/** The scene, beat or chapter marker a row **is**, resolved; null for a plan. */
export const promotedOf = (
  file: ProjectFile,
  item: OutlineItem,
): { kind: 'unit'; unit: StructuralUnit } | { kind: 'beat'; beat: Beat } | { kind: 'marker'; marker: StoryMarker } | null => {
  if (item.boundUnitId !== null) {
    const unit = file.units.find((candidate) => candidate.id === item.boundUnitId);
    return unit ? { kind: 'unit', unit } : null;
  }
  if (item.boundBeatId !== null) {
    const beat = file.beats.find((candidate) => candidate.id === item.boundBeatId);
    return beat ? { kind: 'beat', beat } : null;
  }
  if (item.boundMarkerId !== null) {
    const marker = file.markers.find((candidate) => candidate.id === item.boundMarkerId);
    return marker ? { kind: 'marker', marker } : null;
  }
  return null;
};

/** Why a row cannot go into the script, in the words the panel will use. */
export type Refusal =
  | 'nothing to promote'
  | 'already in the script'
  | 'its scene is still a plan'
  | 'there is no track to put a scene in'
  | 'a chapter starts on a section, and this one has none yet'
  | 'it belongs in its subsection, not on the track';

/** The Scene rows directly under a row, in their order — what a chapter is made of. */
const sectionsUnder = (outline: Outline, item: OutlineItem): OutlineItem[] =>
  outlineChildren(outline, item.id).filter((child) => trackLevelOf(outline, child) === 'unit');

/**
 * Whether this row can be sent to the script, and what to say when it cannot.
 *
 * Every refusal here is a sentence a writer can act on, which is the point of
 * answering rather than simply failing: *its scene is still a plan* tells them
 * what to do next, and a button that does nothing does not.
 *
 * A chapter with nothing under it is refused rather than given an empty
 * section to hang its marker on (addendum 19 §2): a marker starts *on* a
 * unit, and making one up would be inventing writing.
 */
export const canPromote = (file: ProjectFile, outline: Outline, item: OutlineItem): Refusal | null => {
  const kind = promoteKindIn(outline, item);
  if (kind === null) return 'nothing to promote';
  if (isPromoted(item)) return 'already in the script';
  if (kind === 'unit') return tracksInOrder(file).length === 0 ? 'there is no track to put a scene in' : null;
  if (kind === 'chapter') {
    if (tracksInOrder(file).length === 0) return 'there is no track to put a scene in';
    return sectionsUnder(outline, item).length === 0
      ? 'a chapter starts on a section, and this one has none yet'
      : null;
  }
  // A beat lives inside a scene and never floats in a track (spec §19), so
  // there is nowhere to put one whose scene has not been written yet. The
  // scene is the **section it stands in**, however deep: a subsection inside
  // a subsection is a subsection of the same section (from Ken: *add all to
  // track didn't add them all*).
  return sectionRowOf(outline, item)?.boundUnitId ? null : 'its scene is still a plan';
};

const writeRow = (
  file: ProjectFile,
  outlineId: OutlineId,
  itemId: OutlineItemId,
  patch: Partial<OutlineItem>,
): ProjectFile => {
  const at = new Date().toISOString();
  return {
    ...file,
    outlines: outlinesOf(file).map((candidate) =>
      candidate.id === outlineId
        ? {
            ...candidate,
            items: candidate.items.map((item) => (item.id === itemId ? { ...item, ...patch, updatedAt: at } : item)),
            updatedAt: at,
          }
        : candidate,
    ),
    project: { ...file.project, updatedAt: at },
  };
};

/**
 * Where a scene goes in the story, read off the outline: **after the scene of
 * the nearest promoted row above it, or before the nearest promoted row below
 * it, and at the end when it has neither.**
 *
 * Both directions matter. A row at the top of its group has nothing above it,
 * and landing at the end of the script because of that would put the first
 * scene last, which is the opposite of what the outline says.
 *
 * **Nothing already in the script moves** (§6, §10): this only says where one
 * new scene belongs.
 */
/**
 * Where a sibling stands in the script: the first and last position of what
 * it is, or null for a plan. A scene stands in one place; a chapter stands
 * across every unit its marker covers (addendum 19 §2), so what lands after
 * one lands after the whole of it rather than between its first section and
 * its second.
 */
type PlaceOf = (other: OutlineItem) => { first: number; last: number } | null;

const indexAmong = (item: OutlineItem, siblings: readonly OutlineItem[], placeOf: PlaceOf, end: number): number => {
  const at = siblings.findIndex((candidate) => candidate.id === item.id);

  for (let index = at - 1; index >= 0; index -= 1) {
    const place = placeOf(siblings[index] as OutlineItem);
    if (place) return place.last + 1;
  }
  for (let index = at + 1; index < siblings.length; index += 1) {
    const place = placeOf(siblings[index] as OutlineItem);
    if (place) return place.first;
  }
  return end;
};

/** Where each row at the unit level stands, in the story order. */
const unitPlaces = (file: ProjectFile): PlaceOf => {
  const order = unitsInStoryOrder(file).map((unit) => unit.id as string);
  return (other) => {
    if (other.boundMarkerId !== null) {
      const span = divisionSpan(file, other.boundMarkerId).map((unit) => order.indexOf(unit.id as string));
      return span.length === 0 ? null : { first: span[0] as number, last: span[span.length - 1] as number };
    }
    const anchor = anchorUnitOf(file, other);
    const position = anchor === null ? -1 : order.indexOf(anchor);
    return position === -1 ? null : { first: position, last: position };
  };
};

/** Where each row inside a unit stands, among its beats. */
const beatPlaces = (order: readonly Beat[]): PlaceOf => (other) => {
  const position = other.boundBeatId === null ? -1 : order.findIndex((beat) => beat.id === other.boundBeatId);
  return position === -1 ? null : { first: position, last: position };
};

/**
 * The subsection rows a section holds, and the passages under them, at any
 * depth, in reading order — each subsection followed by its passages.
 */
const beatRowsIn = (outline: Outline, sectionId: OutlineItemId): OutlineItem[] => {
  const out: OutlineItem[] = [];
  const walk = (parentId: OutlineItemId): void => {
    for (const child of outlineChildren(outline, parentId)) {
      const level = trackLevelOf(outline, child);
      if (level === 'unit') continue;
      if (level === 'beat' || level === 'beneath') out.push(child);
      walk(child.id);
    }
  };
  walk(sectionId);
  return out;
};

/** One row into the script, without its children. */
const promoteOne = (
  file: ProjectFile,
  outlineId: OutlineId,
  itemId: OutlineItemId,
): { file: ProjectFile; unitId: StructuralUnitId | null; beatId: BeatId | null } => {
  const outline = findOutline(file, outlineId);
  const item = outline ? findOutlineItem(outline, itemId) : null;
  // A chapter is `promoteChapter`'s, being its sections and then a marker.
  if (!outline || !item || promoteKindIn(outline, item) === 'chapter' || canPromote(file, outline, item) !== null) {
    return { file, unitId: null, beatId: null };
  }

  const title = item.title.trim();
  const siblings = outlineChildren(outline, item.parentId);

  if (promoteKindIn(outline, item) === 'unit') {
    const track = tracksInOrder(file)[0] as { id: Parameters<typeof addUnit>[1]['trackId'] };
    const made = addUnit(file, {
      trackId: track.id,
      title,
      index: indexAmong(item, siblings, unitPlaces(file), file.units.length),
    });
    return {
      file: writeRow(made.file, outlineId, itemId, { boundUnitId: made.unit.id }),
      unitId: made.unit.id,
      beatId: null,
    };
  }

  // The section it stands in, at any depth, and its place among that
  // section's subsections in reading order.
  const section = sectionRowOf(outline, item) as OutlineItem;
  const unitId = section.boundUnitId as StructuralUnitId;
  const order = beatsForUnit(file, unitId);
  const inSection = beatRowsIn(outline, section.id);
  void siblings;
  const made = addBeat(file, { unitId, title, index: indexAmong(item, inSection, beatPlaces(order), order.length) });
  // **A book's subsection takes its words with it** (addendum 28 §10, from
  // Ken: *if the node is still yellow, then you know the text isn't in the
  // manuscript yet*). A note worked into the outline carries its rewrite as
  // the row's words, and on the track they become the subsection's text — a
  // paragraph each. A screenplay's beat row keeps its words as planning.
  const words = isInstructional(file.project.format) ? item.body.trim() : '';
  const withWords = words
    ? updateBeat(made.file, made.beat.id, {
        manuscript: {
          elements: words
            .split(/\n\s*\n/)
            .map((paragraph) => paragraph.replace(/\s*\n\s*/g, ' ').trim())
            .filter((paragraph) => paragraph.length > 0)
            .map((paragraph) =>
              manuscriptElementSchema.parse({ id: newId<ManuscriptElementId>(), type: 'paragraph', text: paragraph, characterId: null, attributes: {} }),
            ),
        },
      })
    : made.file;
  return {
    file: writeRow(withWords, outlineId, itemId, { boundBeatId: made.beat.id }),
    unitId,
    beatId: made.beat.id,
  };
};

/**
 * **Send to Script**: a scene and its beats, in one move, in their order (§6).
 *
 * A scene row becomes a `StructuralUnit` and its child **Beat** rows become the
 * beats inside it. The supporting rows under those beats — the Notes, the
 * Ideas, the Characters — are not promoted and not lost: they are the writer's
 * planning, and they stay in the outline where they can be read while the
 * scene is written.
 *
 * Links to research survive without being carried, because they were
 * references and the ids do not change.
 *
 * A row already in the script is left exactly as it is rather than made twice,
 * which is the source specification's duplicate warning seen from the inside —
 * so sending a scene whose first beat is already real promotes the rest and
 * leaves that one alone.
 */
export const promoteRow = (
  file: ProjectFile,
  outlineId: OutlineId,
  itemId: OutlineItemId,
): { file: ProjectFile; unitId: StructuralUnitId | null; beats: BeatId[]; markerId: StoryMarkerId | null } => {
  const outline = findOutline(file, outlineId);
  const item = outline ? findOutlineItem(outline, itemId) : null;
  if (outline && item && promoteKindIn(outline, item) === 'chapter') return promoteChapter(file, outline, item);

  const first = promoteOne(file, outlineId, itemId);
  if (first.unitId === null && first.beatId === null) return { file, unitId: null, beats: [], markerId: null };
  if (first.beatId !== null) return { file: first.file, unitId: first.unitId, beats: [first.beatId], markerId: null };

  // The scene is real; now its beats, in the order the outline has them, so
  // each lands after the one before it.
  let current = first.file;
  const beats: BeatId[] = [];
  const grown = findOutline(current, outlineId) as Outline;
  // Every subsection in it, at any depth, in reading order.
  for (const child of beatRowsIn(grown, itemId)) {
    if (isPromoted(child)) continue;
    const made = promoteOne(current, outlineId, child.id);
    current = made.file;
    if (made.beatId) beats.push(made.beatId);
  }

  return { file: current, unitId: first.unitId, beats, markerId: null };
};

/**
 * **A chapter is a page, not a container** (addendum 19 §2).
 *
 * Nothing is written *in* a chapter — it announces the subject and the writing
 * begins at the first section — which is exactly what a story marker is. So
 * promoting a Chapter row promotes the sections beneath it, each a unit with
 * its subsections as beats, in their order, and then places a `chapter`
 * marker on the first of them with the chapter's title, and binds the row to
 * the marker. From then on the two are one thing.
 *
 * A section already in the book is left where it is, as `promoteRow` has
 * always left a scene; the marker goes on whichever section reads first in
 * the outline, real before or real now. A chapter with no section under it
 * is refused by `canPromote` before anything happens here, because a marker
 * has to start on a unit and there is none to start it on.
 */
const promoteChapter = (
  file: ProjectFile,
  outline: Outline,
  item: OutlineItem,
): { file: ProjectFile; unitId: StructuralUnitId | null; beats: BeatId[]; markerId: StoryMarkerId | null } => {
  const nothing = { file, unitId: null, beats: [], markerId: null };
  if (canPromote(file, outline, item) !== null) return nothing;

  let current = file;
  const beats: BeatId[] = [];
  for (const section of sectionsUnder(outline, item)) {
    if (isPromoted(section)) continue;
    const made = promoteRow(current, outline.id, section.id);
    current = made.file;
    beats.push(...made.beats);
  }

  const grown = findOutline(current, outline.id) as Outline;
  const first = sectionsUnder(grown, item).find((section) => section.boundUnitId !== null);
  if (!first || first.boundUnitId === null) return nothing;

  const placed = addMarker(current, { unitId: first.boundUnitId, kind: 'chapter', title: item.title.trim() });
  return {
    file: writeRow(placed.file, outline.id, item.id, { boundMarkerId: placed.marker.id }),
    unitId: first.boundUnitId,
    beats,
    markerId: placed.marker.id,
  };
};

/**
 * **Add all to track** (from Ken: *it's difficult to tell what's in the track
 * and what's not. You need to be able to have add all to track, which will
 * take everything that's missing and put it in the track where it's supposed
 * to be*).
 *
 * Every chapter, section and subsection still a plan is promoted, in the
 * outline's own order, each by `promoteRow` — so it lands where a single *Add
 * to track* would put it, and a section brings its subsections. Rows that
 * cannot go yet (a chapter with no section) are left as plans and counted, so
 * the press can say what it did and what it could not.
 */
export const promoteAll = (file: ProjectFile, outlineId: OutlineId): { file: ProjectFile; added: number; left: number } => {
  // A row bound to a section, beat or chapter that has since been deleted
  // from the track reads as in it and would be passed over; it is a plan
  // again, so it goes back in (from Ken: *it's not transferring anything*).
  let current = releaseDangling(file, outlineId);
  let added = 0;
  // Rounds, because a subsection can go only once its section has.
  for (let round = 0; round < 4; round += 1) {
    const outline = findOutline(current, outlineId);
    if (!outline) break;
    let moved = false;
    for (const row of outlineRowsInOrder(outline)) {
      const live = findOutline(current, outlineId);
      const item = live ? findOutlineItem(live, row.id) : null;
      if (!live || !item || promoteKindIn(live, item) === null || isPromoted(item)) continue;
      if (canPromote(current, live, item) !== null) continue;
      const before = current;
      current = promoteRow(current, outlineId, item.id).file;
      if (current !== before) {
        moved = true;
        const after = findOutline(current, outlineId);
        added += after ? after.items.filter((one) => isPromoted(one)).length - live.items.filter((one) => isPromoted(one)).length : 0;
      }
    }
    if (!moved) break;
  }
  // And what is in the track already but has been moved in the outline goes
  // where the outline now has it — *where it's supposed to be*.
  current = alignScriptToOutline(current);
  const final = findOutline(current, outlineId);
  const left = final ? final.items.filter((one) => promoteKindIn(final, one) !== null && !isPromoted(one)).length : 0;
  return { file: current, added, left };
};

/**
 * The rows Add all to track could not place, and why, in words a writer can
 * act on (from Ken: *the add all to track does not work*). It placed what it
 * could and passed the rest over in silence, so a subsection with no section
 * above it looked like a button that did nothing.
 */
export const refusedRows = (
  file: ProjectFile,
  outlineId: OutlineId,
): Array<{ item: OutlineItem; why: string }> => {
  const outline = findOutline(file, outlineId);
  if (!outline) return [];
  const PLAIN: Record<string, string> = {
    'a chapter starts on a section, and this one has none yet': N_('a chapter needs a section inside it first'),
    'its scene is still a plan': N_('it needs a section above it — drag it onto one'),
    'there is no track to put a scene in': N_('there is no track to put it on'),
  };
  return outlineRowsInOrder(outline)
    .filter((item) => promoteKindIn(outline, item) !== null && !isPromoted(item))
    .map((item) => {
      const why = canPromote(file, outline, item) ?? N_('it could not be placed');
      // The refusal itself is a key the panel compares; what is said is its plain words.
      return { item, why: tx(PLAIN[why] ?? why) };
    });
};

/** Rows whose binding names something no longer in the project, made plans again. */
const releaseDangling = (file: ProjectFile, outlineId: OutlineId): ProjectFile => {
  const outline = findOutline(file, outlineId);
  if (!outline) return file;
  const dangling = outline.items.filter((item) => isPromoted(item) && promotedOf(file, item) === null);
  return dangling.reduce((current, item) => unpromoteRow(current, outlineId, item.id), file);
};

/** Every row, top to bottom as the outline reads, folds ignored. */
const outlineRowsInOrder = (outline: Outline): OutlineItem[] => {
  const out: OutlineItem[] = [];
  const walk = (parentId: OutlineItemId | null): void => {
    for (const child of outlineChildren(outline, parentId)) {
      out.push(child);
      walk(child.id);
    }
  };
  walk(null);
  return out;
};

/**
 * Both stay, no longer joined.
 *
 * The scene keeps its place in the script and everything written in it; the row
 * keeps its place in the outline and goes back to being a plan. Taking a
 * promoted row out of the outline is the same: §10 says deleting one offers to
 * unbind rather than to delete the scene, and the writing is never what the ×
 * on a row is allowed to cost. A chapter's marker stays for the same reason.
 */
export const unpromoteRow = (file: ProjectFile, outlineId: OutlineId, itemId: OutlineItemId): ProjectFile =>
  writeRow(file, outlineId, itemId, { boundUnitId: null, boundBeatId: null, boundMarkerId: null });

// ------------------------------------------- what a chapter is made of

/**
 * The units a chapter marker covers, read off the story order: from the unit
 * it starts on up to the next chapter's, or to the end (addendum 19 §2).
 *
 * **Never stored.** Which sections a division holds is a fact about where the
 * markers fall, so moving a section into the stretch puts it in the division
 * with nothing run — the same absence the section numbers rest on.
 *
 * It was `chapterSpan` while a chapter and a collection's story — both of
 * them chapter-kind markers — were all that asked; `collection.ts` had to
 * carry a comment explaining why a *story* read a *chapter*'s span, which is
 * the name having stretched past what it says. An **episode** is a different
 * kind, so the rename came with the fix (addendum 22 §7a).
 */
export const divisionSpan = (file: ProjectFile, markerId: StoryMarkerId): StructuralUnit[] => {
  const marker = file.markers.find((candidate) => candidate.id === markerId);
  if (!marker) return [];
  const order = unitsInStoryOrder(file);
  const start = order.findIndex((unit) => unit.id === marker.unitId);
  if (start === -1) return [];
  // It ends at the next marker **of its own kind**. It read `chapter`
  // outright while chapters and a collection's stories were the only callers
  // — both of them chapter-kind — and an episode, which is not, would have
  // run to the end of the series rather than stopping at the next episode.
  const starts = new Set(
    file.markers.filter((one) => one.kind === marker.kind && one.id !== markerId).map((one) => one.unitId as string),
  );
  const end = order.findIndex((unit, at) => at > start && starts.has(unit.id as string));
  return order.slice(start, end === -1 ? order.length : end);
};

/**
 * Whether nothing at all is written in a division — the story somebody
 * started by accident (addendum 22 §7, from Ken: *I added a story by
 * accident. I need the ability to remove a story also*). A **reading**, not a
 * flag: writing a word in it changes the answer with nothing run.
 */
const emptyDivision = (file: ProjectFile, markerId: StoryMarkerId): boolean =>
  divisionSpan(file, markerId).every((unit) =>
    beatsForUnit(file, unit.id).every((beat) => beat.manuscript.elements.every((element) => element.text.trim().length === 0)),
  );

/** Whether no other division starts earlier in the story order. */
const isFirstDivision = (file: ProjectFile, markerId: StoryMarkerId): boolean => {
  const order = unitsInStoryOrder(file).map((unit) => unit.id as string);
  const at = (id: StoryMarkerId): number => {
    const marker = file.markers.find((one) => one.id === id);
    return marker ? order.indexOf(marker.unitId as string) : -1;
  };
  const mine = at(markerId);
  if (mine === -1) return false;
  return file.markers
    .filter((one) => one.kind === 'chapter' && one.id !== markerId)
    .every((one) => {
      const where = order.indexOf(one.unitId as string);
      return where === -1 || where > mine;
    });
};

/** What goes if a division is removed, or why it may not be (§7, §9ac). */
export interface DivisionRemoval {
  /** What a press would do, in the format's own nouns. Empty where refused. */
  comfort: string;
  /** Why there is no press, in a sentence a writer can act on. */
  refusal: string | null;
}

/**
 * What goes if this division is removed, in the writer's own nouns (§7), and
 * **where a division is never removed at all** (addendum 20 §9ac).
 *
 * §7's answer had two halves and neither was *delete the story*: where
 * something is written, **the break goes and the words stay**, joining the
 * division before, because a heading is not the writing under it; where
 * nothing is written, the division and its empty sections go, which is the
 * one Ken first hit. Which of the two it is is read every time rather than
 * asked.
 *
 * **The first half is right about a chapter and wrong about a story** (§9ac,
 * from Ken: *it also merged story two and three together into one story for
 * some reason… it shouldn't merge these stories ever*). Letting a chapter's
 * words run on into the chapter before is an editorial act a novelist
 * performs; running two stories of a collection together is not an act
 * anybody performs on purpose, and `holdsWholeWorks` is the one place that
 * knows the difference. So where the division is a whole work and has writing
 * in it, there is no removal to offer and the sentence says what to do
 * instead — an **empty** one still goes, which was §7's whole ask.
 */
export const divisionRemoval = (file: ProjectFile, markerId: StoryMarkerId): DivisionRemoval => {
  const nouns = nounsFor(file.project.format);
  const noun = tx(nouns.division).toLowerCase();
  const sections = divisionSpan(file, markerId);
  if (emptyDivision(file, markerId)) {
    return {
      comfort:
        sections.length === 1
          ? tx('Nothing is written in it, so the {division} and its empty section go.', { division: noun })
          : tx('Nothing is written in it, so the {division} and its empty sections go.', { division: noun }),
      refusal: null,
    };
  }
  if (holdsWholeWorks(file.project.format)) {
    return {
      comfort: '',
      refusal: tx(
        'This {division} has writing in it, and a {division} is never run together with the one before it. Cut the writing on the Write page if the {division} is to go.',
        { division: noun },
      ),
    };
  }
  const one = sections.length === 1;
  // There is nothing before the first one to join, so the words simply stay
  // where they are and stand ahead of what is now the first. Saying *joins
  // the one before* there would be a promise about a place that does not
  // exist — the words survive either way, but only one of the two sentences
  // is true.
  if (isFirstDivision(file, markerId)) {
    return {
      comfort: one
        ? tx('The {division} break goes. Its section stays where it is, ahead of the first {division}; not a word is cut.', { division: noun })
        : tx('The {division} break goes. Its sections stay where they are, ahead of the first {division}; not a word is cut.', { division: noun }),
      refusal: null,
    };
  }
  return {
    comfort: one
      ? tx('The {division} break goes. Its section joins the one before; not a word is cut.', { division: noun })
      : tx('The {division} break goes. Its sections join the one before; not a word is cut.', { division: noun }),
    refusal: null,
  };
};

/**
 * **The writing that no division claims** (§9ab, from Ken: *the story is still
 * there, but it now no longer shows up in the left menu bar… each story needs
 * to be held together not merged with other stories*).
 *
 * A division is a marker over the sections that follow it, so the sections
 * **ahead of the first marker** belong to nothing — and every reading that
 * lists the book reads the markers, so that writing is listed nowhere while
 * its pages are quietly filed under the division that follows. That is how a
 * story disappears from both rails and stays in the book, which is what Ken
 * met after a × took a break away.
 *
 * It answers only where the book **has** divisions. Where there are none the
 * story is simply the story, and listing every section as unclaimed would
 * invent a complaint about a book nobody has broken.
 */
export const unclaimedUnits = (file: ProjectFile): StructuralUnit[] => {
  const kind = defaultMarkerKind(file.project.format);
  const starts = new Set(file.markers.filter((one) => one.kind === kind).map((one) => one.unitId as string));
  /**
   * **Where a book with no divisions at all has none of these.** A collection's
   * writing always belongs to a story — that is what the format is — so a
   * collection with no markers has every section unclaimed, which is addendum
   * 22 §8's broken state said out loud. Any other format need not be divided:
   * a novel nobody has cut into chapters is the story, and listing every unit
   * would invent a complaint about a book that is fine.
   */
  if (starts.size === 0 && !isCollection(file.project.format)) return [];
  const out: StructuralUnit[] = [];
  for (const unit of unitsInStoryOrder(file)) {
    if (starts.has(unit.id as string)) break;
    out.push(unit);
  }
  return out;
};

/** What starting a division here would do, or why it may not be asked for. */
export interface DivisionStart {
  /** The section it would begin at. Null where it may not be asked for. */
  unitId: StructuralUnitId | null;
  /** The button's words, where there is a button. */
  act: string | null;
  /** What a press would do, in the format's own nouns. */
  comfort: string;
  /** Why there is none, in a sentence a writer can act on. */
  refusal: string | null;
}

/**
 * **Whether a division may be started here** (§9ab), the exact inverse of
 * `divisionRemoval` — and the thing whose absence made that × the one act in
 * the room a writer could not take back.
 *
 * §9x put a × on every page and answered a division's own page with *the
 * break goes and the words stay*, which is honest. What it never asked is
 * whether anything could put the break **back**: nothing in Layout, nothing
 * on the Stories rail (*+ New story* makes a new empty section at the end,
 * which is a different act), and nothing in the Add menu — so a press on a
 * page lost a story out of both rails with no way to the state before it.
 *
 * **A division begins where a section begins**, which is the one rule here. A
 * marker sits on a unit, so starting one mid-section would mean splitting the
 * writing, and that is the manuscript's act and not this room's; the refusal
 * says so rather than quietly starting it a page early.
 */
export const divisionStart = (file: ProjectFile, unitId: StructuralUnitId | null): DivisionStart => {
  const noun = tx(nounsFor(file.project.format).division).toLowerCase();
  const none = (refusal: string): DivisionStart => ({ unitId: null, act: null, comfort: '', refusal });
  if (unitId === null) {
    return none(tx('A {division} begins where a section begins. Choose a page that opens one.', { division: noun }));
  }
  const unit = file.units.find((one) => one.id === unitId);
  if (!unit) return none(tx('The book is still being set.'));
  const kind = defaultMarkerKind(file.project.format);
  const standing = file.markers.find((one) => one.unitId === unitId);
  if (standing && standing.kind === kind) {
    return none(tx('A {division} already begins on this page.', { division: noun }));
  }
  // How much writing it would gather: from here to the next break of its own
  // kind, which is `divisionSpan`'s rule asked before the marker exists.
  const order = unitsInStoryOrder(file);
  const at = order.findIndex((one) => one.id === unitId);
  const starts = new Set(file.markers.filter((one) => one.kind === kind).map((one) => one.unitId as string));
  let held = 0;
  for (let next = at; next < order.length; next += 1) {
    if (next > at && starts.has(order[next]!.id as string)) break;
    held += 1;
  }
  return {
    unitId,
    act: tx('Start a {division} here…', { division: noun }),
    comfort:
      held === 1
        ? tx('The section from here to the next {division} becomes one {division}. Not a word is cut.', { division: noun })
        : tx('The {count} sections from here to the next {division} become one {division}. Not a word is cut.', { count: held, division: noun }),
    refusal: null,
  };
};

/**
 * Start one. **It refuses the same things again** (`trackRemoval`'s shape), so
 * a caller cannot get past the reading by not reading it — and it is
 * `addMarker`, which has updated a marker already standing on a unit since it
 * was written, so there is no second idea here of what a division is.
 */
export const startDivision = (file: ProjectFile, unitId: StructuralUnitId, title = ''): ProjectFile => {
  if (divisionStart(file, unitId).unitId === null) return file;
  return addMarker(file, { unitId, title, kind: defaultMarkerKind(file.project.format) }).file;
};

/**
 * Take a division out: the marker, and its sections too where nothing is
 * written in them. One act, so the Stories rail in the workspace and the
 * Layout rail cannot disagree about what a × does — `divisionRemoval` has
 * already said it in words.
 */
export const removeDivision = (file: ProjectFile, markerId: StoryMarkerId): ProjectFile => {
  const marker = file.markers.find((candidate) => candidate.id === markerId);
  if (!marker) return file;
  // **It refuses the same thing again** (`trackRemoval`'s shape, §9ac): a
  // caller cannot run two stories together by not reading the sentence that
  // says it is never done, and three screens press this.
  if (divisionRemoval(file, markerId).refusal) return file;
  const sections = emptyDivision(file, markerId) ? divisionSpan(file, markerId) : [];
  let next = removeMarker(file, markerId);
  for (const unit of sections) next = removeUnit(next, unit.id);
  return next;
};

/**
 * Move a chapter — a story in a collection — as a block (addendum 22 §3):
 * its span goes, in its own order, to stand before another chapter's span
 * or at the end of the story, and only the units that moved get a new key.
 * The rail's drag reads this; the Outliner's *Move the chapter to match* is
 * the same idea pointed at a row. Nothing is stored about the chapter but
 * where its sections fall, which is why moving them is moving it.
 */
export const moveChapterBlock = (file: ProjectFile, markerId: StoryMarkerId, beforeMarkerId: StoryMarkerId | null): ProjectFile => {
  if (markerId === beforeMarkerId) return file;
  const span = divisionSpan(file, markerId);
  if (span.length === 0) return file;
  const moving = new Set(span.map((unit) => unit.id as string));
  const rest = unitsInStoryOrder(file).filter((unit) => !moving.has(unit.id as string));
  let at = rest.length;
  if (beforeMarkerId !== null) {
    const target = file.markers.find((marker) => marker.id === beforeMarkerId);
    if (!target) return file;
    at = rest.findIndex((unit) => unit.id === target.unitId);
    if (at === -1) return file;
  }
  let before = at > 0 ? (rest[at - 1]?.orderKey ?? null) : null;
  const after = rest[at]?.orderKey ?? null;
  const timestamp = nowIso();
  const keys = new Map<string, string>();
  for (const unit of span) {
    const key = orderKeyBetween(before, after);
    keys.set(unit.id as string, key);
    before = key;
  }
  return {
    ...file,
    project: { ...file.project, updatedAt: timestamp },
    units: file.units.map((unit) => (keys.has(unit.id as string) ? { ...unit, orderKey: keys.get(unit.id as string)!, updatedAt: timestamp } : unit)),
  };
};

/**
 * The unit a row stands at in the story: its own, or the one its chapter
 * marker starts on. Null for a plan and for a beat, which stands in a unit
 * rather than among them.
 */
const anchorUnitOf = (file: ProjectFile, item: OutlineItem): string | null => {
  if (item.boundUnitId !== null) return item.boundUnitId as string;
  if (item.boundMarkerId !== null) {
    return (file.markers.find((marker) => marker.id === item.boundMarkerId)?.unitId as string | undefined) ?? null;
  }
  return null;
};

/** The scenes a row could be, in story order: every one not already spoken for. */
export const promotableUnits = (file: ProjectFile, itemId: OutlineItemId | null = null): StructuralUnit[] => {
  const taken = claimedInScript(file, itemId as string | null).units;
  return unitsInStoryOrder(file).filter((unit) => !taken.has(unit.id as string));
};

/**
 * This row **is** that scene, where the writer picks one that already exists
 * rather than making a new one.
 *
 * The row's name wins where it has one, because that is what the writer typed
 * in front of them; where the row is blank it takes the script's, so binding to
 * a scene that already has a name reads as recognising it rather than wiping
 * it.
 */
export const bindRow = (
  file: ProjectFile,
  outlineId: OutlineId,
  itemId: OutlineItemId,
  unitId: StructuralUnitId,
): ProjectFile => {
  const outline = findOutline(file, outlineId);
  const item = outline ? findOutlineItem(outline, itemId) : null;
  const unit = file.units.find((candidate) => candidate.id === unitId);
  if (!outline || !item || !unit) return file;
  if (promoteKindIn(outline, item) !== 'unit') return file;
  if (claimedInScript(file, itemId as string).units.has(unitId as string)) return file;

  const title = item.title.trim() || unit.title;
  return retitleScript(
    writeRow(file, outlineId, itemId, { boundUnitId: unitId, boundBeatId: null, title }),
    { unitId },
    title,
  );
};

// ----------------------------- when the outline and the script disagree

/**
 * A promoted row whose neighbours in the outline are in a different order in
 * the script (§6).
 *
 * Moving a row moves the row, always — the outline never reorders the script
 * behind the writer's back. So the disagreement is said out loud instead, and
 * the offer to fix it is one click and is the writer's.
 */
export interface OutOfStepRow {
  itemId: OutlineItemId;
  /** The sibling it disagrees with, by name, for the sentence. */
  otherTitle: string;
  /** True where the outline puts this one first, which is what the script would become. */
  outlineFirst: boolean;
}

export const rowOutOfStep = (file: ProjectFile, outline: Outline, itemId: OutlineItemId): OutOfStepRow | null => {
  const item = findOutlineItem(outline, itemId);
  if (!item || !isPromoted(item)) return null;

  const siblings = outlineChildren(outline, item.parentId);
  const at = siblings.findIndex((candidate) => candidate.id === itemId);
  if (at === -1) return null;

  const parent = outlineParent(outline, item);
  // A chapter stands where its marker's unit stands (addendum 19 §2), so two
  // chapters, or a chapter and a section beside it, compare by their first
  // units in the story order.
  const amongUnits = item.boundUnitId !== null || item.boundMarkerId !== null;
  const order = amongUnits
    ? unitsInStoryOrder(file).map((unit) => unit.id as string)
    : parent?.boundUnitId
      ? beatsForUnit(file, parent.boundUnitId).map((beat) => beat.id as string)
      : file.beats.map((beat) => beat.id as string);

  const positionOf = (candidate: OutlineItem): number => {
    const id = amongUnits ? anchorUnitOf(file, candidate) : (candidate.boundBeatId as string | null);
    return id === null ? -1 : order.indexOf(id);
  };

  const mine = positionOf(item);
  if (mine === -1) return null;

  // The nearest promoted sibling either side is the one the sentence is
  // about: a disagreement with something three rows away is not what a writer
  // is looking at.
  for (const step of [-1, 1] as const) {
    for (let index = at + step; index >= 0 && index < siblings.length; index += step) {
      const other = siblings[index] as OutlineItem;
      const theirs = positionOf(other);
      if (theirs === -1) continue;
      const outlineFirst = step === 1;
      const scriptFirst = mine < theirs;
      if (outlineFirst !== scriptFirst) {
        return { itemId, otherTitle: other.title.trim() || tx('the one beside it'), outlineFirst };
      }
      break;
    }
  }
  return null;
};

/**
 * Move the script to match the outline, for one row, because the writer asked.
 *
 * The scene goes to the position its row has among its promoted siblings, and
 * nothing else is touched. **This is the only way the outline ever changes the
 * story order, and it is always a click.**
 */
export const followOutline = (file: ProjectFile, outlineId: OutlineId, itemId: OutlineItemId): ProjectFile => {
  const outline = findOutline(file, outlineId);
  const item = outline ? findOutlineItem(outline, itemId) : null;
  if (!outline || !item || !isPromoted(item)) return file;

  const siblings = outlineChildren(outline, item.parentId);
  if (siblings.findIndex((candidate) => candidate.id === itemId) === -1) return file;

  if (item.boundMarkerId !== null) return followChapter(file, item, siblings);

  if (item.boundUnitId !== null) {
    const order = unitsInStoryOrder(file);
    const positionOf = (id: string) => order.findIndex((unit) => (unit.id as string) === id);
    // The index `moveUnit` wants counts every scene but this one, so a scene
    // moving down loses the place it is vacating.
    const target = indexAmong(item, siblings, unitPlaces(file), order.length);
    const here = positionOf(item.boundUnitId as string);
    const index = here !== -1 && target > here ? target - 1 : target;
    const unit = file.units.find((candidate) => candidate.id === item.boundUnitId);
    if (!unit) return file;
    // Its own track: the outline says where a scene is in the story, never
    // which thread it belongs to (addendum 02 §8).
    return moveUnit(file, { unitId: item.boundUnitId, toTrackId: unit.trackId, index });
  }

  const unitId = outlineParent(outline, item)?.boundUnitId ?? null;
  if (unitId === null || item.boundBeatId === null) return file;
  const order = beatsForUnit(file, unitId);
  const positionOf = (id: string) => order.findIndex((beat) => (beat.id as string) === id);
  const target = indexAmong(item, siblings, beatPlaces(order), order.length);
  const here = positionOf(item.boundBeatId as string);
  const index = here !== -1 && target > here ? target - 1 : target;
  return moveBeat(file, { beatId: item.boundBeatId, toUnitId: unitId, index });
};

/**
 * A chapter moved to match the outline moves **the whole of it** (addendum
 * 19 §2): every unit its marker covers, as one block, to after the last unit
 * of whatever promoted sibling is above it in the outline — or before the
 * first unit of the one below, or to the end. A chapter is a page and its
 * sections are what it is; moving the page and leaving them behind would
 * put the heading of chapter three over the sections of chapter two.
 *
 * The block is walked one unit at a time and each lands directly after the
 * one placed before it, read from the live order, so nothing is counted
 * twice however the block and its neighbours were interleaved.
 */
const followChapter = (file: ProjectFile, item: OutlineItem, siblings: readonly OutlineItem[]): ProjectFile => {
  const block = divisionSpan(file, item.boundMarkerId as StoryMarkerId).map((unit) => unit.id as string);
  if (block.length === 0) return file;
  const moving = new Set(block);

  /** The units a sibling stands for, first to last, or nothing for a plan. */
  const spanOf = (sibling: OutlineItem): string[] => {
    if (sibling.boundMarkerId !== null) {
      return divisionSpan(file, sibling.boundMarkerId).map((unit) => unit.id as string).filter((id) => !moving.has(id));
    }
    const anchor = anchorUnitOf(file, sibling);
    return anchor === null || moving.has(anchor) ? [] : [anchor];
  };

  const at = siblings.findIndex((candidate) => candidate.id === item.id);
  let after: string | null = null;
  let before: string | null = null;
  for (let index = at - 1; index >= 0 && after === null; index -= 1) {
    const span = spanOf(siblings[index] as OutlineItem);
    if (span.length > 0) after = span[span.length - 1] as string;
  }
  if (after === null) {
    for (let index = at + 1; index < siblings.length && before === null; index += 1) {
      const span = spanOf(siblings[index] as OutlineItem);
      if (span.length > 0) before = span[0] as string;
    }
  }

  let current = file;
  let previous: string | null = null;
  for (const unitId of block) {
    const unit = current.units.find((candidate) => (candidate.id as string) === unitId);
    if (!unit) continue;
    // `moveUnit` counts every unit but the one moving, so the place is read
    // from the order with this one lifted out.
    const rest = unitsInStoryOrder(current).map((one) => one.id as string).filter((id) => id !== unitId);
    const index =
      previous !== null
        ? rest.indexOf(previous) + 1
        : after !== null
          ? rest.indexOf(after) + 1
          : before !== null
            ? rest.indexOf(before)
            : rest.length;
    current = moveUnit(current, { unitId: unit.id, toTrackId: unit.trackId, index });
    previous = unitId;
  }
  return current;
};

// --------------------------------------------- the scene card (§7)

/**
 * What a Scene row says about itself, resolved from wherever it lives.
 *
 * **The card shows what exists**, which is the same rule the rest of the
 * module follows: read through rather than copy across. A row that is still a
 * plan has a name, a note and a status of its own, because that is all a plan
 * is. A row in the script has a number, a synopsis, a purpose, a point of view
 * and a track as well — and those are **the scene's own fields**, shown here
 * rather than copied here (§7), so there is no second set of them to keep in
 * step and promotion adds to the card rather than moving it.
 *
 * Empty throughout is the honest starting state. An unanswered field is not a
 * gap to be nagged about.
 */
export interface SceneCard {
  /** Whether these are the scene's fields or the row's own. */
  inScript: boolean;
  title: string;
  /** The scene's label in the script — "Sc. 14" — or null for a plan. */
  number: string | null;
  /** The summary, or the row's own note while it is still a plan. */
  synopsis: string;
  /** Why the scene is in the script (spec §8.2). Null for a plan. */
  purpose: string | null;
  /** Whose eyes it is seen through. Null for a plan. */
  pov: string | null;
  /** The thread it is drawn in (addendum 02 §8). Null for a plan. */
  track: { id: string; name: string } | null;
  status: string;
  /** How many beat rows are under it, promoted or not. */
  beats: number;
}

export const sceneCardOf = (file: ProjectFile, outline: Outline, item: OutlineItem): SceneCard | null => {
  if (item.kind !== 'scene') return null;

  const beats = outlineChildren(outline, item.id).filter((child) => child.kind === 'beat').length;
  const promoted = promotedOf(file, item);

  if (promoted?.kind !== 'unit') {
    return {
      inScript: false,
      title: item.title,
      number: null,
      synopsis: item.body,
      purpose: null,
      pov: null,
      track: null,
      status: item.status,
      beats,
    };
  }

  const unit = promoted.unit;
  const track = file.tracks.find((candidate) => candidate.id === unit.trackId);
  return {
    inScript: true,
    title: unit.title,
    number: unit.sequenceLabel,
    synopsis: unit.summary,
    purpose: unit.grid.purpose,
    pov: unit.grid.pov,
    track: track ? { id: track.id as string, name: track.name } : null,
    status: unit.status,
    beats,
  };
};

/**
 * **A new passage in a subsection** (from Ken, 15 November: *you can edit
 * those and add them just like normal*). A row under the subsection's row in
 * the outline, and a beat bound to it straight after the subsection's last
 * passage, so its words go into the book at the end of the subsection,
 * untitled. Null where the subsection has no row in an outline to hang one on.
 */
export const addPassage = (
  file: ProjectFile,
  subsectionBeatId: BeatId,
  title = 'New passage',
): { file: ProjectFile; beatId: BeatId } | null => {
  const beat = file.beats.find((one) => one.id === subsectionBeatId);
  if (!beat) return null;
  for (const outline of outlinesOf(file)) {
    const row = outline.items.find((item) => item.boundBeatId === beat.id);
    if (!row || trackLevelOf(outline, row) !== 'beat') continue;
    const added = addItem(file, outline.id, { parentId: row.id, kind: 'beat', title });
    if (!added.itemId) return null;
    const order = beatsForUnit(added.file, beat.unitId);
    const index = order.findIndex((one) => one.id === beat.id) + 1 + passagesOf(added.file, beat.id).length;
    const made = addBeat(added.file, { unitId: beat.unitId, title, index });
    return { file: writeRow(made.file, outline.id, added.itemId, { boundBeatId: made.beat.id }), beatId: made.beat.id };
  }
  return null;
};

/** Whether a subsection can take a new passage: it has a row in an outline. */
export const canAddPassage = (file: ProjectFile, subsectionBeatId: BeatId | string): boolean =>
  outlinesOf(file).some((outline) =>
    outline.items.some((item) => (item.boundBeatId as string | null) === (subsectionBeatId as string) && trackLevelOf(outline, item) === 'beat'),
  );
