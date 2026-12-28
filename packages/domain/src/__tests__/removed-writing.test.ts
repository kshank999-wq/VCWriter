import { describe, expect, it } from 'vitest';
import {
  addTrack,
  archiveBeat,
  archiveTrack,
  archiveUnit,
  beatsForUnit,
  buildProjectFromImport,
  hasWriting,
  isWritersAct,
  restoreRemoved,
  textToProse,
  unitsInStoryOrder,
  type ProjectFile,
} from '../index.js';

/** From Ken: removed writing goes to the Archive and can be put back. */

const start = (): ProjectFile =>
  buildProjectFromImport(textToProse('Chapter One\n\nThe kitchen was cold.\n\nChapter Two\n\nThe harbour at dawn.\n\nChapter Three\n\nThe coast road.'), { format: 'novel', title: 'T', author: 'K' }).file;
const titles = (file: ProjectFile) => unitsInStoryOrder(file).map((unit) => unit.title);
const words = (file: ProjectFile) => unitsInStoryOrder(file).flatMap((unit) => beatsForUnit(file, unit.id).flatMap((beat) => beat.manuscript.elements.map((one) => one.text)));

describe('removed writing', () => {
  it('keeps a removed chapter whole, and puts it back where it was', () => {
    const file = start();
    const second = unitsInStoryOrder(file)[1]!;
    expect(hasWriting(file, { unitId: second.id })).toBe(true);
    const removed = archiveUnit(file, second.id);
    expect(titles(removed)).toEqual([titles(file)[0], titles(file)[2]]);
    expect(removed.removedWriting).toHaveLength(1);
    expect(isWritersAct(file, removed)).toBe(true);
    const back = restoreRemoved(removed, removed.removedWriting[0]!.id);
    expect(titles(back)).toEqual(titles(file));
    expect(words(back)).toEqual(words(file));
    expect(back.removedWriting).toEqual([]);
  });

  it('keeps a removed passage, and a track’s chapters when the track goes with its writing', () => {
    let file = start();
    const beat = beatsForUnit(file, unitsInStoryOrder(file)[0]!.id)[0]!;
    const removed = archiveBeat(file, beat.id);
    expect(removed.removedWriting[0]!.kind).toBe('beat');
    expect(words(restoreRemoved(removed, removed.removedWriting[0]!.id))).toEqual(words(file));
    // A second track, with a chapter moved onto it, removed with its writing.
    const track = addTrack(file, { name: 'B plot' });
    file = track.file;
    const third = unitsInStoryOrder(file)[2]!;
    file = { ...file, units: file.units.map((unit) => (unit.id === third.id ? { ...unit, trackId: track.track.id } : unit)) };
    const gone = archiveTrack(file, track.track.id);
    expect(titles(gone)).toHaveLength(2);
    expect(gone.removedWriting.map((one) => one.title)).toEqual([third.title]);
    // Its track is gone, so it comes back on the first.
    const back = restoreRemoved(gone, gone.removedWriting[0]!.id);
    expect(titles(back)).toHaveLength(3);
    expect(back.units.find((unit) => unit.id === third.id)!.trackId).toBe(back.tracks[0]!.id);
  });
});
