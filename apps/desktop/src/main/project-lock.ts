import { readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { unlinkSync, readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

/**
 * **One project, open in one place at a time** (addendum 29 §12, from Ken:
 * *if you're working off of a Google Drive and you have multiple copies on
 * different computers … I want to make sure I'm not overwriting on one
 * computer or another the latest version*).
 *
 * A window that opens a project writes a small record beside it — which
 * computer, when it opened, when it last said it was still there — and keeps
 * that last time fresh once a minute while the project stays open. The record
 * lives in the same folder as the project, so a cloud drive carries it to the
 * other computers along with the project itself. Whoever opens the project
 * second finds the record, and opens it read-only with a warning.
 *
 * A record nobody has refreshed for {@link LOCK_STALE_MS} is a computer that
 * went to sleep or crashed rather than one still working, and is no longer
 * honoured; on the same computer, a record whose program has gone is stale at
 * once. The writer can also take a project over by hand, which is how they
 * get past a record left by a computer they know is closed.
 *
 * A cloud drive can be slow to bring the record across, so this is the first
 * of two guards. The second is `saveProject`'s refusal to write over a file
 * that changed since it was read (project-store.ts).
 */

export const LOCK_BEAT_MS = 60_000;
export const LOCK_STALE_MS = 10 * 60_000;

export interface LockRecord {
  v: 1;
  /** This installation (device.ts), never shown. */
  device: string;
  /** The computer's name, for the warning. */
  computer: string;
  /** One window's hold on one project: two windows on one computer differ here. */
  holder: string;
  pid: number;
  openedAt: string;
  beatAt: string;
}

/** Who is asking: this computer, this program, this window's hold. */
export interface LockOwner {
  device: string;
  computer: string;
  holder: string;
  pid: number;
}

/** What a window is told about whoever has the project open. */
export interface ProjectHolder {
  computer: string;
  sameComputer: boolean;
  openedAt: string;
  beatAt: string;
}

export type Claim = { held: true } | { held: false; by: ProjectHolder };

/** `.Book.vcw.open`, beside `Book.vcw`, hidden on a Mac. */
export const lockPathFor = (projectPath: string): string =>
  join(dirname(projectPath), `.${basename(projectPath)}.open`);

const pidAlive = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (cause) {
    // EPERM: there is such a program, it just isn't ours to signal.
    return (cause as NodeJS.ErrnoException).code === 'EPERM';
  }
};

const parse = (text: string): LockRecord | null => {
  try {
    const raw = JSON.parse(text) as Partial<LockRecord>;
    if (raw.v !== 1 || typeof raw.device !== 'string' || typeof raw.holder !== 'string') return null;
    if (typeof raw.beatAt !== 'string' || typeof raw.openedAt !== 'string') return null;
    return {
      v: 1,
      device: raw.device,
      computer: typeof raw.computer === 'string' ? raw.computer : '',
      holder: raw.holder,
      pid: typeof raw.pid === 'number' ? raw.pid : 0,
      openedAt: raw.openedAt,
      beatAt: raw.beatAt,
    };
  } catch {
    return null;
  }
};

const readRecord = async (projectPath: string): Promise<LockRecord | null> => {
  try {
    return parse(await readFile(lockPathFor(projectPath), 'utf8'));
  } catch {
    return null;
  }
};

export const isMine = (record: LockRecord, me: LockOwner): boolean =>
  record.device === me.device && record.holder === me.holder;

/**
 * Whether somebody else's record still stands. On this computer that is
 * whether its program is still running; from another, whether it has said so
 * within the last ten minutes.
 */
export const stillHeld = (
  record: LockRecord,
  me: LockOwner,
  now: number,
  alive: (pid: number) => boolean = pidAlive,
): boolean => {
  if (isMine(record, me)) return false;
  if (record.device === me.device) return record.pid > 0 && alive(record.pid);
  const beat = Date.parse(record.beatAt);
  return Number.isFinite(beat) && now - beat < LOCK_STALE_MS;
};

const holderOf = (record: LockRecord, me: LockOwner): ProjectHolder => ({
  computer: record.computer,
  sameComputer: record.device === me.device,
  openedAt: record.openedAt,
  beatAt: record.beatAt,
});

const write = async (projectPath: string, record: LockRecord): Promise<void> => {
  const path = lockPathFor(projectPath);
  const temporary = `${path}.${process.pid}`;
  await writeFile(temporary, JSON.stringify(record), 'utf8');
  await rename(temporary, path);
};

/**
 * Take the project for this window, unless somebody else has it open.
 * `force` takes it regardless: the writer's word that the other computer is
 * closed. A folder that cannot be written (a read-only share) holds nothing
 * and refuses nothing.
 */
export const claimLock = async (
  projectPath: string,
  me: LockOwner,
  options: { force?: boolean; now?: number; alive?: (pid: number) => boolean } = {},
): Promise<Claim> => {
  const now = options.now ?? Date.now();
  const existing = await readRecord(projectPath);
  if (existing && !options.force && stillHeld(existing, me, now, options.alive)) {
    return { held: false, by: holderOf(existing, me) };
  }
  const stamp = new Date(now).toISOString();
  const openedAt = existing && isMine(existing, me) ? existing.openedAt : stamp;
  try {
    await write(projectPath, { v: 1, ...me, openedAt, beatAt: stamp });
  } catch {
    // Nowhere to say it; the save guard still stands.
  }
  return { held: true };
};

/**
 * The minute's *still here*. Answers who has it instead when another
 * computer took the project over meanwhile — this one slept past ten
 * minutes, or the writer took it over there — so this window stops writing.
 */
export const beatLock = async (
  projectPath: string,
  me: LockOwner,
  now = Date.now(),
): Promise<Claim> => {
  const existing = await readRecord(projectPath);
  if (existing && !isMine(existing, me)) return { held: false, by: holderOf(existing, me) };
  const stamp = new Date(now).toISOString();
  try {
    await write(projectPath, { v: 1, ...me, openedAt: existing?.openedAt ?? stamp, beatAt: stamp });
  } catch {
    // As in claimLock.
  }
  return { held: true };
};

/** Let the project go, if it is still this window's to let go. */
export const releaseLock = async (projectPath: string, me: LockOwner): Promise<void> => {
  const existing = await readRecord(projectPath);
  if (!existing || !isMine(existing, me)) return;
  await unlink(lockPathFor(projectPath)).catch(() => undefined);
};

/** The same, at quit, when there is no time to wait on anything. */
export const releaseLockNow = (projectPath: string, me: LockOwner): void => {
  try {
    const existing = parse(readFileSync(lockPathFor(projectPath), 'utf8'));
    if (existing && isMine(existing, me)) unlinkSync(lockPathFor(projectPath));
  } catch {
    // Gone already, or never written.
  }
};

/** Who has the project open, if anyone other than `me` still does. */
export const heldElsewhere = async (projectPath: string, me: LockOwner, now = Date.now()): Promise<ProjectHolder | null> => {
  const existing = await readRecord(projectPath);
  return existing && stillHeld(existing, me, now) ? holderOf(existing, me) : null;
};
