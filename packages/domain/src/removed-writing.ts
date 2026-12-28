import type { RemovedWriting } from './entities/removed-writing.js';
import type { ProjectFile } from './project-file.js';
import { beatSchema, structuralUnitSchema, type Beat, type StructuralUnit } from './entities/structure.js';
import { removeBeat, removeTrack, removeUnit } from './mutations.js';
import { beatsForUnit, unitsInStoryOrder } from './selectors.js';
import { newId } from './ids.js';
import type { BeatId, StructuralUnitId, TrackId } from './ids.js';

/**
 * **Removed writing goes to the Archive** (from Ken, December 2026: *the
 * tracks have text in them, chapters … You can't just simply erase it. And if
 * you do erase it, it goes in the research section under archive. So you can
 * bring it back. But if you accidentally hit the X button, it'll ask you, are
 * you sure*).
 *
 * A scene, a chapter or a passage removed from the track is kept whole — the
 * record and every passage in it, words and all — and Research's Archive
 * lists it with *Put it back*, which returns it to its track and its place in
 * the story. A scene with nothing written in it is simply removed.
 */



const now = () => new Date().toISOString();

const beatHasWriting = (beat: Beat) =>
  beat.manuscript.elements.some((element) => element.text.trim().length > 0) || (beat.title ?? '').trim().length > 0 || (beat.summary ?? '').trim().length > 0;

/** Whether removing this would lose anything written: the reason to ask first. */
export const hasWriting = (file: ProjectFile, what: { unitId?: StructuralUnitId; beatId?: BeatId; trackId?: TrackId }): boolean => {
  if (what.beatId) {
    const beat = file.beats.find((one) => one.id === what.beatId);
    return beat ? beatHasWriting(beat) : false;
  }
  if (what.unitId) return beatsForUnit(file, what.unitId).some(beatHasWriting);
  if (what.trackId) return file.units.filter((unit) => unit.trackId === what.trackId).some((unit) => beatsForUnit(file, unit.id).some(beatHasWriting));
  return false;
};

const keep = (file: ProjectFile, entry: RemovedWriting): ProjectFile => ({ ...file, removedWriting: [entry, ...(file.removedWriting ?? [])] });

/** Remove a scene or chapter, keeping it and its passages in the Archive when anything is written in it. */
export const archiveUnit = (file: ProjectFile, unitId: StructuralUnitId): ProjectFile => {
  const unit = file.units.find((one) => one.id === unitId);
  if (!unit) return file;
  const beats = beatsForUnit(file, unitId);
  const kept = beats.some(beatHasWriting)
    ? keep(file, { id: newId(), kind: 'unit', title: unit.title, removedAt: now(), unit, beats })
    : file;
  return removeUnit(kept, unitId);
};

/** Remove a passage, keeping it in the Archive when anything is written in it. */
export const archiveBeat = (file: ProjectFile, beatId: BeatId): ProjectFile => {
  const beat = file.beats.find((one) => one.id === beatId);
  if (!beat) return file;
  const kept = beatHasWriting(beat) ? keep(file, { id: newId(), kind: 'beat', title: beat.title, removedAt: now(), unit: null, beats: [beat] }) : file;
  return removeBeat(kept, beatId);
};

/** Remove a track and its writing, every scene in it kept in the Archive. */
export const archiveTrack = (file: ProjectFile, trackId: TrackId): ProjectFile => {
  let next = file;
  for (const unit of unitsInStoryOrder(file).filter((one) => one.trackId === trackId)) {
    const beats = beatsForUnit(next, unit.id);
    if (beats.some(beatHasWriting)) next = keep(next, { id: newId(), kind: 'unit', title: unit.title, removedAt: now(), unit, beats });
  }
  return removeTrack(next, trackId);
};

/**
 * **Put it back**: the scene and its passages return to their track (or the
 * first track, if theirs is gone) at their old place in the story; a passage
 * returns to its scene, or, if that scene is gone, to a scene of its own at
 * the end.
 */
export const restoreRemoved = (file: ProjectFile, id: string): ProjectFile => {
  const entry = (file.removedWriting ?? []).find((one) => one.id === id);
  if (!entry) return file;
  const rest = (file.removedWriting ?? []).filter((one) => one.id !== id);
  const firstTrack = file.tracks[0];
  if (!firstTrack) return file;
  const beats = entry.beats.map((one) => beatSchema.parse(one));
  if (entry.kind === 'unit' && entry.unit) {
    const unit = structuralUnitSchema.parse(entry.unit);
    if (file.units.some((one) => one.id === unit.id)) return { ...file, removedWriting: rest };
    const trackId = file.tracks.some((track) => track.id === unit.trackId) ? unit.trackId : firstTrack.id;
    return {
      ...file,
      units: [...file.units, { ...unit, trackId }],
      beats: [...file.beats, ...beats.filter((beat) => !file.beats.some((one) => one.id === beat.id))],
      removedWriting: rest,
    };
  }
  const beat = beats[0];
  if (!beat || file.beats.some((one) => one.id === beat.id)) return { ...file, removedWriting: rest };
  if (file.units.some((one) => one.id === beat.unitId)) return { ...file, beats: [...file.beats, beat], removedWriting: rest };
  // Its scene is gone too: a scene of its own, after the last.
  const last = unitsInStoryOrder(file).at(-1);
  const at = now();
  const home: StructuralUnit = structuralUnitSchema.parse({
    ...(last ?? {}),
    id: newId<StructuralUnitId>(),
    projectId: file.project.id,
    trackId: last?.trackId ?? firstTrack.id,
    title: entry.title || 'Put back',
    orderKey: `${last?.orderKey ?? 'a'}z`,
    createdAt: at,
    updatedAt: at,
  });
  return { ...file, units: [...file.units, home], beats: [...file.beats, { ...beat, unitId: home.id }], removedWriting: rest };
};

/** Forget a removed piece for good. */
export const forgetRemoved = (file: ProjectFile, id: string): ProjectFile => ({
  ...file,
  removedWriting: (file.removedWriting ?? []).filter((one) => one.id !== id),
});

/** What a removed piece says in the Archive: its title, and how much writing it holds. */
export const removedWords = (entry: RemovedWriting): number =>
  entry.beats.reduce<number>((total, one) => {
    const beat = one as Beat;
    return total + (beat.manuscript?.elements ?? []).reduce((sum, element) => sum + element.text.split(/\s+/).filter(Boolean).length, 0);
  }, 0);
