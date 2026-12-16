import { nounsFor } from './formats.js';
import type { ProjectFormat } from './entities/project.js';
import { tx } from './say.js';

/**
 * **Where a moment is, in the format's own words**: *Scene 12 · Beat 3* in a
 * script, *Chapter 12 · Passage 3* in a novel (from Ken, 16 December: *in the
 * scenes, you have passages instead of in a screenplay where you have scenes
 * and then you have beats*). One sentence for the setups, threads and themes
 * that all say where something sits, read off the noun table rather than
 * written into each of them.
 */
export const placeName = (
  format: ProjectFormat,
  unitIndex: number,
  beatIndex?: number,
  title?: string,
): string => {
  const nouns = nounsFor(format);
  const unit = tx(nouns.unit);
  if (beatIndex === undefined || beatIndex < 0) return tx('{unit} {number}', { unit, number: unitIndex + 1 });
  const sub = tx(nouns.sub);
  return title
    ? tx('{unit} {scene} · {sub} {beat} — {title}', { unit, scene: unitIndex + 1, sub, beat: beatIndex + 1, title })
    : tx('{unit} {scene} · {sub} {beat}', { unit, scene: unitIndex + 1, sub, beat: beatIndex + 1 });
};
