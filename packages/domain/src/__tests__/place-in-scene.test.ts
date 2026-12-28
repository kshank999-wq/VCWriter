import { describe, expect, it } from 'vitest';
import {
  addCharacter,
  addCharacterization,
  addMarker,
  addTheme,
  addTrait,
  beatForPlace,
  buildProjectFromImport,
  isUsed,
  placeInScene,
  placeTraitInScene,
  placedInUnit,
  textToProse,
  unitsInStoryOrder,
  type ProjectFile,
} from '../index.js';

/** From Ken: traits sorted into scenes, so Research shows whether each was used. */

const start = () => {
  let file: ProjectFile = buildProjectFromImport(textToProse('Chapter One\n\nThe kitchen.\n\nChapter Two\n\nThe harbour.'), { format: 'novel', title: 'T', author: 'K' }).file;
  file = addCharacter(file, { name: 'Mara' });
  const mara = file.characters[0]!;
  const trait = addTrait(file, { characterId: mara.id, name: 'Proud' });
  file = trait.file;
  return { file, mara, traitId: trait.trait!.id, units: unitsInStoryOrder(file) };
};

describe('placing character work in a scene', () => {
  it('turns a moment green in the scene it was sorted into', () => {
    let { file, mara, traitId, units } = start();
    const moment = addCharacterization(file, { characterId: mara.id, traitId, text: 'Will not ask for help' });
    file = moment.file;
    const owner = { kind: 'characterization' as const, id: moment.item!.id as string };
    expect(isUsed(owner, file.usageLinks, file)).toBe(false);
    const placed = placeInScene(file, owner, { kind: 'section', unitId: units[1]!.id });
    expect(placed.placed).toBe(true);
    expect(isUsed(owner, placed.file.usageLinks, placed.file)).toBe(true);
    expect(placedInUnit(placed.file, units[1]!.id).map((one) => one.ownerId)).toEqual([owner.id]);
    expect(placedInUnit(placed.file, units[0]!.id)).toEqual([]);
  });

  it('places a whole trait: its waiting moment, or a new one named after it', () => {
    const { file, mara, traitId, units } = start();
    const first = placeTraitInScene(file, traitId, { kind: 'section', unitId: units[0]!.id });
    expect(first.placed).toBe(true);
    const made = first.file.characterizationItems.filter((item) => item.traitId === traitId);
    expect(made.map((item) => item.text)).toEqual(['Proud']);
    // A waiting moment goes before a new one is made.
    const waiting = addCharacterization(first.file, { characterId: mara.id, traitId, text: 'Pays for everyone' });
    const second = placeTraitInScene(waiting.file, traitId, { kind: 'section', unitId: units[1]!.id });
    expect(second.file.characterizationItems.filter((item) => item.traitId === traitId)).toHaveLength(2);
    expect(placedInUnit(second.file, units[1]!.id).map((one) => one.ownerId)).toEqual([waiting.item!.id]);
  });

  it('places a theme too, finds a chapter’s scene, and refuses a place not in the writing', () => {
    let { file, units } = start();
    const theme = addTheme(file, { name: 'Pride' });
    file = theme.file;
    const marker = addMarker(file, { unitId: units[1]!.id, title: 'Part Two' });
    file = marker.file;
    expect(beatForPlace(file, { kind: 'chapter', markerId: marker.marker.id })).toBe(file.beats.find((beat) => beat.unitId === units[1]!.id)!.id);
    const placed = placeInScene(file, { kind: 'theme', id: theme.theme.id as string }, { kind: 'chapter', markerId: marker.marker.id });
    expect(placed.placed).toBe(true);
    expect(placeInScene(file, { kind: 'theme', id: theme.theme.id as string }, { kind: 'plan', itemId: 'nowhere' as never }).placed).toBe(false);
  });
});
