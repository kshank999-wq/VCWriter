import { z } from 'zod';

/**
 * **Novel to screenplay** (the adaptation spec, Phase 1, from Ken, 24
 * December 2026): one story in two linked documents. The novel stays the
 * source; the screenplay is a separate, native screenplay project linked to it
 * passage by passage.
 *
 * The adaptation record lives **with the novel**, as the spec says, and holds
 * the screenplay as a draft until it is exported to a file of its own; after
 * that the draft is the working copy of that file, kept in step with it. The
 * screenplay itself is an ordinary project file (`adaptedFrom` names where it
 * came from). Sending always copies: nothing here removes or rewrites novel
 * text.
 */

/** What a passage is labelled as. `description` is the screenplay's Action. */
export const ADAPTATION_LABELS = [
  'scene_heading',
  // A secondary heading in the scene it lands in: same location, no new scene.
  'slug_line',
  'description',
  'character',
  'dialogue',
  'parenthetical',
  'transition',
  'voice_over',
  // Phase 2: an inner-life note in the screenplay, never printed.
  'thought',
  'skip',
] as const;
export const adaptationLabelSchema = z.enum(ADAPTATION_LABELS);
export type AdaptationLabel = z.infer<typeof adaptationLabelSchema>;

/**
 * **Where a passage is, attached to the text itself** (the spec's *anchors
 * must survive editing*): the paragraph's id, which typing elsewhere never
 * changes, and the words sent. The offsets are where the words were; when the
 * paragraph is edited the words are found again, nearest those offsets.
 */
export const textAnchorSchema = z.object({
  elementId: z.string(),
  start: z.number().int().nonnegative(),
  end: z.number().int().nonnegative(),
  quote: z.string(),
});
export type TextAnchor = z.infer<typeof textAnchorSchema>;

export const adaptationLinkSchema = z.object({
  id: z.string(),
  /** The novel scene (unit) and passage (beat) the words came from. */
  novelUnitId: z.string(),
  novelBeatId: z.string(),
  anchor: textAnchorSchema,
  label: adaptationLabelSchema,
  /** The words as sent, for the Changed comparison (Phase 4). */
  sourceText: z.string(),
  /** The screenplay element the copy became, and its scene. */
  screenplayElementId: z.string(),
  screenplayUnitId: z.string(),
  sentAt: z.string(),
  /**
   * The whole novel paragraph as it was when sent (Phase 4): what the Changed
   * comparison works out the new words from. Null on links made before.
   */
  sourceParagraph: z.string().nullable().default(null),
});
export type AdaptationLink = z.infer<typeof adaptationLinkSchema>;

export const adaptationSkipSchema = z.object({
  id: z.string(),
  novelUnitId: z.string(),
  novelBeatId: z.string(),
  anchor: textAnchorSchema,
});
export type AdaptationSkip = z.infer<typeof adaptationSkipSchema>;

export const INTRODUCTION_STATUSES = ['needed', 'done', 'dismissed'] as const;

export const adaptationCharacterLinkSchema = z.object({
  id: z.string(),
  novelCharacterId: z.string(),
  screenplayCharacterId: z.string(),
  /** The novel passage that introduces them, kept whole for reference. */
  introductionSource: z.string().default(''),
  /** The screenplay element the introduction became. */
  introductionElementId: z.string().nullable().default(null),
  introductionStatus: z.enum(INTRODUCTION_STATUSES).default('needed'),
  /** The novel character's name when linked, or when a rename was last answered (Phase 4). */
  novelNameAtLink: z.string().nullable().default(null),
});
export type AdaptationCharacterLink = z.infer<typeof adaptationCharacterLinkSchema>;

/** Which screenplay scene a novel scene's later sends go into. */
export const adaptationSceneLinkSchema = z.object({
  novelUnitId: z.string(),
  screenplayUnitId: z.string(),
});

export const DIALOGUE_STYLES = ['double', 'single', 'dash'] as const;
export type DialogueStyle = (typeof DIALOGUE_STYLES)[number];

/** Phase 5: the parts of the prose an AI reading can name (from the spec). */
export const AI_PARTS = ['description', 'action', 'thought', 'backstory', 'setting', 'introduction'] as const;
export type AiPart = (typeof AI_PARTS)[number];

export const aiSuggestionSchema = z.object({
  id: z.string(),
  elementId: z.string(),
  start: z.number().int().min(0),
  end: z.number().int().min(0),
  quote: z.string(),
  part: z.enum(AI_PARTS),
  /** For an introduction: who is introduced, as the novel names them. */
  character: z.string().nullable().default(null),
  state: z.enum(['open', 'accepted', 'rejected']).default('open'),
});
export type AiSuggestion = z.infer<typeof aiSuggestionSchema>;

export const adaptationSchema = z.object({
  id: z.string(),
  /** Its name in the list: a novel may have more than one (a feature and a pilot). */
  name: z.string().default('Screenplay'),
  /** The screenplay, held here until it is exported, then the working copy of that file. */
  draft: z.unknown(),
  /** Where the exported screenplay file is; null until the first export. */
  screenplayPath: z.string().nullable().default(null),
  dialogueStyle: z.enum(DIALOGUE_STYLES).default('double'),
  /** Phase 5. Off unless the writer turns it on for this project. */
  aiOn: z.boolean().default(false),
  lastPassAt: z.string().nullable().default(null),
  links: z.array(adaptationLinkSchema).default([]),
  skips: z.array(adaptationSkipSchema).default([]),
  characterLinks: z.array(adaptationCharacterLinkSchema).default([]),
  sceneLinks: z.array(adaptationSceneLinkSchema).default([]),
  // Phase 4, change tracking.
  /** Screenplay scenes the writer marked Screenplay version: no change flags for them. */
  screenplayVersionUnits: z.array(z.string()).default([]),
  /** The novel's order of its linked scenes when last answered: a move offers to reorder. */
  novelSceneOrder: z.array(z.string()).default([]),
  /**
   * Fingerprints of the Outliner, Research and Sculptor material as copied, on
   * both sides, by key (`research:<id>`, `outliner`): what tells new and
   * changed items from those in step, and an edit on both sides.
   */
  materialBaseline: z.record(z.object({ novel: z.string(), screenplay: z.string() })).default({}),
  // Phase 3, dialogue.
  /** Speakers the writer chose or accepted, by detected line: they win, and teach the lines after. */
  speakerCorrections: z.record(z.string()).default({}),
  /** Detected lines the writer said are not dialogue. */
  rejectedLines: z.array(z.string()).default([]),
  /** Each paragraph's fingerprint at the last pass: Today's writing is what differs. */
  passPrints: z.record(z.string()).default({}),
  /** Turn an adverb after the speech verb into a parenthetical. Off by default: overuse reads badly. */
  suggestParentheticals: z.boolean().default(false),
  /** Who “I” is in a first-person novel: “I said” then names them. */
  narratorId: z.string().nullable().default(null),
  /** Phase 5: what an AI reading named, as labels to approve. */
  aiSuggestions: z.array(aiSuggestionSchema).default([]),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Adaptation = z.infer<typeof adaptationSchema>;

/**
 * Bookkeeping of the linked file: the content hash last read or written, so
 * a change made in Screenwriting is noticed. Kept apart from the adaptation so
 * it is not an undo step (history.ts's BOOKKEEPING).
 */
export const adaptationSyncSchema = z.object({
  adaptationId: z.string(),
  hash: z.string(),
  /** The draft as it was at that hash, by reference, is not stored: its fingerprint is. */
  draftFingerprint: z.string(),
  at: z.string(),
});
export type AdaptationSync = z.infer<typeof adaptationSyncSchema>;

/** On a screenplay made by an adaptation: where it came from (*Adapted from …*). */
export const adaptedFromSchema = z.object({
  adaptationId: z.string(),
  novelProjectId: z.string(),
  novelTitle: z.string(),
  novelPath: z.string().nullable().default(null),
  /** The elements that came from the novel, for their margin mark with the novel closed. */
  linkedElementIds: z.array(z.string()).default([]),
});
export type AdaptedFrom = z.infer<typeof adaptedFromSchema>;
