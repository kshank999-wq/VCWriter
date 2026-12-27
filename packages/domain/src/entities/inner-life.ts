import { z } from 'zod';

/**
 * **Inner life on screen** (the adaptation spec, Phase 2). Kept in the
 * screenplay file, so they work with the novel closed; never printed and
 * never in a script export.
 */

/** The dialog's fixed questions, in the spec's order. No AI: the app asks, the writer answers. */
export const INNER_LIFE_PROMPTS = [
  'behaviour',
  'object',
  'dialogue',
  'another_character',
  'setting',
  'contrast',
  'earlier_scene',
  'voice_over',
  'cut',
] as const;
export type InnerLifePrompt = (typeof INNER_LIFE_PROMPTS)[number];

export const innerLifeAnswerSchema = z.object({
  id: z.string(),
  /** A prompt's answer, or an idea that fits none ('own'). */
  prompt: z.union([z.enum(INNER_LIFE_PROMPTS), z.literal('own')]),
  text: z.string().default(''),
  starred: z.boolean().default(false),
});
export type InnerLifeAnswer = z.infer<typeof innerLifeAnswerSchema>;

export const innerLifeNoteSchema = z.object({
  id: z.string(),
  /** The screenplay scene it sits in. */
  unitId: z.string(),
  /** It sits after this screenplay line; null for the top of the scene. */
  afterElementId: z.string().nullable().default(null),
  characterId: z.string().nullable().default(null),
  /** The novel passage, word for word. */
  passage: z.string(),
  novelElementId: z.string().nullable().default(null),
  answers: z.array(innerLifeAnswerSchema).default([]),
  status: z.enum(['open', 'solved', 'left_out']).default('open'),
  /** The screenplay line that shows it, once solved. */
  solvedElementId: z.string().nullable().default(null),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type InnerLifeNote = z.infer<typeof innerLifeNoteSchema>;

/** Script text tagged as showing a Must show item: the line, and its words when tagged. */
export const mustShowTagSchema = z.object({
  elementId: z.string(),
  quote: z.string(),
});
export type MustShowTag = z.infer<typeof mustShowTagSchema>;

export const mustShowItemSchema = z.object({
  id: z.string(),
  characterId: z.string().nullable().default(null),
  text: z.string(),
  /** Made from an inner-life note: solving the note uses it. */
  noteId: z.string().nullable().default(null),
  plannedUnitId: z.string().nullable().default(null),
  tags: z.array(mustShowTagSchema).default([]),
  leftOut: z.boolean().default(false),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type MustShowItem = z.infer<typeof mustShowItemSchema>;
