import type { ProjectFile } from './project-file.js';
import type { NotePlace } from './chapter-notes.js';
import type { BeatId, CharacterTraitId, StructuralUnitId } from './ids.js';
import { beatsForUnit, unitsInStoryOrder } from './selectors.js';
import { addCharacterization, isUsed, pinUsage, type UsageLink } from './character-creator.js';

/**
 * **Sorting character work into scenes** (from Ken, December 2026: *as you
 * create characterization traits, you can sort those into the scene, and so
 * you can tell whether the scene they were used or not … that's the purpose
 * of the research section*).
 *
 * Research's outline column takes a note dropped on a chapter, a section or a
 * plan row; it takes a trait's moment, an arc point or a theme the same way,
 * and that places it in the scene — the same usage link the Character Creator
 * makes when it is pinned there, so it turns green by the one rule the whole
 * module uses, and red again when the scene goes.
 */

export type PlaceableKind = Extract<UsageLink['ownerKind'], 'characterization' | 'arc_point' | 'theme' | 'motif'>;

/** The scene in the writing a place stands for: its first beat. Null for a plan row not yet in the writing. */
export const beatForPlace = (file: ProjectFile, place: NotePlace): BeatId | null => {
  const firstBeat = (unitId: StructuralUnitId | null | undefined) => (unitId ? (beatsForUnit(file, unitId)[0]?.id ?? null) : null);
  if (place.kind === 'section') return firstBeat(place.unitId);
  if (place.kind === 'chapter') {
    const marker = (file.markers ?? []).find((one) => one.id === place.markerId);
    return firstBeat(marker?.unitId ?? null);
  }
  const item = (file.outlines ?? []).flatMap((outline) => outline.items).find((one) => one.id === place.itemId);
  if (!item) return null;
  if (item.boundBeatId && file.beats.some((beat) => beat.id === item.boundBeatId)) return item.boundBeatId;
  if (item.boundUnitId) return firstBeat(item.boundUnitId);
  if (item.boundMarkerId) {
    const marker = (file.markers ?? []).find((one) => one.id === item.boundMarkerId);
    return firstBeat(marker?.unitId ?? null);
  }
  return null;
};

/** Place a moment, an arc point or a theme in the scene a place stands for. */
export const placeInScene = (
  file: ProjectFile,
  owner: { kind: PlaceableKind; id: string },
  place: NotePlace,
): { file: ProjectFile; placed: boolean } => {
  const beatId = beatForPlace(file, place);
  if (!beatId) return { file, placed: false };
  const pinned = pinUsage(file, { ownerKind: owner.kind, ownerId: owner.id, beatId });
  return { file: pinned.file, placed: pinned.link !== null };
};

/**
 * Place a whole trait: its first moment not yet in the writing goes to the
 * scene, or, when every moment is placed or it has none, a new moment named
 * after the trait, to be written up later.
 */
export const placeTraitInScene = (file: ProjectFile, traitId: CharacterTraitId, place: NotePlace): { file: ProjectFile; placed: boolean } => {
  const trait = file.characterTraits.find((one) => one.id === traitId);
  if (!trait || !beatForPlace(file, place)) return { file, placed: false };
  const waiting = file.characterizationItems.find(
    (item) => item.traitId === traitId && !item.retired && !isUsed({ kind: 'characterization', id: item.id as string }, file.usageLinks, file),
  );
  if (waiting) return placeInScene(file, { kind: 'characterization', id: waiting.id as string }, place);
  const made = addCharacterization(file, { characterId: trait.characterId, traitId, text: trait.name });
  if (!made.item) return { file, placed: false };
  return placeInScene(made.file, { kind: 'characterization', id: made.item.id as string }, place);
};

/** What has been placed in a scene: the usage links into its beats, character work and themes alike. */
export const placedInUnit = (file: ProjectFile, unitId: StructuralUnitId): UsageLink[] => {
  const beats = new Set(beatsForUnit(file, unitId).map((beat) => beat.id as string));
  return file.usageLinks.filter((link) => beats.has(link.beatId as string));
};

/** The scene a place stands for, for showing what is placed there. */
export const unitForPlace = (file: ProjectFile, place: NotePlace): StructuralUnitId | null => {
  const beatId = beatForPlace(file, place);
  return beatId ? (file.beats.find((beat) => beat.id === beatId)?.unitId ?? null) : null;
};

/** Each scene in story order, with how much character work and theme has been placed in it. */
export const placedByScene = (file: ProjectFile): { unitId: StructuralUnitId; count: number }[] =>
  unitsInStoryOrder(file).map((unit) => ({ unitId: unit.id, count: placedInUnit(file, unit.id).length }));

/**
 * What has been placed where a place points: a passage's own beat when the
 * row is one passage, else the whole scene. So a chapter counts all of it and
 * each passage under it counts its own.
 */
export const placedAt = (file: ProjectFile, place: NotePlace): UsageLink[] => {
  if (place.kind === 'plan') {
    const item = (file.outlines ?? []).flatMap((outline) => outline.items).find((one) => one.id === place.itemId);
    if (item?.boundBeatId) return file.usageLinks.filter((link) => link.beatId === item.boundBeatId);
  }
  const unit = unitForPlace(file, place);
  return unit ? placedInUnit(file, unit) : [];
};
