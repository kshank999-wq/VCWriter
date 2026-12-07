import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createProjectFile } from '@vcwriter/domain';
import {
  LOCK_STALE_MS,
  beatLock,
  claimLock,
  heldElsewhere,
  lockPathFor,
  releaseLock,
  type LockOwner,
} from '../project-lock';
import { ProjectChangedError, loadProject, saveProject } from '../project-store';

/**
 * Addendum 29 §12, from Ken: the same project on a Google Drive, open on two
 * computers — the second opens it read-only and is told so, and neither saves
 * over the other's latest work.
 */
const project = async () => join(await mkdtemp(join(tmpdir(), 'vcwriter-lock-')), 'Book.vcw');
const office: LockOwner = { device: 'office', computer: 'OFFICE-PC', holder: 'w1', pid: 101 };
const laptop: LockOwner = { device: 'laptop', computer: 'MacBook', holder: 'w9', pid: 202 };
const T = Date.parse('2026-12-07T10:00:00Z');

describe('one project, open in one place', () => {
  it('lets the first computer have it and tells the second who does', async () => {
    const path = await project();
    expect(await claimLock(path, office, { now: T })).toEqual({ held: true });
    const second = await claimLock(path, laptop, { now: T + 60_000 });
    expect(second).toEqual({
      held: false,
      by: { computer: 'OFFICE-PC', sameComputer: false, openedAt: new Date(T).toISOString(), beatAt: new Date(T).toISOString() },
    });
    expect(lockPathFor(path)).toMatch(/\.Book\.vcw\.open$/);
  });

  it('stops honouring a computer that has not said it is there for ten minutes', async () => {
    const path = await project();
    await claimLock(path, office, { now: T });
    expect((await claimLock(path, laptop, { now: T + LOCK_STALE_MS - 1000 })).held).toBe(false);
    expect((await claimLock(path, laptop, { now: T + LOCK_STALE_MS + 1000 })).held).toBe(true);
  });

  it('keeps it while the minute’s beat goes on, and lets it go on closing', async () => {
    const path = await project();
    await claimLock(path, office, { now: T });
    expect(await beatLock(path, office, T + 9 * 60_000)).toEqual({ held: true });
    expect((await claimLock(path, laptop, { now: T + 15 * 60_000 })).held).toBe(false);
    await releaseLock(path, office);
    expect(await claimLock(path, laptop, { now: T + 15 * 60_000 })).toEqual({ held: true });
  });

  it('is taken over by hand, and the first computer finds out on its next beat or save', async () => {
    const path = await project();
    await claimLock(path, office, { now: T });
    expect(await claimLock(path, laptop, { now: T + 1000, force: true })).toEqual({ held: true });
    const beat = await beatLock(path, office, T + 60_000);
    expect(beat.held).toBe(false);
    expect(await heldElsewhere(path, office, T + 60_000)).toMatchObject({ computer: 'MacBook' });
    // And it does not let go of what is no longer its own.
    await releaseLock(path, office);
    expect(JSON.parse(await readFile(lockPathFor(path), 'utf8')).computer).toBe('MacBook');
  });

  it('on one computer, honours another window only while its program runs', async () => {
    const path = await project();
    const window1 = { ...office, holder: 'a' };
    const window2 = { ...office, holder: 'b' };
    await claimLock(path, window1, { now: T });
    const running = await claimLock(path, window2, { now: T, alive: () => true });
    expect(running).toMatchObject({ held: false, by: { sameComputer: true } });
    expect(await claimLock(path, window2, { now: T, alive: () => false })).toEqual({ held: true });
  });

  it('reads a damaged record as nobody', async () => {
    const path = await project();
    await writeFile(lockPathFor(path), 'not json', 'utf8');
    expect(await claimLock(path, laptop, { now: T })).toEqual({ held: true });
  });
});

describe('never over a later save from somewhere else', () => {
  it('refuses a guarded save when the file changed since this window read it', async () => {
    const path = await project();
    await saveProject(path, createProjectFile({ title: 'Villains', format: 'instructional' }));
    const here = await loadProject(path);
    // The laptop saves through the drive meanwhile.
    await saveProject(path, createProjectFile({ title: 'Villains, the laptop’s', format: 'instructional' }));

    const mine = { ...here.file, project: { ...here.file.project, title: 'Villains, the office’s' } };
    await expect(saveProject(path, mine, { previousHash: here.contentHash, guard: true })).rejects.toBeInstanceOf(
      ProjectChangedError,
    );
    expect((await loadProject(path)).file.project.title).toBe('Villains, the laptop’s');
  });

  it('saves as usual when nothing else wrote it', async () => {
    const path = await project();
    const first = await saveProject(path, createProjectFile({ title: 'Villains', format: 'instructional' }));
    const here = await loadProject(path);
    const next = { ...here.file, project: { ...here.file.project, title: 'Villains II' } };
    const second = await saveProject(path, next, { previousHash: first.contentHash, guard: true });
    expect(second.written).toBe(true);
    const third = await saveProject(path, { ...next, project: { ...next.project, title: 'Villains III' } }, {
      previousHash: second.contentHash,
      guard: true,
    });
    expect(third.written).toBe(true);
  });
});
