import { workingCast } from './characters.js';
import { tx } from './say.js';
import {
  peopleSpeakingIn,
  relationshipName,
  type CharacterRelationship,
  type RelationshipKind,
} from './character-creator.js';
import { beatsInStoryOrder, unitsInStoryOrder } from './selectors.js';
import type { CharacterId, TrackId } from './ids.js';
import type { ProjectFile } from './project-file.js';

/**
 * The character relationship mind map (addendum 08 §12, stage 8).
 *
 * **Nothing here is stored.** The Story Sculptor's board keeps x and y because
 * the writer arranges it by hand and the arrangement is the work; this map is a
 * *reading of the relationships*, so the layout is computed every time. A new
 * character appears in it without anybody dragging one, deleting a relationship
 * closes the gap by itself, and there is no second copy of the cast to drift out
 * of step with the first.
 *
 * **One line per pair, with a label at each end.** Two people can read each
 * other differently (§11), and addendum 08 §3.1 already promised this is how the
 * map would show it: the edge carries both directions rather than drawing two
 * lines that overlap and say contradictory things.
 *
 * **A scene range narrows what the script says and never what a writer said**
 * (§12, §11's leftover). A stretch of the story is a real question — *who is in
 * act two, and how do they connect there* — and the lines the manuscript draws
 * by itself answer it exactly: count only the scenes inside the range. A
 * relationship has no scene number, so a range cannot decide when one began
 * without inventing the answer; two people both present in the range keep their
 * named line, and two people who are not are simply not on the map.
 */

export interface MapNode {
  characterId: CharacterId;
  name: string;
  /** What the writer calls them — drawn under the name when there is room. */
  tags: string[];
  /** 0…1 in both directions; the component decides how big the picture is. */
  x: number;
  y: number;
  /** How far from the focus: 0 is the focus itself, and 0 for everybody when there is none. */
  ring: number;
}

export interface MapEdge {
  /** The pair, in a stable order so the edge has one identity. */
  a: CharacterId;
  b: CharacterId;
  /** How `a` reads `b`, and how `b` reads `a`. Either may be empty. */
  forward: CharacterRelationship[];
  back: CharacterRelationship[];
  /**
   * What the *script* says about the pair, or null if they never share a scene.
   *
   * An edge with this and no readings is a line the manuscript drew by itself:
   * these two keep turning up together, and nobody has said what that is yet.
   */
  together: ScriptPairing | null;
}

/**
 * Two people who speak in the same scene, and how often.
 *
 * **This is all the script is allowed to say.** It can count that Mara and
 * Deakins are in nine scenes together; it cannot say they are rivals, and it
 * must not guess. Naming it is the writer's, and the map's job is to put the
 * question in front of them rather than answer it — which is the same line the
 * rest of the module holds, where *used* is read off the manuscript and *what
 * it means* never is.
 */
export interface ScriptPairing {
  a: CharacterId;
  b: CharacterId;
  /** Scenes both of them speak in. The number worth saying out loud. */
  scenes: number;
  /** Beats both of them speak in — the finer count, for a tooltip. */
  beats: number;
}

export interface CharacterMap {
  nodes: MapNode[];
  edges: MapEdge[];
}

// --------------------------------------------------------------- a stretch

/**
 * A stretch of the story, by position rather than by name (§12).
 *
 * **Positions in the story order, not scene ids.** *Scenes 12 to 30* means
 * where they are in the script, so moving a scene into the range puts it in the
 * range — which is what a writer asking about act two means. Storing two ids
 * would freeze the answer to wherever those two scenes happened to be on the
 * day the filter was set.
 *
 * Inclusive at both ends, and one-based, because a writer counting scenes
 * counts from one and says *twelve to thirty* meaning both of them.
 */
export interface SceneRange {
  from: number;
  to: number;
}

/** Every scene in the script, numbered as a range means it. */
export const scenesForRange = (
  file: ProjectFile,
): { position: number; unitId: string; title: string }[] =>
  unitsInStoryOrder(file).map((unit, index) => ({
    position: index + 1,
    unitId: unit.id as string,
    title: unit.title,
  }));

/**
 * The scenes a range covers, or null for the whole script.
 *
 * A range given backwards is read forwards rather than refused: a writer who
 * picks *30* and then *12* has said which stretch they mean, and a control that
 * answered *nothing matches that* would be being right at their expense.
 */
export const unitsInRange = (file: ProjectFile, range?: SceneRange | null): Set<string> | null => {
  if (!range) return null;
  const low = Math.min(range.from, range.to);
  const high = Math.max(range.from, range.to);
  const inside = new Set<string>();
  for (const scene of scenesForRange(file)) {
    if (scene.position >= low && scene.position <= high) inside.add(scene.unitId);
  }
  return inside;
};

/** Whether a range is the whole script, and so not worth applying. */
export const isWholeScript = (file: ProjectFile, range?: SceneRange | null): boolean => {
  if (!range) return true;
  const scenes = scenesForRange(file).length;
  return Math.min(range.from, range.to) <= 1 && Math.max(range.from, range.to) >= scenes;
};

/**
 * Who speaks inside a stretch of the story, for §12's range filter.
 *
 * The same rule as the track filter one function up: somebody is *in* a stretch
 * because they speak there. A range that kept people who are not in it would
 * draw a map of the whole cast with fewer lines, which answers nothing.
 */
export const charactersInScenes = (file: ProjectFile, range: SceneRange): CharacterId[] => {
  const inside = unitsInRange(file, range);
  const found: CharacterId[] = [];
  for (const beat of file.beats) {
    if (inside && !inside.has(beat.unitId as string)) continue;
    for (const person of peopleSpeakingIn(file, beat)) {
      if (!found.includes(person)) found.push(person);
    }
  }
  return file.characters.filter((character) => found.includes(character.id)).map((one) => one.id);
};

/** What the range says on the screen, so a filtered map admits it is filtered. */
export const describeRange = (file: ProjectFile, range?: SceneRange | null): string => {
  if (isWholeScript(file, range)) return tx('The whole script');
  const low = Math.min(range!.from, range!.to);
  const high = Math.max(range!.from, range!.to);
  return low === high ? tx('Scene {number} alone', { number: low }) : tx('Scenes {from} to {to}', { from: low, to: high });
};

/** The label an edge wears in one direction, or an empty string for none. */
export const edgeLabel = (rows: readonly CharacterRelationship[]): string =>
  rows.map(relationshipName).join(', ');

const pairKey = (one: string, two: string): string => (one < two ? `${one}:${two}` : `${two}:${one}`);

/**
 * Who shares scenes with whom, read straight off the manuscript.
 *
 * **Stored nowhere, like everything else the manuscript answers.** Cut the
 * scene and the line thins by itself; write another one and it thickens. There
 * is no *rebuild the map* anywhere, because there is nothing to rebuild.
 *
 * Sharing is worked out from **who speaks**, the one rule the module already
 * uses for who is in a beat (`peopleSpeakingIn`). So somebody standing silently
 * in the room does not count — which is a real limit and the honest one:
 * finding them means matching names in prose, and a name in an action line is
 * as often somebody being *talked about* as somebody being there.
 */
export const togetherInScript = (file: ProjectFile, range?: SceneRange | null): ScriptPairing[] => {
  const byPair = new Map<string, { a: CharacterId; b: CharacterId; units: Set<string>; beats: number }>();
  const inside = unitsInRange(file, range);

  const note = (one: CharacterId, two: CharacterId, unitId: string) => {
    const key = pairKey(one as string, two as string);
    const entry =
      byPair.get(key) ??
      ((one as string) < (two as string)
        ? { a: one, b: two, units: new Set<string>(), beats: 0 }
        : { a: two, b: one, units: new Set<string>(), beats: 0 });
    entry.units.add(unitId);
    entry.beats += 1;
    byPair.set(key, entry);
  };

  for (const beat of beatsInStoryOrder(file)) {
    const unitId = beat.unitId as string;
    if (inside && !inside.has(unitId)) continue;
    const here = peopleSpeakingIn(file, beat);
    if (here.length < 2) continue;
    for (let i = 0; i < here.length; i += 1) {
      for (let j = i + 1; j < here.length; j += 1) note(here[i]!, here[j]!, unitId);
    }
  }

  return [...byPair.values()]
    .map((entry) => ({ a: entry.a, b: entry.b, scenes: entry.units.size, beats: entry.beats }))
    .sort((one, two) => two.scenes - one.scenes || two.beats - one.beats);
};

/**
 * Who appears in a plot track, for §12's filter.
 *
 * Read off the cues of the beats in that track's scenes, the same way the rest
 * of the module works out who is in a beat — so a character counts as being in
 * a track because they speak there, not because somebody filed them under it.
 */
export const charactersInTrack = (file: ProjectFile, trackId: TrackId): CharacterId[] => {
  const units = new Set(
    file.units.filter((unit) => (unit.trackId as string) === (trackId as string)).map((unit) => unit.id as string),
  );
  const found: CharacterId[] = [];
  for (const beat of file.beats) {
    if (!units.has(beat.unitId as string)) continue;
    for (const person of peopleSpeakingIn(file, beat)) {
      if (!found.includes(person)) found.push(person);
    }
  }
  // In cast order rather than the order the scenes happen to speak them, which
  // is what the filter's callers already assume.
  return file.characters.filter((character) => found.includes(character.id)).map((one) => one.id);
};

/**
 * The map: who is on it, where, and what joins them.
 *
 * **Focus is a reading of the graph rather than a filter on the cast** (§12:
 * *focus on one character and expand outward*). With a focus, the map is that
 * person at the centre, whoever they are connected to around them, and — at
 * depth 2 — whoever *those* people are connected to, further out. Without one,
 * everybody stands on a single circle.
 */
export const characterMap = (input: {
  file: ProjectFile;
  /** Limit the cast, for §12's track and group filters. Undefined means everybody. */
  among?: readonly CharacterId[];
  /** Only these kinds of relationship. Undefined means all of them. */
  kinds?: readonly RelationshipKind[];
  /**
   * A stretch of the story (§12). Undefined, and the default, is all of it.
   *
   * It narrows two things and deliberately not a third: who is on the map (a
   * person who does not speak in the stretch is not in it), and what the script
   * itself says about a pair (only the scenes inside). It does **not** touch a
   * relationship the writer wrote down, because a relationship has no scene
   * number and deciding when one began would be inventing the answer.
   */
  range?: SceneRange | null;
  focusId?: CharacterId | null;
  /** How far out from the focus to go. Ignored when there is no focus. */
  depth?: number;
  /**
   * Whether the script draws lines of its own, for pairs nobody has written a
   * relationship for. True by default: a map that starts empty on a finished
   * screenplay is a map that has not read the screenplay.
   *
   * Ignored when `kinds` is set — asking for *rivals* is asking for relationships
   * that have been named, and a line with no name is not one of them.
   */
  fromScript?: boolean;
  /**
   * Whether to draw somebody nothing joins to.
   *
   * True by default: a character no line reaches is a fact about the story
   * worth seeing, not an omission. A project with a large cast can turn it off.
   */
  includeUnconnected?: boolean;
}): CharacterMap => {
  const { file } = input;
  const range = isWholeScript(file, input.range) ? null : (input.range ?? null);

  // Two filters on the cast, and a person has to pass both: *in this track* and
  // *in this stretch* are different questions, and a writer asking both wants
  // the people who answer both.
  const limits = [
    input.among ? new Set(input.among.map((id) => id as string)) : null,
    range ? new Set(charactersInScenes(file, range).map((id) => id as string)) : null,
  ].filter((one): one is Set<string> => one !== null);
  const allowed = limits.length === 0 ? null : limits;

  const cast = workingCast(file)
    .filter((person) => !allowed || allowed.every((set) => set.has(person.id as string)))
    .sort((a, b) => a.name.localeCompare(b.name));
  const present = new Set(cast.map((person) => person.id as string));

  const kinds = input.kinds ? new Set<RelationshipKind>(input.kinds) : null;
  const rows = file.characterRelationships.filter(
    (one) =>
      present.has(one.fromCharacterId as string) &&
      present.has(one.toCharacterId as string) &&
      (!kinds || kinds.has(one.kind)),
  );

  // One edge per pair, carrying both readings.
  const pairs = new Map<string, MapEdge>();
  for (const row of rows) {
    const from = row.fromCharacterId as string;
    const to = row.toCharacterId as string;
    const key = pairKey(from, to);
    const edge = pairs.get(key) ?? {
      a: (from < to ? row.fromCharacterId : row.toCharacterId) as CharacterId,
      b: (from < to ? row.toCharacterId : row.fromCharacterId) as CharacterId,
      forward: [],
      back: [],
      together: null,
    };
    if ((edge.a as string) === from) edge.forward.push(row);
    else edge.back.push(row);
    pairs.set(key, edge);
  }

  // What the manuscript says about the same pairs — and about pairs nobody has
  // written anything for, which is the point: the script draws the line and the
  // writer decides what it is.
  if (kinds === null && input.fromScript !== false) {
    for (const pairing of togetherInScript(file, range)) {
      if (!present.has(pairing.a as string) || !present.has(pairing.b as string)) continue;
      const key = pairKey(pairing.a as string, pairing.b as string);
      const edge = pairs.get(key) ?? {
        a: pairing.a,
        b: pairing.b,
        forward: [],
        back: [],
        together: null,
      };
      edge.together = pairing;
      pairs.set(key, edge);
    }
  }

  const neighbours = new Map<string, Set<string>>();
  for (const edge of pairs.values()) {
    const a = edge.a as string;
    const b = edge.b as string;
    if (!neighbours.has(a)) neighbours.set(a, new Set());
    if (!neighbours.has(b)) neighbours.set(b, new Set());
    neighbours.get(a)!.add(b);
    neighbours.get(b)!.add(a);
  }

  const focus = input.focusId && present.has(input.focusId as string) ? (input.focusId as string) : null;
  const depth = Math.max(1, input.depth ?? 1);

  /** Distance from the focus, or 0 for everybody when there is none. */
  const ringOf = new Map<string, number>();
  if (focus) {
    ringOf.set(focus, 0);
    let edgeOfSearch = [focus];
    for (let step = 1; step <= depth; step += 1) {
      const next: string[] = [];
      for (const id of edgeOfSearch) {
        for (const other of neighbours.get(id) ?? []) {
          if (ringOf.has(other)) continue;
          ringOf.set(other, step);
          next.push(other);
        }
      }
      edgeOfSearch = next;
    }
  } else {
    for (const person of cast) ringOf.set(person.id as string, 0);
  }

  const shown = cast.filter((person) => {
    const id = person.id as string;
    if (focus) return ringOf.has(id);
    if (input.includeUnconnected === false) return (neighbours.get(id)?.size ?? 0) > 0;
    return true;
  });

  const shownIds = new Set(shown.map((person) => person.id as string));

  // Laid out ring by ring, each ring's people spread evenly around it and in
  // name order, so the same project draws the same picture every time.
  const byRing = new Map<number, string[]>();
  for (const person of shown) {
    const ring = ringOf.get(person.id as string) ?? 0;
    if (!byRing.has(ring)) byRing.set(ring, []);
    byRing.get(ring)!.push(person.id as string);
  }

  const RADIUS = [0, 0.3, 0.47];
  const place = new Map<string, { x: number; y: number }>();
  for (const [ring, ids] of byRing) {
    if (focus && ring === 0) {
      place.set(ids[0]!, { x: 0.5, y: 0.5 });
      continue;
    }
    const radius = focus ? (RADIUS[Math.min(ring, RADIUS.length - 1)] ?? 0.47) : 0.38;
    ids.forEach((id, index) => {
      // Started at the top and gone round, which puts the first name where a
      // reader looks first.
      const angle = (index / ids.length) * Math.PI * 2 - Math.PI / 2;
      place.set(id, { x: 0.5 + radius * Math.cos(angle), y: 0.5 + radius * Math.sin(angle) });
    });
  }

  return {
    nodes: shown.map((person) => ({
      characterId: person.id,
      name: person.name,
      tags: person.tags,
      x: place.get(person.id as string)?.x ?? 0.5,
      y: place.get(person.id as string)?.y ?? 0.5,
      ring: ringOf.get(person.id as string) ?? 0,
    })),
    edges: [...pairs.values()].filter(
      (edge) => shownIds.has(edge.a as string) && shownIds.has(edge.b as string),
    ),
  };
};
