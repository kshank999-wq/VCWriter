import { nounsFor, type ProjectFormat } from '@vcwriter/domain';
import { t } from './i18n';

/**
 * **What a piece of a scene or chapter is called here** (from Ken, 16
 * December: *for novels and short stories, we should relabel the beats and
 * call them passages*). The noun table has said *Passage* for a novel and a
 * short story, *Subsection* for an instructional book and *Beat* for a script
 * all along; this is that word, in the writer's language, in the four shapes a
 * label needs, so no label writes *beat* itself.
 */
export interface SubWords {
  /** *Passage*, to open a label. */
  Sub: string;
  /** *passage*, inside a sentence. */
  sub: string;
  Subs: string;
  subs: string;
  /** What it is a piece of: *Chapter*, *chapter*; *Scene* on a script. */
  Unit: string;
  unit: string;
}

export const subWords = (format: ProjectFormat | null | undefined): SubWords => {
  const nouns = nounsFor(format ?? 'screenplay');
  const Sub = t(nouns.sub);
  const Subs = t(nouns.subPlural);
  const Unit = t(nouns.unit);
  return { Sub, sub: Sub.toLowerCase(), Subs, subs: Subs.toLowerCase(), Unit, unit: Unit.toLowerCase() };
};
