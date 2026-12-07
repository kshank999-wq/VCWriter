import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import {
  PROJECT_FORMAT_VERSION,
  ProjectFormatError,
  parseProjectFile,
  RECOVERY_REASONS,
  serializeProjectFile,
  snapshotsToDrop,
  type ProjectFile,
  type RecoveryReason,
} from '@vcwriter/domain';
import { t } from './i18n';

/**
 * Project persistence on disk.
 *
 * Spec §15 is absolute: no manuscript data loss on crash, update, connectivity
 * interruption or sync conflict. Three habits deliver that here.
 *
 *  1. Every save is atomic — write a sibling temp file, fsync-by-rename over
 *     the original. A crash mid-write leaves the previous good file intact
 *     rather than a truncated one.
 *  2. Rolling snapshots live beside the project, so a bad edit or a failed
 *     format migration is recoverable (§6, §14).
 *  3. Content hashing means an autosave that changed nothing writes nothing.
 *
 * The file itself is the platform-neutral document from @vcwriter/domain, which
 * is what makes a project written on Windows open on macOS (§3.1).
 */

export const PROJECT_EXTENSION = 'vcw';

const SNAPSHOT_DIR = '.vcwriter-snapshots';
const MAX_SNAPSHOTS = 30;
const MAX_PRE_SYNC_SNAPSHOTS = 10;

export interface LoadedProject {
  path: string;
  file: ProjectFile;
  /** Hash of the bytes on disk, so an unchanged autosave is a no-op. */
  contentHash: string;
}

/** The domain's word for it, so the two hosts share one vocabulary (§12). */
export type SnapshotReason = RecoveryReason;

export interface SnapshotSummary {
  id: string;
  path: string;
  createdAt: string;
  sizeBytes: number;
  /** Why this recovery point exists, so the writer can find the right one. */
  reason: SnapshotReason;
}

const reasonOf = (name: string): SnapshotReason =>
  RECOVERY_REASONS.find((reason) => name.includes(`.${reason}.`)) ?? 'manual';

/** The stamp a snapshot's name opens with, back as the time it was taken. */
const stampOf = (name: string): string => name.split('.')[0] ?? name;

export const hash = (contents: string): string => createHash('sha256').update(contents).digest('hex');

const snapshotDirFor = (projectPath: string): string =>
  join(dirname(projectPath), SNAPSHOT_DIR, basename(projectPath, `.${PROJECT_EXTENSION}`));

export const loadProject = async (path: string): Promise<LoadedProject> => {
  const contents = await readFile(path, 'utf8');
  let raw: unknown;
  try {
    raw = JSON.parse(contents);
  } catch (cause) {
    throw new ProjectFormatError(t('{file} is not a valid VC Writer project file', { file: basename(path) }), cause);
  }

  const declaredVersion = (raw as { formatVersion?: number })?.formatVersion;
  // Take a recovery point before an upgrade rewrites anything (§14).
  if (typeof declaredVersion === 'number' && declaredVersion < PROJECT_FORMAT_VERSION) {
    await writeSnapshot(path, contents, 'pre_migration');
  }

  const file = parseProjectFile(raw);
  return { path, file, contentHash: hash(contents) };
};

export interface SaveResult {
  path: string;
  contentHash: string;
  /** False when the content was byte-identical and nothing was written. */
  written: boolean;
}

/**
 * The file on disk is not the one this window read or last wrote (addendum 29
 * §12): another computer saved it, through a cloud drive, while this one had
 * it open. Writing now would put this window's copy over that later work.
 */
export class ProjectChangedError extends Error {
  readonly code = 'changed' as const;
  constructor(path: string) {
    super(t('{file} was changed somewhere else since it was opened here', { file: basename(path) }));
  }
}

export const saveProject = async (
  path: string,
  file: ProjectFile,
  options: { previousHash?: string; snapshot?: boolean; guard?: boolean } = {},
): Promise<SaveResult> => {
  const contents = serializeProjectFile(file);
  const contentHash = hash(contents);
  if (options.previousHash === contentHash) {
    return { path, contentHash, written: false };
  }

  // Never over somebody else's later work. A file that has gone is not
  // guarded: writing it back is how work survives a folder being tidied.
  if (options.guard && options.previousHash) {
    const onDisk = await readFile(path, 'utf8').catch(() => null);
    if (onDisk !== null && hash(onDisk) !== options.previousHash) throw new ProjectChangedError(path);
  }

  await mkdir(dirname(path), { recursive: true });

  // Atomic replace: a crash between these two steps leaves the old file whole.
  const temporaryPath = `${path}.saving-${process.pid}`;
  await writeFile(temporaryPath, contents, 'utf8');
  await rename(temporaryPath, path);

  if (options.snapshot) {
    await writeSnapshot(path, contents, 'autosave');
  }

  return { path, contentHash, written: true };
};

export const writeSnapshot = async (
  projectPath: string,
  contents: string,
  reason: SnapshotReason,
): Promise<string> => {
  const directory = snapshotDirFor(projectPath);
  await mkdir(directory, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const snapshotPath = join(directory, `${stamp}.${reason}.${PROJECT_EXTENSION}`);
  await writeFile(snapshotPath, contents, 'utf8');
  await pruneSnapshots(directory);
  return snapshotPath;
};

/**
 * **Which points go is the domain's rule** (addendum 33 §12). It was written
 * out here while there was one host keeping recovery points; the browser
 * preview keeps them too now, and *what may be thrown away* is the one part
 * of this whose mistakes show up only when somebody needs the copy that is
 * no longer there — so both hosts ask `snapshotsToDrop` and neither holds a
 * second answer. The reasons that are the only copy of a document are
 * `IRREPLACEABLE` there, which is where that rule now lives.
 *
 * A disk has no quota to keep under, so no budget is passed.
 */
const pruneSnapshots = async (directory: string): Promise<void> => {
  const entries = (await readdir(directory)).filter((name) => name.endsWith(`.${PROJECT_EXTENSION}`));
  const going = snapshotsToDrop(
    entries.map((name) => ({ id: name, createdAt: stampOf(name), reason: reasonOf(name), sizeBytes: 0 })),
    { keep: MAX_SNAPSHOTS, keepPreSync: MAX_PRE_SYNC_SNAPSHOTS },
  );
  for (const name of going) await unlink(join(directory, name)).catch(() => undefined);
};

export const listSnapshots = async (projectPath: string): Promise<SnapshotSummary[]> => {
  const directory = snapshotDirFor(projectPath);
  let entries: string[];
  try {
    entries = await readdir(directory);
  } catch {
    return [];
  }

  const summaries = await Promise.all(
    entries
      .filter((name) => name.endsWith(`.${PROJECT_EXTENSION}`))
      .map(async (name) => {
        const path = join(directory, name);
        const info = await stat(path);
        return {
          id: name,
          path,
          createdAt: info.mtime.toISOString(),
          sizeBytes: info.size,
          reason: reasonOf(name),
        };
      }),
  );

  return summaries.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
};

/**
 * Restore a snapshot over the live project. The current file is snapshotted
 * first, so restoring is itself undoable (§19: reversible, never destructive).
 */
export const restoreSnapshot = async (projectPath: string, snapshotId: string): Promise<LoadedProject> => {
  const snapshotPath = join(snapshotDirFor(projectPath), snapshotId);
  const contents = await readFile(snapshotPath, 'utf8');
  const file = parseProjectFile(JSON.parse(contents));

  const current = await readFile(projectPath, 'utf8').catch(() => null);
  if (current) await writeSnapshot(projectPath, current, 'manual');

  await saveProject(projectPath, file);
  return loadProject(projectPath);
};
