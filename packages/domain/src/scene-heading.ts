import { newId } from './ids.js';
import { beatsForUnit } from './selectors.js';
import { updateBeat } from './mutations.js';
import type { ManuscriptElement } from './entities/manuscript.js';
import type { ProjectFile } from './project-file.js';
import type { ManuscriptElementId, StructuralUnitId } from './ids.js';

/**
 * The scene's slugline as three fields (addendum 02 §4).
 *
 * The scene dialog shows INT/EXT, the place and the time the way a script
 * does, but it does not keep them anywhere of its own: the fields are read
 * from, and written back to, the scene's first scene-heading element. The
 * script stays the single source of truth, and a heading typed in the
 * script shows up in the dialog with nothing to reconcile.
 */

export const SETTINGS = ['INT.', 'EXT.', 'INT./EXT.', 'EXT./INT.'] as const;
export const TIMES = ['DAY', 'NIGHT', 'MORNING', 'EVENING', 'CONTINUOUS', 'LATER', 'SAME'] as const;

export interface SceneHeading {
  setting: string;
  place: string;
  time: string;
}

/** "INT. OFFICE - DAY" → { setting: 'INT.', place: 'OFFICE', time: 'DAY' }; tolerant of what writers type. */
export const parseSceneHeading = (text: string): SceneHeading => {
  const line = text.trim().toUpperCase();
  const settingMatch = /^(INT\.?\/EXT\.?|EXT\.?\/INT\.?|INT\.?|EXT\.?|I\/E\.?)\s*/.exec(line);
  const rawSetting = settingMatch?.[1] ?? '';
  const setting = rawSetting.length === 0 ? '' : normaliseSetting(rawSetting);
  const rest = line.slice(settingMatch?.[0].length ?? 0).trim();
  const dash = rest.lastIndexOf(' - ');
  const dashAlt = dash === -1 ? rest.lastIndexOf(' – ') : dash;
  if (dashAlt === -1) return { setting, place: rest, time: '' };
  return { setting, place: rest.slice(0, dashAlt).trim(), time: rest.slice(dashAlt + 3).trim() };
};

const normaliseSetting = (raw: string): string => {
  const bare = raw.replace(/\./g, '');
  if (bare === 'I/E' || bare === 'INT/EXT') return 'INT./EXT.';
  if (bare === 'EXT/INT') return 'EXT./INT.';
  return `${bare}.`;
};

export const formatSceneHeading = ({ setting, place, time }: SceneHeading): string => {
  const head = [setting.trim(), place.trim().toUpperCase()].filter((part) => part.length > 0).join(' ');
  return time.trim().length > 0 ? `${head} - ${time.trim().toUpperCase()}` : head;
};

/** The heading a scene carries, from its first scene-heading element, if any. */
export const sceneHeadingOf = (file: ProjectFile, unitId: StructuralUnitId): SceneHeading | null => {
  for (const beat of beatsForUnit(file, unitId)) {
    const heading = beat.manuscript.elements.find((element) => element.type === 'scene_heading');
    if (heading) return parseSceneHeading(heading.text);
  }
  return null;
};

/**
 * Write a heading into the scene: replace the first scene-heading element,
 * or put one at the top of the first beat when there is none. A scene with
 * no beats cannot hold a heading and is left alone.
 */
export const setSceneHeading = (file: ProjectFile, unitId: StructuralUnitId, heading: SceneHeading): ProjectFile => {
  const text = formatSceneHeading(heading);
  const beats = beatsForUnit(file, unitId);
  for (const beat of beats) {
    const index = beat.manuscript.elements.findIndex((element) => element.type === 'scene_heading');
    if (index === -1) continue;
    const elements = beat.manuscript.elements.map((element, position) =>
      position === index ? { ...element, text } : element,
    );
    return updateBeat(file, beat.id, { manuscript: { elements } });
  }
  const first = beats[0];
  if (!first) return file;
  const element: ManuscriptElement = {
    id: newId<ManuscriptElementId>(),
    type: 'scene_heading',
    text,
    characterId: null,
    attributes: {},
  };
  return updateBeat(file, first.id, { manuscript: { elements: [element, ...first.manuscript.elements] } });
};

/**
 * **Typing a heading in its three parts, as Final Draft's SmartType does**
 * (from Ken: *if I type I, it could be interior … then allows me to type the
 * setting after I tab, then allows me to tab again to put the time of day. And
 * as I start typing, it'll give me options*).
 *
 * The heading stays one line of text; these read where the caret is in it and
 * what to offer there. `I` offers INT. and INT./EXT.; Tab takes the setting
 * and moves to the place, where every place the script and its locations know
 * is offered; Tab again writes the " - " and moves to the time.
 */
export type HeadingPart = 'setting' | 'place' | 'time';

export interface HeadingSlot {
  part: HeadingPart;
  /** The part's text in the line, from `from` to `to`. */
  from: number;
  to: number;
  /** What has been typed of it, up to the caret, in capitals. */
  typed: string;
}

const COMPLETE_SETTING = /^(INT\.\/EXT\.|EXT\.\/INT\.|INT\.|EXT\.|I\/E\.)(\s+|$)/i;

/** Where the place starts, when the line opens with a whole setting and a space. */
const placeStart = (text: string): number | null => {
  const match = COMPLETE_SETTING.exec(text);
  return match && match[2]!.length > 0 ? match[0].length : null;
};

/** Which part of the heading the caret is in, and that part's span. */
export const headingSlotAt = (text: string, caret: number): HeadingSlot => {
  const at = Math.max(0, Math.min(caret, text.length));
  const start = placeStart(text);
  if (start === null || at < start) {
    const space = text.indexOf(' ');
    const to = space === -1 ? text.length : space;
    if (start === null && space !== -1 && at > space) {
      // No setting at the front ("MONTAGE", "LATER"): the whole line is the place.
      return slot('place', 0, text, at);
    }
    return { part: 'setting', from: 0, to, typed: text.slice(0, Math.min(at, to)).toUpperCase() };
  }
  const dash = text.lastIndexOf(' - ');
  if (dash !== -1 && dash >= start && at >= dash + 3) {
    return { part: 'time', from: dash + 3, to: text.length, typed: text.slice(dash + 3, at).trimStart().toUpperCase() };
  }
  return slot('place', start, text, at, dash !== -1 && dash >= start ? dash : text.length);
};

const slot = (part: HeadingPart, from: number, text: string, at: number, to = text.length): HeadingSlot => ({
  part,
  from,
  to,
  typed: text.slice(from, Math.min(at, to)).toUpperCase(),
});

const bare = (value: string) => value.replace(/\./g, '').toUpperCase();

/**
 * The places the script already uses and the ones it has as locations, in
 * capitals. `except` is the heading being typed, which is not a place the
 * script knows yet — half-typed, it would offer itself back.
 */
export const knownPlaces = (file: ProjectFile, except: string | null = null): string[] => {
  const places = new Set<string>();
  for (const beat of file.beats) {
    for (const element of beat.manuscript.elements) {
      if (element.type !== 'scene_heading' || (element.id as string) === except) continue;
      const place = parseSceneHeading(element.text).place;
      if (place.length > 0) places.add(place);
    }
  }
  for (const location of file.locations ?? []) {
    const name = location.name.trim().toUpperCase();
    if (name.length > 0) places.add(name);
  }
  return [...places].sort();
};

/** The times of day: the usual ones first, then any others the script uses. */
export const knownTimes = (file: ProjectFile, except: string | null = null): string[] => {
  const times = new Set<string>(TIMES);
  for (const beat of file.beats) {
    for (const element of beat.manuscript.elements) {
      if (element.type !== 'scene_heading' || (element.id as string) === except) continue;
      const time = parseSceneHeading(element.text).time;
      if (time.length > 0) times.add(time);
    }
  }
  return [...times];
};

/**
 * What to offer for the part the caret is in. Settings match ignoring the
 * stops, so `INT` offers INT. and INT./EXT.; places and times match from their
 * start. Something typed in full and alone is not offered back.
 */
export const headingSuggestions = (
  slot: HeadingSlot,
  known: { places: readonly string[]; times: readonly string[] },
  limit = 8,
): string[] => {
  const pool = slot.part === 'setting' ? SETTINGS : slot.part === 'place' ? known.places : known.times;
  const typed = slot.part === 'setting' ? bare(slot.typed) : slot.typed.trim();
  if (slot.part === 'setting' && typed.length === 0) return [];
  const found = pool.filter((one) => (slot.part === 'setting' ? bare(one) : one).startsWith(typed));
  if (found.length === 1 && (slot.part === 'setting' ? bare(found[0]!) === typed : found[0] === typed)) return [];
  return found.slice(0, limit);
};

export interface HeadingEdit {
  text: string;
  caret: number;
}

/**
 * Put a choice into the part, replacing what was typed there. A setting is
 * followed by its space, so the place can be typed straight after.
 */
export const acceptHeadingSuggestion = (text: string, slot: HeadingSlot, choice: string): HeadingEdit => {
  if (slot.part === 'setting') {
    const rest = text.slice(slot.to).trimStart();
    const head = `${choice} `;
    return { text: head + rest, caret: head.length };
  }
  const value = slot.part === 'time' ? choice : choice.toUpperCase();
  const before = text.slice(0, slot.from);
  const after = text.slice(slot.to);
  return { text: before + value + after, caret: before.length + value.length };
};

/**
 * Tab: on to the next part. From the setting to the place (a typed setting is
 * tidied, "int" → "INT."), from the place to the time (writing the " - " when
 * it is not there). From the time there is nowhere further, and null says so.
 */
export const advanceHeading = (text: string, slot: HeadingSlot): HeadingEdit | null => {
  if (slot.part === 'setting') {
    const typed = text.slice(0, slot.to).trim();
    const setting = typed.length > 0 && /^(INT|EXT|I\/E|INT\/EXT|EXT\/INT)$/i.test(typed.replace(/\./g, '')) ? normaliseSetting(typed.toUpperCase()) : typed.toUpperCase();
    if (setting.length === 0) return null;
    const rest = text.slice(slot.to).trimStart();
    const head = `${setting} `;
    return { text: head + rest, caret: head.length };
  }
  if (slot.part === 'place') {
    const dash = text.lastIndexOf(' - ');
    if (dash !== -1 && dash >= slot.from) return { text, caret: dash + 3 };
    // The place as it prints, in capitals, before the dash.
    const head = (text.slice(0, slot.from) + text.slice(slot.from).toUpperCase()).trimEnd();
    if (head.length === 0) return null;
    return { text: `${head} - `, caret: head.length + 3 };
  }
  return null;
};

/** Shift+Tab: back to the end of the part before. */
export const retreatHeading = (text: string, slot: HeadingSlot): HeadingEdit | null => {
  if (slot.part === 'time') {
    const dash = slot.from - 3;
    return { text, caret: Math.max(0, dash) };
  }
  if (slot.part === 'place' && slot.from > 0) {
    return { text, caret: text.slice(0, slot.from).trimEnd().length };
  }
  return null;
};
