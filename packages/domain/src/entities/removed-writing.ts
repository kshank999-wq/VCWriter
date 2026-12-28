import { z } from 'zod';

/** A removed scene, chapter or passage, kept whole for Research's Archive (from Ken). */
export const removedWritingSchema = z.object({
  id: z.string(),
  kind: z.enum(['unit', 'beat']),
  title: z.string().default(''),
  removedAt: z.string(),
  /** The scene or chapter as it was (for a unit). */
  unit: z.unknown().nullable().default(null),
  /** Its passages as they were; one, for a passage removed alone. */
  beats: z.array(z.unknown()).default([]),
});
export type RemovedWriting = z.infer<typeof removedWritingSchema>;
