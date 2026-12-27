import type { ProjectFile } from './project-file.js';

/**
 * Fingerprints of the Outliner, Research and Sculptor material an adaptation
 * copies (the adaptation spec, Phase 4: *sending later Outliner, Research and
 * Sculptor changes*). One key per research item, and one for the Outliner and
 * Sculptor together, which travel as a pair.
 */

const hash = (value: unknown): string => {
  const text = JSON.stringify(value);
  let h = 5381;
  for (let index = 0; index < text.length; index += 1) h = ((h << 5) + h + text.charCodeAt(index)) | 0;
  return `${text.length}:${(h >>> 0).toString(36)}`;
};

/** A record without its bookkeeping, so saving or touching it is not a change. */
const plain = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(plain);
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, one] of Object.entries(value as Record<string, unknown>)) {
      if (key === 'updatedAt' || key === 'createdAt' || key === 'projectId') continue;
      // Bindings differ between the two files by design: the novel's scenes on one side, the screenplay's on the other.
      if (key === 'boundUnitId' || key === 'boundBeatId' || key === 'boundMarkerId' || key === 'sourceId' || key === 'sourceKind') continue;
      out[key] = plain(one);
    }
    return out;
  }
  return value;
};

export const OUTLINER_KEY = 'outliner';
export const NOT_COPIED = '-';

/** Every piece of material the novel has, by key. */
export const materialKeys = (file: ProjectFile): string[] => [
  ...file.researchItems.filter((item) => !item.deletedAt).map((item) => `research:${item.id}`),
  ...((file.outlines ?? []).length > 0 || (file.boards ?? []).length > 0 ? [OUTLINER_KEY] : []),
];

/** The fingerprint of one piece of material in a file; null when the file has none. */
export const materialFingerprint = (file: ProjectFile, key: string): string | null => {
  if (key === OUTLINER_KEY) {
    if ((file.outlines ?? []).length === 0 && (file.boards ?? []).length === 0) return null;
    return hash(plain({ outlines: file.outlines ?? [], boards: file.boards ?? [] }));
  }
  const id = key.slice('research:'.length);
  const item = file.researchItems.find((one) => (one.id as string) === id && !one.deletedAt);
  return item ? hash(plain(item)) : null;
};

/** The baseline after copying: both sides' fingerprints for each key, `-` where it was not copied. */
export const baselineAfterCopy = (
  novel: ProjectFile,
  screenplay: ProjectFile,
  keys: readonly string[] = materialKeys(novel),
): Record<string, { novel: string; screenplay: string }> => {
  const out: Record<string, { novel: string; screenplay: string }> = {};
  for (const key of keys) {
    const novelPrint = materialFingerprint(novel, key);
    if (!novelPrint) continue;
    out[key] = { novel: novelPrint, screenplay: materialFingerprint(screenplay, key) ?? NOT_COPIED };
  }
  return out;
};
