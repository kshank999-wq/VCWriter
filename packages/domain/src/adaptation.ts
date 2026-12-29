import { createProjectFile, parseProjectFile, type ProjectFile } from './project-file.js';
import { addBeat, addUnit, updateBeat, updateUnit } from './mutations.js';
import { beatsForUnit, unitsInStoryOrder } from './selectors.js';
import { manuscriptSequence, scenesAtHeadings } from './dividing.js';
import { characterSchema, type Character } from './entities/character.js';
import { newId } from './ids.js';
import { addCharacter as addCharacterRecord, addResearchItem } from './mutations.js';
import { fileNoteUnder } from './chapter-notes.js';
import { addInnerLifeNote } from './inner-life.js';
import { formatSceneHeading, type SceneHeading } from './scene-heading.js';
import { baselineAfterCopy } from './adaptation-material.js';

/** The novel's scenes that have a screenplay scene, in the novel's order. */
export const linkedNovelOrder = (file: ProjectFile, sceneLinks: readonly { novelUnitId: string }[]): string[] => {
  const linked = new Set(sceneLinks.map((one) => one.novelUnitId));
  return unitsInStoryOrder(file).map((unit) => unit.id as string).filter((id) => linked.has(id));
};
import type { ManuscriptElement } from './entities/manuscript.js';
import type {
  Adaptation,
  AdaptationCharacterLink,
  AdaptationLabel,
  AdaptationLink,
  TextAnchor,
} from './entities/adaptation.js';
import type { BeatId, CharacterId, ManuscriptElementId, StructuralUnitId } from './ids.js';

/**
 * **Novel to screenplay, Phase 1** (the adaptation spec, from Ken, 24 December
 * 2026). The rules under the Adaptation page: making an adaptation, sending a
 * passage across by its label, skipping one, what each novel paragraph's
 * status is, the screenplay's characters made from the novel's, their
 * introductions, the Breakdown, and the export to a linked file.
 *
 * **Sending always copies.** Every function here returns a novel whose
 * manuscript is the one it was given; only the adaptation record changes.
 * **The app never writes**: the only changes made to the words on the way are
 * the screenplay's own conventions — capitals for a heading or a name, the
 * quotation marks taken off dialogue, a parenthetical's brackets.
 */

const now = () => new Date().toISOString();

// ------------------------------------------------------------- the draft

const parsed = new WeakMap<object, ProjectFile>();

/** The adaptation's screenplay, as a project file (parsed once from what was loaded). */
export const draftOf = (adaptation: Adaptation): ProjectFile => {
  const raw = adaptation.draft as ProjectFile;
  if (raw && typeof raw === 'object' && parsed.has(raw)) return parsed.get(raw)!;
  const file = parseProjectFile(raw);
  parsed.set(raw as object, file);
  parsed.set(file, file);
  return file;
};

export const adaptationOf = (file: ProjectFile, adaptationId: string): Adaptation | null =>
  (file.adaptations ?? []).find((one) => one.id === adaptationId) ?? null;

const withAdaptation = (file: ProjectFile, adaptationId: string, change: (one: Adaptation) => Adaptation): ProjectFile => ({
  ...file,
  adaptations: (file.adaptations ?? []).map((one) => (one.id === adaptationId ? { ...change(one), updatedAt: now() } : one)),
});

/** Change the screenplay draft, keeping it a parsed project file. */
export const withDraft = (file: ProjectFile, adaptationId: string, change: (draft: ProjectFile) => ProjectFile): ProjectFile =>
  withAdaptation(file, adaptationId, (one) => {
    const next = change(draftOf(one));
    parsed.set(next, next);
    return { ...one, draft: next };
  });

/** Replace the draft whole: an edit made in the screenplay pane, or the file read back from disk. */
export const setDraft = (file: ProjectFile, adaptationId: string, draft: ProjectFile): ProjectFile =>
  withDraft(file, adaptationId, () => draft);

/**
 * A new adaptation of this novel: an empty native screenplay, titled after it.
 * Created the first time the page is used (*existing projects open unchanged*).
 */
export const createAdaptation = (file: ProjectFile, input: { name?: string } = {}): { file: ProjectFile; adaptation: Adaptation } => {
  const draft = createProjectFile({ title: file.project.title, format: 'screenplay', author: file.project.author });
  parsed.set(draft, draft);
  const at = now();
  const adaptation: Adaptation = {
    id: newId(),
    name: input.name ?? 'Screenplay',
    draft,
    screenplayPath: null,
    dialogueStyle: 'double',
    aiOn: false,
    lastPassAt: null,
    links: [],
    skips: [],
    characterLinks: [],
    sceneLinks: [],
    screenplayVersionUnits: [],
    novelSceneOrder: [],
    materialBaseline: {},
    speakerCorrections: {},
    rejectedLines: [],
    passPrints: {},
    suggestParentheticals: false,
    narratorId: null,
    aiSuggestions: [],
    createdAt: at,
    updatedAt: at,
  };
  return { file: { ...file, adaptations: [...(file.adaptations ?? []), adaptation] }, adaptation };
};

// ------------------------------------------------------------- anchors

interface Located {
  element: ManuscriptElement;
  beatId: string;
  unitId: string;
}

const locate = (file: ProjectFile, elementId: string): Located | null => {
  for (const beat of file.beats) {
    const element = beat.manuscript.elements.find((one) => (one.id as string) === elementId);
    if (element) return { element, beatId: beat.id as string, unitId: beat.unitId as string };
  }
  return null;
};

/**
 * Where an anchor's words are now. The paragraph is found by its id, so
 * typing anywhere else never moves it; inside the paragraph the words are
 * looked for nearest where they were. Null when they are gone (*Source
 * removed*, Phase 4).
 */
export const resolveAnchor = (file: ProjectFile, anchor: TextAnchor): { elementId: string; start: number; end: number } | null => {
  const found = locate(file, anchor.elementId);
  if (!found) return null;
  const text = found.element.text;
  if (text.slice(anchor.start, anchor.end) === anchor.quote) return { elementId: anchor.elementId, start: anchor.start, end: anchor.end };
  let best = -1;
  for (let at = text.indexOf(anchor.quote); at >= 0; at = text.indexOf(anchor.quote, at + 1)) {
    if (best < 0 || Math.abs(at - anchor.start) < Math.abs(best - anchor.start)) best = at;
  }
  return best < 0 ? null : { elementId: anchor.elementId, start: best, end: best + anchor.quote.length };
};

const anchorFor = (file: ProjectFile, elementId: string, start: number, end: number): TextAnchor | null => {
  const found = locate(file, elementId);
  if (!found) return null;
  const from = Math.max(0, Math.min(start, end));
  const to = Math.min(found.element.text.length, Math.max(start, end));
  if (to <= from) return null;
  return { elementId, start: from, end: to, quote: found.element.text.slice(from, to) };
};

// ------------------------------------------------------------- status

export type PassageStatus = 'unhandled' | 'sent' | 'skipped';

/** Links whose screenplay element still exists: a deleted one returns its passage to unhandled. */
export const liveLinks = (adaptation: Adaptation): AdaptationLink[] => {
  const draft = draftOf(adaptation);
  const present = new Set(draft.beats.flatMap((beat) => beat.manuscript.elements.map((element) => element.id as string)));
  // A Thought's link points at its inner-life note.
  for (const note of draft.innerLifeNotes ?? []) present.add(note.id);
  return adaptation.links.filter((link) => present.has(link.screenplayElementId));
};

/** One status for a novel paragraph, said in words wherever it is shown. */
export const passageStatus = (adaptation: Adaptation, elementId: string): PassageStatus => {
  if (liveLinks(adaptation).some((link) => link.anchor.elementId === elementId)) return 'sent';
  if (adaptation.skips.some((skip) => skip.anchor.elementId === elementId)) return 'skipped';
  return 'unhandled';
};

export const STATUS_WORDS: Record<PassageStatus, string> = { unhandled: 'Unhandled', sent: 'Sent', skipped: 'Skipped' };

// ------------------------------------------------- the screenplay's characters

/** A name as a whole word, in any case. */
const wordPattern = (token: string): RegExp => new RegExp(`\\b${token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');

const nameTokens = (person: Character): string[] => {
  const words = [person.name, ...person.aliases].map((one) => one.trim()).filter(Boolean);
  const first = person.name.trim().split(/\s+/)[0];
  if (first && first.length > 2 && !/^(mr|mrs|miss|dr|the|uncle|aunt)\.?$/i.test(first)) words.push(first);
  return [...new Set(words)].sort((a, b) => b.length - a.length);
};

const characterLinkFor = (adaptation: Adaptation, novelCharacterId: string): AdaptationCharacterLink | null =>
  adaptation.characterLinks.find((link) => link.novelCharacterId === novelCharacterId) ?? null;

/**
 * The screenplay's character for a novel character, **made on first use**:
 * a copy of every filled-in field of the novel's record, in the screenplay's
 * own list. Later uses find the same one. Nothing ever goes back the other way.
 */
export const ensureCharacter = (
  file: ProjectFile,
  adaptationId: string,
  novelCharacterId: string,
): { file: ProjectFile; screenplayCharacterId: string; created: boolean } => {
  const adaptation = adaptationOf(file, adaptationId);
  const novelPerson = file.characters.find((one) => (one.id as string) === novelCharacterId);
  if (!adaptation || !novelPerson) throw new Error('No such adaptation or character');
  const linked = characterLinkFor(adaptation, novelCharacterId);
  if (linked && draftOf(adaptation).characters.some((one) => (one.id as string) === linked.screenplayCharacterId)) {
    return { file, screenplayCharacterId: linked.screenplayCharacterId, created: false };
  }
  const draft = draftOf(adaptation);
  const at = now();
  const copy = characterSchema.parse({
    ...novelPerson,
    id: newId<CharacterId>(),
    projectId: draft.project.id,
    // Headings and research cards are the novel's own records, not the screenplay's.
    categoryId: null,
    researchItemId: null,
    deletedAt: null,
    createdAt: at,
    updatedAt: at,
  });
  let next = withDraft(file, adaptationId, (one) => ({ ...one, characters: [...one.characters, copy] }));
  next = withAdaptation(next, adaptationId, (one) => ({
    ...one,
    characterLinks: [
      ...one.characterLinks.filter((link) => link.novelCharacterId !== novelCharacterId),
      { id: newId(), novelCharacterId, screenplayCharacterId: copy.id as string, introductionSource: '', introductionElementId: null, introductionStatus: 'needed', novelNameAtLink: novelPerson.name },
    ],
  }));
  return { file: next, screenplayCharacterId: copy.id as string, created: true };
};

/**
 * Point a novel character at an existing screenplay character: a merge (two
 * novel people played as one) or a screenplay-only rename kept. The novel's
 * list is never touched.
 */
export const linkCharacter = (file: ProjectFile, adaptationId: string, novelCharacterId: string, screenplayCharacterId: string): ProjectFile =>
  withAdaptation(file, adaptationId, (one) => {
    const existing = characterLinkFor(one, novelCharacterId);
    const merged = one.characterLinks.find((link) => link.screenplayCharacterId === screenplayCharacterId);
    const rest = one.characterLinks.filter((link) => link.novelCharacterId !== novelCharacterId);
    return {
      ...one,
      characterLinks: [
        ...rest,
        {
          id: existing?.id ?? newId(),
          novelCharacterId,
          screenplayCharacterId,
          introductionSource: merged?.introductionSource ?? '',
          introductionElementId: merged?.introductionElementId ?? null,
          introductionStatus: merged?.introductionStatus ?? 'needed',
          novelNameAtLink: existing?.novelNameAtLink ?? file.characters.find((one) => (one.id as string) === novelCharacterId)?.name ?? null,
        },
      ],
    };
  });

/** The novel character a screenplay character was made from, or merged from. */
export const novelCharactersOf = (adaptation: Adaptation, screenplayCharacterId: string): string[] =>
  adaptation.characterLinks.filter((link) => link.screenplayCharacterId === screenplayCharacterId).map((link) => link.novelCharacterId);

// ------------------------------------------------------------- placing

interface Spot {
  unitId: string;
  beatId: string;
  /** Insert at this index in the beat's elements. */
  index: number;
}

const locateInDraft = (draft: ProjectFile, elementId: string): Spot | null => {
  for (const beat of draft.beats) {
    const index = beat.manuscript.elements.findIndex((one) => (one.id as string) === elementId);
    if (index >= 0) return { unitId: beat.unitId as string, beatId: beat.id as string, index };
  }
  return null;
};

const endOfUnit = (draft: ProjectFile, unitId: string): { file: ProjectFile; spot: Spot } => {
  let next = draft;
  let beats = beatsForUnit(next, unitId as StructuralUnitId);
  if (beats.length === 0) {
    next = addBeat(next, { unitId: unitId as StructuralUnitId }).file;
    beats = beatsForUnit(next, unitId as StructuralUnitId);
  }
  const last = beats[beats.length - 1]!;
  return { file: next, spot: { unitId, beatId: last.id as string, index: last.manuscript.elements.length } };
};

/** An untouched, empty screenplay scene: the one a new project starts with. */
const emptyUnit = (draft: ProjectFile, unitId: string): boolean =>
  beatsForUnit(draft, unitId as StructuralUnitId).every((beat) => beat.manuscript.elements.length === 0);

/**
 * Where a send lands, in the spec's order: at the cursor in the screenplay
 * pane; else after the last item sent from the same novel scene; else at the
 * end of that scene's screenplay scene; else at the end of the screenplay.
 */
const landingSpot = (
  draft: ProjectFile,
  adaptation: Adaptation,
  novelUnitId: string,
  afterElementId?: string | null,
): { file: ProjectFile; spot: Spot } => {
  if (afterElementId) {
    const at = locateInDraft(draft, afterElementId);
    if (at) return { file: draft, spot: { ...at, index: at.index + 1 } };
  }
  const fromScene = liveLinks(adaptation).filter((link) => link.novelUnitId === novelUnitId);
  for (const link of fromScene.reverse()) {
    const at = locateInDraft(draft, link.screenplayElementId);
    if (at) return { file: draft, spot: { ...at, index: at.index + 1 } };
  }
  const scene = [...adaptation.sceneLinks].reverse().find((one) => one.novelUnitId === novelUnitId);
  if (scene && draft.units.some((unit) => (unit.id as string) === scene.screenplayUnitId)) return endOfUnit(draft, scene.screenplayUnitId);
  const units = unitsInStoryOrder(draft);
  if (units.length === 0) {
    const made = addUnit(draft, { trackId: draft.tracks[0]!.id });
    return endOfUnit(made.file, made.unit.id as string);
  }
  return endOfUnit(draft, units[units.length - 1]!.id as string);
};

/** The kinds of line a send may join at the caret, rather than following. */
const INTO_THE_LINE = new Set<ManuscriptElement['type']>(['action', 'dialogue', 'slug_line', 'general']);

/** Words put into a line at the caret, with a space either side where the line has none. */
export const wordsInto = (text: string, caret: number, words: string): string => {
  const at = Math.max(0, Math.min(caret, text.length));
  const before = text.slice(0, at);
  const after = text.slice(at);
  const lead = before.length > 0 && !/\s$/.test(before) ? ' ' : '';
  const trail = after.length > 0 && !/^[\s.,;:!?)]/.test(after) ? ' ' : '';
  return `${before}${lead}${words.trim()}${trail}${after}`;
};

const element = (type: ManuscriptElement['type'], text: string, characterId: string | null = null): ManuscriptElement => ({
  id: newId<ManuscriptElementId>(),
  type,
  text,
  characterId: characterId as CharacterId | null,
  attributes: {},
});

const insertAt = (draft: ProjectFile, spot: Spot, elements: ManuscriptElement[]): ProjectFile => {
  const beat = draft.beats.find((one) => (one.id as string) === spot.beatId)!;
  const list = [...beat.manuscript.elements];
  list.splice(spot.index, 0, ...elements);
  return updateBeat(draft, beat.id as BeatId, { manuscript: { elements: list } });
};

// ------------------------------------------------------------- the copy

const QUOTES = /^[\s"“”'‘’«»—–-]+|[\s"“”'‘’«»]+$/g;

/** Dialogue as the screenplay writes it: the words, without their quotation marks. */
export const stripQuotes = (text: string): string => text.replace(QUOTES, '').trim();

/** What lands in the screenplay for a label: the same words, in the screenplay's conventions. */
export const copyFor = (label: AdaptationLabel, text: string): string => {
  const words = text.replace(/\s+/g, ' ').trim();
  switch (label) {
    case 'scene_heading':
    case 'slug_line':
    case 'transition':
    case 'character':
      return words.toUpperCase();
    case 'dialogue':
    case 'voice_over':
      // The speech tag is left behind, so a line that ran on into it ends: “You opened it,” → You opened it.
      return stripQuotes(words).replace(/,$/, '.');
    case 'parenthetical': {
      const bare = words.replace(/^\(+|\)+$/g, '').trim();
      return `(${bare})`;
    }
    default:
      return words;
  }
};

export interface SendInput {
  elementId: string;
  start: number;
  end: number;
  label: AdaptationLabel;
  /** For Character, Dialogue and Voice-over: the novel character speaking. */
  speakerId?: string | null;
  /** The screenplay element the cursor is after, if the writer placed it. */
  afterScreenplayElementId?: string | null;
  /**
   * Where the caret was in that line. With it, a send can go into the line
   * itself rather than after it: into an empty line the writer made for it, or
   * at the caret in a line of the same kind (from Ken: *put the cursor
   * somewhere in the screenplay … and add it where the cursor is if it's in a
   * body of text*).
   */
  screenplayCaret?: number | null;
  /**
   * For a Scene heading: the writer's INT./EXT., place and time (from Ken: the
   * heading *needs to be divided into interior, exterior … and then the heading,
   * and then day, night*). The scene's boxes on the track read the same three.
   */
  heading?: SceneHeading | null;
  /**
   * A speaker who is only in the screenplay (from Ken: pick the character from
   * a list, or name a new one): used as is, and nothing goes back to the novel.
   */
  screenplaySpeakerId?: string | null;
}

export interface SendResult {
  file: ProjectFile;
  /** The screenplay elements made. */
  elementIds: string[];
  /** A screenplay character made by this send, for the introduction step. */
  createdCharacterId: string | null;
}

/**
 * **Send a passage across** (the spec's labels). The selected words are
 * copied into the screenplay as the labelled element, linked back to where
 * they came from. A Skip records the passage as handled and copies nothing.
 */
export const sendPassage = (file: ProjectFile, adaptationId: string, input: SendInput): SendResult => {
  const adaptation = adaptationOf(file, adaptationId);
  if (!adaptation) throw new Error('No such adaptation');
  const anchor = anchorFor(file, input.elementId, input.start, input.end);
  if (!anchor) return { file, elementIds: [], createdCharacterId: null };
  const where = locate(file, input.elementId)!;

  if (input.label === 'skip') {
    return {
      file: withAdaptation(file, adaptationId, (one) => ({
        ...one,
        skips: [...one.skips, { id: newId(), novelUnitId: where.unitId, novelBeatId: where.beatId, anchor }],
      })),
      elementIds: [],
      createdCharacterId: null,
    };
  }

  let next = file;
  let speaker: Character | null = null;
  let createdCharacterId: string | null = null;
  if (input.speakerId && (input.label === 'character' || input.label === 'dialogue' || input.label === 'voice_over' || input.label === 'thought' || input.label === 'parenthetical')) {
    const ensured = ensureCharacter(next, adaptationId, input.speakerId);
    next = ensured.file;
    if (ensured.created) createdCharacterId = ensured.screenplayCharacterId;
    speaker = draftOf(adaptationOf(next, adaptationId)!).characters.find((one) => (one.id as string) === ensured.screenplayCharacterId) ?? null;
  } else if (input.screenplaySpeakerId) {
    speaker = draftOf(adaptationOf(next, adaptationId)!).characters.find((one) => (one.id as string) === input.screenplaySpeakerId && !one.deletedAt) ?? null;
  }

  const current = adaptationOf(next, adaptationId)!;
  let draft = draftOf(current);
  const text = input.label === 'scene_heading' && input.heading ? formatSceneHeading(input.heading) : copyFor(input.label, anchor.quote);
  const made: ManuscriptElement[] = [];
  // A Thought makes a note, not a line: its link points at the note.
  let noteId: string | null = null;
  let unitId: string;
  let sceneLink: { novelUnitId: string; screenplayUnitId: string } | null = null;

  if (input.label === 'scene_heading') {
    // A new screenplay scene, after the one this novel scene last went into.
    const units = unitsInStoryOrder(draft);
    const reuse = units.length === 1 && emptyUnit(draft, units[0]!.id as string) && current.links.length === 0 ? units[0] : null;
    const novelUnit = file.units.find((unit) => (unit.id as string) === where.unitId);
    if (reuse) {
      unitId = reuse.id as string;
    } else {
      const after = landingSpot(draft, current, where.unitId, input.afterScreenplayElementId);
      draft = after.file;
      const position = unitsInStoryOrder(draft).findIndex((unit) => (unit.id as string) === after.spot.unitId);
      const added = addUnit(draft, { trackId: draft.tracks[0]!.id, index: position + 1 });
      draft = added.file;
      unitId = added.unit.id as string;
    }
    draft = updateUnit(draft, unitId as StructuralUnitId, { title: novelUnit?.title ?? '' });
    const end = endOfUnit(draft, unitId);
    draft = end.file;
    const heading = element('scene_heading', text);
    made.push(heading);
    draft = insertAt(draft, { ...end.spot, index: 0 }, [heading]);
    sceneLink = { novelUnitId: where.unitId, screenplayUnitId: unitId };
  } else if (input.label === 'thought') {
    // **Thought** (Phase 2): a note at that point in the scene, the passage word
    // for word, asking how we see it on screen. Never printed.
    const landing = landingSpot(draft, current, where.unitId, input.afterScreenplayElementId);
    draft = landing.file;
    unitId = landing.spot.unitId;
    const beat = draft.beats.find((one) => (one.id as string) === landing.spot.beatId)!;
    const before = beat.manuscript.elements[landing.spot.index - 1] ?? null;
    const added = addInnerLifeNote(draft, {
      unitId,
      afterElementId: before ? (before.id as string) : null,
      characterId: speaker ? (speaker.id as string) : null,
      passage: anchor.quote,
      novelElementId: anchor.elementId,
    });
    draft = added.file;
    noteId = added.note.id;
    // And a note filed under the scene, so it waits in that scene's notes beside
    // the script — red until it is worked in, green after (from Ken).
    draft = fileThoughtNote(draft, unitId, anchor.quote);
  } else {
    const landing = landingSpot(draft, current, where.unitId, input.afterScreenplayElementId);
    draft = landing.file;
    unitId = landing.spot.unitId;
    const name = speaker ? speaker.name.toUpperCase() : '';
    const pieces: ManuscriptElement[] = [];
    if (input.label === 'description') pieces.push(element('action', text));
    else if (input.label === 'slug_line') pieces.push(element('slug_line', text));
    else if (input.label === 'transition') pieces.push(element('transition', text));
    else if (input.label === 'parenthetical') pieces.push(element('parenthetical', text, speaker?.id ?? null));
    else if (input.label === 'character') pieces.push(element('character', speaker ? name : text, speaker?.id ?? null));
    else if (input.label === 'voice_over') {
      pieces.push(element('character', `${name || 'VOICE'} (V.O.)`, speaker?.id ?? null));
      pieces.push(element('dialogue', text, speaker?.id ?? null));
    } else if (input.label === 'dialogue') {
      // Their name above the words, unless the line before is already their cue.
      const beat = draft.beats.find((one) => (one.id as string) === landing.spot.beatId)!;
      const before = beat.manuscript.elements[landing.spot.index - 1];
      const cued = before && (before.type === 'character' || before.type === 'parenthetical' || before.type === 'dialogue') && speaker && before.characterId === speaker.id;
      if (speaker && !cued) pieces.push(element('character', name, speaker.id as string));
      pieces.push(element('dialogue', text, speaker?.id ?? null));
    }
    const cursorAt = input.afterScreenplayElementId ? locateInDraft(draft, input.afterScreenplayElementId) : null;
    const cursorBeat = cursorAt ? draft.beats.find((one) => (one.id as string) === cursorAt.beatId)! : null;
    const line = cursorAt && cursorBeat ? cursorBeat.manuscript.elements[cursorAt.index]! : null;
    const caret = input.screenplayCaret ?? null;
    if (line && cursorAt && cursorBeat && line.text.trim().length === 0) {
      // **An empty line made for it** (from Ken: *the ability to create that
      // next line and just insert it at that action line*): the words take the
      // line's place, in the label's style. A cue already above the line is not
      // written a second time.
      const above = cursorBeat.manuscript.elements[cursorAt.index - 1];
      const cueAbove = above && speaker && above.characterId === speaker.id && (above.type === 'character' || above.type === 'parenthetical' || above.type === 'dialogue');
      const filling = pieces[0]?.type === 'character' && pieces.length > 1 && cueAbove ? pieces.slice(1) : pieces;
      const list = [...cursorBeat.manuscript.elements];
      list.splice(cursorAt.index, 1, ...filling);
      draft = updateBeat(draft, cursorBeat.id as BeatId, { manuscript: { elements: list } });
      made.push(...filling);
    } else if (
      line &&
      cursorAt &&
      cursorBeat &&
      caret !== null &&
      pieces.length === 1 &&
      pieces[0]!.type === line.type &&
      INTO_THE_LINE.has(line.type) &&
      (line.type !== 'dialogue' || !speaker || line.characterId === speaker.id)
    ) {
      // **Into the body of the text, at the caret**: the same kind of line, so
      // the words join it rather than standing as a line of their own.
      const joined = { ...line, text: wordsInto(line.text, caret, pieces[0]!.text) };
      const list = cursorBeat.manuscript.elements.map((one, position) => (position === cursorAt.index ? joined : one));
      draft = updateBeat(draft, cursorBeat.id as BeatId, { manuscript: { elements: list } });
      made.push(joined);
    } else {
      // Anywhere else — a character's name, a heading, a different kind of
      // line — the words go on the next line, in the label's style.
      made.push(...pieces);
      draft = insertAt(draft, landing.spot, pieces);
    }
  }

  parsed.set(draft, draft);
  const at = now();
  const madeIds = noteId ? [noteId] : made.map((one) => one.id as string);
  const links: AdaptationLink[] = madeIds.map((one) => ({
    id: newId(),
    novelUnitId: where.unitId,
    novelBeatId: where.beatId,
    anchor,
    label: input.label,
    sourceText: anchor.quote,
    screenplayElementId: one,
    screenplayUnitId: unitId,
    sentAt: at,
    sourceParagraph: where.element.text,
  }));
  next = withAdaptation(next, adaptationId, (one) => ({
    ...one,
    draft,
    links: [...one.links, ...links],
    sceneLinks: sceneLink ? [...one.sceneLinks, sceneLink] : one.sceneLinks,
    // A new scene: the novel's order of linked scenes as it stands now (Phase 4, scene moves).
    novelSceneOrder: sceneLink ? linkedNovelOrder(file, [...one.sceneLinks, sceneLink]) : one.novelSceneOrder,
  }));
  return { file: next, elementIds: madeIds, createdCharacterId };
};

/** A thought, as a note filed under its screenplay scene: in that scene's list of notes, used or not. */
const fileThoughtNote = (draft: ProjectFile, unitId: string, passage: string): ProjectFile => {
  const category =
    draft.researchCategories.find((one) => one.systemKey === 'notes') ??
    draft.researchCategories.find((one) => one.systemKey === 'ideas') ??
    draft.researchCategories[0];
  if (!category) return draft;
  const words = passage.replace(/\s+/g, ' ').trim();
  const title = `Thought: ${words.length > 60 ? `${words.slice(0, 60)}…` : words}`;
  const added = addResearchItem(draft, { categoryId: category.id, title, body: words });
  const note = added.researchItems[added.researchItems.length - 1];
  return note ? fileNoteUnder(added, note.id, { kind: 'section', unitId: unitId as StructuralUnitId }) : added;
};

/**
 * A scene heading the writer confirmed or typed (Phase 3: *build a scene
 * heading from the scene's place and time*), opening a screenplay scene for a
 * novel chapter. Not novel text, so it carries no link; the chapter's scene
 * link is made as a sent heading makes one.
 */
export const addSceneHeading = (file: ProjectFile, adaptationId: string, novelUnitId: string, text: string): ProjectFile => {
  const adaptation = adaptationOf(file, adaptationId);
  const words = text.replace(/\s+/g, ' ').trim().toUpperCase();
  if (!adaptation || !words) return file;
  let draft = draftOf(adaptation);
  const units = unitsInStoryOrder(draft);
  const reuse = units.length === 1 && emptyUnit(draft, units[0]!.id as string) && adaptation.links.length === 0 ? units[0] : null;
  let unitId: string;
  if (reuse) unitId = reuse.id as string;
  else {
    const after = landingSpot(draft, adaptation, novelUnitId, null);
    draft = after.file;
    const position = unitsInStoryOrder(draft).findIndex((unit) => (unit.id as string) === after.spot.unitId);
    const added = addUnit(draft, { trackId: draft.tracks[0]!.id, index: position + 1 });
    draft = added.file;
    unitId = added.unit.id as string;
  }
  draft = updateUnit(draft, unitId as StructuralUnitId, { title: file.units.find((unit) => (unit.id as string) === novelUnitId)?.title ?? '' });
  const end = endOfUnit(draft, unitId);
  draft = insertAt(end.file, { ...end.spot, index: 0 }, [element('scene_heading', words)]);
  parsed.set(draft, draft);
  const sceneLinks = [...adaptation.sceneLinks, { novelUnitId, screenplayUnitId: unitId }];
  return withAdaptation(file, adaptationId, (one) => ({ ...one, draft, sceneLinks, novelSceneOrder: linkedNovelOrder(file, sceneLinks) }));
};

/**
 * A character made in the screenplay alone, by name (from Ken: name a new one
 * as the line is sent). Not added to the novel. Returns the screenplay's
 * character with that name if there already is one.
 */
export const addScreenplayCharacter = (file: ProjectFile, adaptationId: string, name: string): { file: ProjectFile; characterId: string | null } => {
  const adaptation = adaptationOf(file, adaptationId);
  const trimmed = name.replace(/\s+/g, ' ').trim();
  if (!adaptation || !trimmed) return { file, characterId: null };
  const draft = draftOf(adaptation);
  const same = draft.characters.find((one) => !one.deletedAt && one.name.toLowerCase() === trimmed.toLowerCase());
  if (same) return { file, characterId: same.id as string };
  const made = addCharacterRecord(draft, { name: trimmed });
  const person = made.characters[made.characters.length - 1]!;
  return { file: withDraft(file, adaptationId, () => made), characterId: person.id as string };
};

// ------------------------------------------------------ introductions

/**
 * The passages around a character's first appearance in the novel, the
 * likeliest introduction first-marked: the first paragraph that names them,
 * with the one before and two after.
 */
export const introductionCandidates = (
  file: ProjectFile,
  novelCharacterId: string,
): { elementId: string; text: string; likeliest: boolean }[] => {
  const person = file.characters.find((one) => (one.id as string) === novelCharacterId);
  if (!person) return [];
  const tokens = nameTokens(person);
  const sequence = manuscriptSequence(file).map((place) => place.beat.manuscript.elements[place.index]!);
  // Whole words, in any case: a book says "the convict" as often as "The convict".
  const named = (text: string) => tokens.some((token) => wordPattern(token).test(text));
  const first = sequence.findIndex((one) => named(one.text));
  if (first < 0) return [];
  return sequence
    .slice(Math.max(0, first - 1), first + 3)
    .map((one) => ({ elementId: one.id as string, text: one.text, likeliest: one === sequence[first] }));
};

/**
 * **Place a character's introduction** (the spec's own step): the chosen
 * novel words, joined, land as a Description just before the character's
 * first appearance in the screenplay, with their name in capitals and their
 * age after it when it is known — MARA (30s). The full passage stays on the
 * character's record.
 */
export const placeIntroduction = (
  file: ProjectFile,
  adaptationId: string,
  novelCharacterId: string,
  pieces: { elementId: string; start: number; end: number }[],
): ProjectFile => {
  const adaptation = adaptationOf(file, adaptationId);
  const link = adaptation ? characterLinkFor(adaptation, novelCharacterId) : null;
  const novelPerson = file.characters.find((one) => (one.id as string) === novelCharacterId);
  if (!adaptation || !link || !novelPerson) return file;
  const anchors = pieces.map((one) => anchorFor(file, one.elementId, one.start, one.end)).filter((one): one is TextAnchor => one !== null);
  if (anchors.length === 0) return file;
  let draft = draftOf(adaptation);
  const person = draft.characters.find((one) => (one.id as string) === link.screenplayCharacterId);
  if (!person) return file;
  const source = anchors.map((one) => one.quote).join(' ');
  const shown = `${person.name.toUpperCase()}${person.background.age.trim() ? ` (${person.background.age.trim()})` : ''}`;
  let text = source.replace(/\s+/g, ' ').trim();
  const token = nameTokens(novelPerson).find((one) => wordPattern(one).test(text));
  text = token ? text.replace(wordPattern(token), shown) : `${shown}. ${text}`;

  // Their first appearance: the first element in the screenplay that is theirs.
  let spot: Spot | null = null;
  for (const unit of unitsInStoryOrder(draft)) {
    for (const beat of beatsForUnit(draft, unit.id)) {
      const index = beat.manuscript.elements.findIndex((one) => (one.characterId as string | null) === link.screenplayCharacterId);
      if (index >= 0) {
        spot = { unitId: unit.id as string, beatId: beat.id as string, index };
        break;
      }
    }
    if (spot) break;
  }
  if (!spot) {
    const units = unitsInStoryOrder(draft);
    const end = endOfUnit(draft, units[units.length - 1]!.id as string);
    draft = end.file;
    spot = end.spot;
  }
  const intro = element('action', text);
  draft = insertAt(draft, spot, [intro]);
  parsed.set(draft, draft);
  const where = locate(file, anchors[0]!.elementId)!;
  const at = now();
  return withAdaptation(file, adaptationId, (one) => ({
    ...one,
    draft,
    links: [
      ...one.links,
      ...anchors.map((anchor) => ({
        id: newId(),
        novelUnitId: where.unitId,
        novelBeatId: where.beatId,
        anchor,
        label: 'description' as const,
        sourceText: anchor.quote,
        screenplayElementId: intro.id as string,
        screenplayUnitId: spot!.unitId,
        sentAt: at,
        sourceParagraph: locate(file, anchor.elementId)?.element.text ?? null,
      })),
    ],
    characterLinks: one.characterLinks.map((one2) =>
      one2.screenplayCharacterId === link.screenplayCharacterId
        ? { ...one2, introductionSource: source, introductionElementId: intro.id as string, introductionStatus: 'done' as const }
        : one2,
    ),
  }));
};

/** No introduction for now: the *Needs introduction* mark is put away. */
export const dismissIntroduction = (file: ProjectFile, adaptationId: string, novelCharacterId: string): ProjectFile =>
  withAdaptation(file, adaptationId, (one) => ({
    ...one,
    characterLinks: one.characterLinks.map((link) =>
      link.novelCharacterId === novelCharacterId && link.introductionStatus === 'needed' ? { ...link, introductionStatus: 'dismissed' as const } : link,
    ),
  }));

/** Introductions no longer at the character's first appearance, after scenes were reordered. */
export const misplacedIntroductions = (adaptation: Adaptation): string[] => {
  const draft = draftOf(adaptation);
  const order: { id: string; characterId: string | null }[] = [];
  for (const unit of unitsInStoryOrder(draft)) {
    for (const beat of beatsForUnit(draft, unit.id)) {
      for (const one of beat.manuscript.elements) order.push({ id: one.id as string, characterId: one.characterId as string | null });
    }
  }
  return adaptation.characterLinks
    .filter((link) => link.introductionStatus === 'done' && link.introductionElementId)
    .filter((link) => {
      const intro = order.findIndex((one) => one.id === link.introductionElementId);
      const first = order.findIndex((one) => one.characterId === link.screenplayCharacterId);
      return intro >= 0 && first >= 0 && first < intro;
    })
    .map((link) => link.screenplayCharacterId);
};

// ------------------------------------------------------------- breakdown

export type BreakdownKind = 'setting' | 'characters' | 'dialogue' | 'description' | 'thoughts' | 'transition' | 'skipped';

const KIND_OF: Record<Exclude<AdaptationLabel, 'skip'>, BreakdownKind> = {
  scene_heading: 'setting',
  slug_line: 'setting',
  description: 'description',
  character: 'characters',
  dialogue: 'dialogue',
  parenthetical: 'dialogue',
  voice_over: 'dialogue',
  transition: 'transition',
  thought: 'thoughts',
};

export interface BreakdownItem {
  kind: BreakdownKind;
  label: AdaptationLabel;
  text: string;
  novelElementId: string;
  screenplayElementId: string | null;
}

export interface BreakdownScene {
  unitId: string;
  title: string;
  items: BreakdownItem[];
  /** Paragraphs with nothing sent or skipped from them. */
  unhandled: number;
  paragraphs: number;
}

/**
 * **The Breakdown** (the spec's by-scene view): each novel scene's labelled
 * items sorted into their kinds, with how much is still unhandled. Works the
 * same on a novel written here and on one imported whole.
 */
export const breakdown = (file: ProjectFile, adaptation: Adaptation): BreakdownScene[] => {
  const live = liveLinks(adaptation);
  return unitsInStoryOrder(file).map((unit) => {
    const elements = beatsForUnit(file, unit.id).flatMap((beat) => beat.manuscript.elements).filter((one) => one.text.trim().length > 0);
    const ids = new Set(elements.map((one) => one.id as string));
    const items: BreakdownItem[] = [
      ...live
        .filter((link) => ids.has(link.anchor.elementId))
        .map((link) => ({
          kind: KIND_OF[link.label as Exclude<AdaptationLabel, 'skip'>] ?? 'description',
          label: link.label,
          text: link.sourceText,
          novelElementId: link.anchor.elementId,
          screenplayElementId: link.screenplayElementId,
        })),
      ...adaptation.skips
        .filter((skip) => ids.has(skip.anchor.elementId))
        .map((skip) => ({ kind: 'skipped' as const, label: 'skip' as const, text: skip.anchor.quote, novelElementId: skip.anchor.elementId, screenplayElementId: null })),
    ];
    // One item per thing sent: a line of dialogue brings its speaker's cue with it.
    const once = new Set<string>();
    items.splice(0, items.length, ...items.filter((item) => {
      const key = `${item.label}|${item.novelElementId}|${item.text}`;
      if (once.has(key)) return false;
      once.add(key);
      return true;
    }));
    const handled = new Set(items.map((item) => item.novelElementId));
    return {
      unitId: unit.id as string,
      title: unit.title,
      items,
      unhandled: elements.filter((one) => !handled.has(one.id as string)).length,
      paragraphs: elements.length,
    };
  });
};

// ------------------------------------------------------ export and sync

/** A short fingerprint of a document, to tell whether it changed since it was last written. */
export const fingerprint = (value: unknown): string => {
  const text = JSON.stringify(value);
  let hash = 5381;
  for (let index = 0; index < text.length; index += 1) hash = ((hash << 5) + hash + text.charCodeAt(index)) | 0;
  return `${text.length}:${(hash >>> 0).toString(36)}`;
};

/**
 * **The material the screenplay starts with** (the spec's *Outliner, Research
 * and Sculptor*): copies of the novel's, in the same sections and order, at
 * the first export. Separate copies, to reshape for the film. What was
 * attached to a novel scene or character is attached to its screenplay
 * counterpart where there is one, and left unattached where there is not.
 */
export const carryMaterial = (
  draft: ProjectFile,
  novel: ProjectFile,
  adaptation: Adaptation,
  include: { research: boolean; outlineAndSculptor: boolean },
): ProjectFile => {
  const unitFor = new Map(adaptation.sceneLinks.map((one) => [one.novelUnitId, one.screenplayUnitId]));
  const personFor = new Map(adaptation.characterLinks.map((one) => [one.novelCharacterId, one.screenplayCharacterId]));
  let next = draft;
  if (include.research) {
    const byName = new Map(novel.researchCategories.map((one) => [one.name, one.id]));
    const own = draft.researchItems.map((item) => {
      const name = draft.researchCategories.find((one) => one.id === item.categoryId)?.name;
      const into = name ? byName.get(name) : undefined;
      return into ? { ...item, categoryId: into } : null;
    }).filter((one): one is ProjectFile['researchItems'][number] => one !== null);
    const assets = new Set(draft.assets.map((one) => one.id as string));
    next = {
      ...next,
      researchCategories: novel.researchCategories,
      researchItems: [...novel.researchItems, ...own],
      assets: [...draft.assets, ...novel.assets.filter((one) => !assets.has(one.id as string))],
    };
  }
  if (include.outlineAndSculptor) {
    next = {
      ...next,
      outlines: (novel.outlines ?? []).map((outline) => ({
        ...outline,
        items: outline.items.map((item) => ({
          ...item,
          boundUnitId: (item.boundUnitId ? (unitFor.get(item.boundUnitId as string) ?? null) : null) as typeof item.boundUnitId,
          boundBeatId: null,
          boundMarkerId: null,
        })),
      })),
      boards: (novel.boards ?? []).map((board) => ({
        ...board,
        nodes: board.nodes.map((node) => ({
          ...node,
          boundUnitId: (node.boundUnitId ? (unitFor.get(node.boundUnitId as string) ?? null) : null) as typeof node.boundUnitId,
          boundBeatId: null,
        })),
        entities: (board.entities ?? []).map((entity) => {
          if (entity.sourceKind !== 'character' || !entity.sourceId) return entity;
          const mapped = personFor.get(entity.sourceId);
          if (mapped) return { ...entity, sourceId: mapped };
          const name = novel.characters.find((one) => (one.id as string) === entity.sourceId)?.name ?? entity.title;
          return { ...entity, sourceKind: null, sourceId: null, title: entity.title || name };
        }),
      })),
    };
  }
  return next;
};

/**
 * **The linked screenplay file**: the draft as a native screenplay, carrying
 * where it came from and, at the first export, the novel's Outliner,
 * Research and Sculptor. Returned with the novel, whose draft now holds the
 * same, so later sends go into what was exported.
 */
export const exportScreenplay = (
  file: ProjectFile,
  adaptationId: string,
  input: { path: string; novelPath: string | null; research: boolean; outlineAndSculptor: boolean },
): { file: ProjectFile; screenplay: ProjectFile } => {
  const adaptation = adaptationOf(file, adaptationId);
  if (!adaptation) throw new Error('No such adaptation');
  // A heading typed anywhere on the page is a scene of its own in the script.
  let draft = scenesAtHeadings(draftOf(adaptation));
  if (!adaptation.screenplayPath) draft = carryMaterial(draft, file, adaptation, input);
  draft = {
    ...draft,
    adaptedFrom: {
      adaptationId,
      novelProjectId: file.project.id as string,
      novelTitle: file.project.title,
      novelPath: input.novelPath,
      linkedElementIds: liveLinks(adaptation).map((link) => link.screenplayElementId),
    },
  };
  parsed.set(draft, draft);
  // The first export: what was copied, on both sides, for telling later changes (Phase 4).
  const baseline = adaptation.screenplayPath ? adaptation.materialBaseline : baselineAfterCopy(file, draft);
  const next = withAdaptation(file, adaptationId, (one) => ({ ...one, draft, screenplayPath: input.path, materialBaseline: baseline }));
  return { file: next, screenplay: draft };
};

/** The draft as it should be written to the linked file now: its margin marks brought up to date. */
export const screenplayToWrite = (file: ProjectFile, adaptationId: string): ProjectFile | null => {
  const adaptation = adaptationOf(file, adaptationId);
  if (!adaptation) return null;
  const draft = draftOf(adaptation);
  return draft.adaptedFrom
    ? { ...draft, adaptedFrom: { ...draft.adaptedFrom, linkedElementIds: liveLinks(adaptation).map((link) => link.screenplayElementId) } }
    : draft;
};

/** A copy with no link: for sending out, or for trying a different version. */
export const unlinkedCopy = (screenplay: ProjectFile): ProjectFile => ({ ...screenplay, adaptedFrom: null });

/** Remember the linked file's hash and the draft it matches, after reading or writing it. */
export const recordSync = (file: ProjectFile, adaptationId: string, hash: string): ProjectFile => {
  const adaptation = adaptationOf(file, adaptationId);
  if (!adaptation) return file;
  return {
    ...file,
    adaptationSync: [
      ...(file.adaptationSync ?? []).filter((one) => one.adaptationId !== adaptationId),
      { adaptationId, hash, draftFingerprint: fingerprint(adaptation.draft), at: now() },
    ],
  };
};

export const syncOf = (file: ProjectFile, adaptationId: string) =>
  (file.adaptationSync ?? []).find((one) => one.adaptationId === adaptationId) ?? null;

/** Whether the draft has changed since it was last written to (or read from) the linked file. */
export const draftChangedSinceSync = (file: ProjectFile, adaptationId: string): boolean => {
  const adaptation = adaptationOf(file, adaptationId);
  const sync = syncOf(file, adaptationId);
  if (!adaptation || !adaptation.screenplayPath) return false;
  return !sync || sync.draftFingerprint !== fingerprint(adaptation.draft);
};
