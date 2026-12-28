import { useCallback, useEffect, useRef, useState } from 'react';
import {
  createProjectFile,
  setWritingLanguage,
  isWritersAct,
  remember,
  suggestedFileName,
  type HistoryStep,
  type ProjectFile,
  type ProjectFormat,
  type SaveKind,
  type SavedTo,
  keepLinked,
  mendStrandedSections,
} from '@vcwriter/domain';
import { writingDefault } from './i18n';
import type { ProjectHolder } from '../preload/index';

/**
 * Open project state plus autosave.
 *
 * Spec §15: autosave must be frequent but non-blocking, and no edit may be lost
 * to a crash. So edits land in memory immediately, a timer flushes them to disk
 * on the project's configured interval, and the main process skips the write
 * entirely when nothing changed. Every Nth flush also writes a snapshot, which
 * is the recovery path §6 asks for.
 */

export type SaveState = 'idle' | 'dirty' | 'saving' | 'saved' | 'error';

/**
 * **Why this window may not write its project** (addendum 29 §12): it is open
 * on another computer or in another window (`held`), or it was saved
 * somewhere else since this window read it (`changed`).
 */
export interface ProjectElsewhere {
  why: 'held' | 'changed';
  heldBy?: ProjectHolder;
}

export interface UseProjectResult {
  path: string | null;
  file: ProjectFile | null;
  saveState: SaveState;
  error: string | null;
  lastSavedAt: string | null;
  createProject(input: { title: string; format: ProjectFormat; author?: string }): Promise<void>;
  /**
   * **A project arriving** (addendum 33 §10, from Ken: *instead of adding it
   * at the end it erased everything I did and all my work is gone*).
   *
   * An import used to be adopted with `replace`, which keeps the **path**:
   * so a second book imported with one open was written into the open
   * project's own file, over a finished story, with no ask, no undo (a
   * different document drops the history) and — in the preview, where
   * `listSnapshots` answers with nothing — no copy anywhere to go back to.
   *
   * *A new project* has to mean one. This flushes what is open and makes a
   * file of its own for the document that arrived, exactly as starting a
   * project does, so the one that was open is saved, closed and still there.
   */
  createFrom(file: ProjectFile): Promise<void>;
  openProject(): Promise<void>;
  openProjectAtPath(path: string): Promise<void>;
  /** Apply a domain mutation; the result is queued for autosave. */
  update(mutate: (current: ProjectFile) => ProjectFile): void;
  /**
   * Back one step, and forward again (addendum 02 §6c). Every act is a pure
   * function of the document, so undo is the document before it rather than a
   * per-act inverse — which is what makes *everything you do* true of an act
   * built tomorrow as much as of one built today.
   */
  undo(): void;
  redo(): void;
  canUndo: boolean;
  canRedo: boolean;
  /** Adopt a whole project wholesale — the result of a sync merge. */
  replace(next: ProjectFile): void;
  /**
   * Adopt a document the main process just wrote to disk — a restored
   * snapshot. Unlike `replace` this is already saved, so it must not be marked
   * dirty: writing it back would only make a second identical snapshot.
   */
  adoptLoaded(loaded: { path: string; file: ProjectFile; contentHash: string }): void;
  saveNow(): Promise<void>;
  /**
   * Write the whole document somewhere else (addendum 29 §1).
   *
   * **This is the one place the two acts differ, and it is one line**: a save
   * as adopts what came back, so the writer carries on in the new file, and a
   * copy does not, so they carry on where they were. Everything else — asking
   * for the place, writing the bytes, remembering the location — is shared, by
   * the host, which is why there is no second code path to drift.
   *
   * Answers what happened rather than nothing, because the only thing worth
   * saying afterwards is *where it went* and only the host knows.
   */
  saveAs(kind: SaveKind): Promise<SavedTo | null>;
  closeProject(): void;
  /** Set while the project is read-only here because of somewhere else (§12). */
  elsewhere: ProjectElsewhere | null;
  /** Whether this window has writing the file has not got. */
  unsaved: boolean;
  /**
   * How many edits a read-only window has refused because the project is open
   * or saved elsewhere (§12): the bar saying why flashes at each, so a keystroke
   * that does nothing points at the reason (from Ken: *I couldn't rename any of
   * the other scenes*).
   */
  refused: number;
  /**
   * Ask again, and start from the file as it is now. `force` takes the
   * project from a computer the writer knows is closed.
   */
  claim(force?: boolean): Promise<void>;
}

/**
 * Open project state plus autosave.
 *
 * `writable` is addendum 32 §8's read-only lapse, and it is **one argument
 * rather than a check at every call site**: every change to the document in
 * this program is a pure function of the document and every one goes through
 * the `update` below, which is the same fact undo rests on (addendum 02 §6c) —
 * so refusing there is total, and an act built tomorrow is refused the day it
 * is written. There are some hundreds of `project.update(…)` in the renderer
 * and not one of them needs to know this exists.
 */
export const useProject = (writable = true): UseProjectResult => {
  const [path, setPath] = useState<string | null>(null);
  const [file, setFile] = useState<ProjectFile | null>(null);
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [error, setError] = useState<string | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [elsewhere, setElsewhereState] = useState<ProjectElsewhere | null>(null);
  const elsewhereRef = useRef<ProjectElsewhere | null>(null);
  const setElsewhere = useCallback((next: ProjectElsewhere | null) => {
    elsewhereRef.current = next;
    setElsewhereState(next);
  }, []);
  // The lapse (§8 of addendum 32) and somebody else having the file (§12 of
  // addendum 29) are both *no*; either is enough.
  const canWrite = writable && !elsewhere;
  const [refused, setRefused] = useState(0);

  // Refs, not state: the autosave timer must read the newest values without
  // being torn down and recreated on every keystroke.
  const fileRef = useRef<ProjectFile | null>(null);
  const pathRef = useRef<string | null>(null);
  const hashRef = useRef<string | undefined>(undefined);
  const dirtyRef = useRef(false);
  const savesSinceSnapshotRef = useRef(0);
  /**
   * Undo and redo (addendum 02 §6c, from Ken). Refs for the same reason the
   * file is one — nothing here may be torn down and rebuilt on a keystroke —
   * with one small piece of state so the menu can grey what cannot be done.
   */
  const pastRef = useRef<HistoryStep[]>([]);
  const futureRef = useRef<ProjectFile[]>([]);
  const [steps, setSteps] = useState({ past: 0, future: 0 });
  const saySteps = useCallback(() => {
    setSteps({ past: pastRef.current.length, future: futureRef.current.length });
  }, []);
  /** A different document has a different history, and never the last one's. */
  const forget = useCallback(() => {
    pastRef.current = [];
    futureRef.current = [];
    setSteps({ past: 0, future: 0 });
  }, []);

  const adopt = useCallback((next: { path: string; file: ProjectFile; contentHash: string; heldBy?: ProjectHolder }) => {
    forget();
    // A section box whose outline row now sits under a subsection becomes
    // what its row is, a subsection or a passage (from Ken, 6 December), and
    // is saved so; anything else opens exactly as it was saved. Not by a
    // window that has the project read-only (§12): the one writing it will.
    const mended = mendStrandedSections(next.file);
    const mending = !next.heldBy && mended !== next.file;
    pathRef.current = next.path;
    fileRef.current = mended;
    hashRef.current = next.contentHash;
    dirtyRef.current = mending;
    savesSinceSnapshotRef.current = 0;
    setElsewhere(next.heldBy ? { why: 'held', heldBy: next.heldBy } : null);
    setPath(next.path);
    setFile(mended);
    setSaveState(mending ? 'dirty' : 'saved');
    setError(null);
  }, [forget, setElsewhere]);

  const flush = useCallback(async (): Promise<void> => {
    const currentPath = pathRef.current;
    const currentFile = fileRef.current;
    if (!currentPath || !currentFile || !dirtyRef.current) return;
    // Never over the copy somebody else is writing (§12). What is here stays
    // in hand, for *Save a copy*.
    if (elsewhereRef.current) return;

    const snapshotEvery = currentFile.settings.snapshotEveryNSaves;
    dirtyRef.current = false;
    setSaveState('saving');

    // The project says where it is saved (from Ken): the place it is being written to, kept in it.
    const placed =
      currentFile.project.savedPath === currentPath ? currentFile : { ...currentFile, project: { ...currentFile.project, savedPath: currentPath } };
    if (placed !== currentFile) {
      fileRef.current = placed;
      setFile(placed);
    }

    const result = await window.vcwriter.saveProject({
      path: currentPath,
      file: placed,
      ...(hashRef.current ? { previousHash: hashRef.current } : {}),
      snapshot: savesSinceSnapshotRef.current + 1 >= snapshotEvery,
    });

    if (!result.ok || !result.data) {
      // Keep the edit pending so the next tick tries again rather than
      // discarding work because one write failed.
      dirtyRef.current = true;
      // Open somewhere else, or saved there since (§12): read-only from here
      // until the writer says otherwise, and nothing is written.
      if (result.code === 'held' || result.code === 'changed') {
        setElsewhere({ why: result.code, ...(result.heldBy ? { heldBy: result.heldBy } : {}) });
        setSaveState('error');
        return;
      }
      setSaveState('error');
      setError(result.error ?? 'Could not save the project');
      return;
    }

    hashRef.current = result.data.contentHash;
    savesSinceSnapshotRef.current =
      savesSinceSnapshotRef.current + 1 >= snapshotEvery ? 0 : savesSinceSnapshotRef.current + 1;
    if (result.data.written) setLastSavedAt(new Date().toISOString());
    setSaveState('saved');
    setError(null);
  }, []);

  /**
   * Save as, and save a copy (addendum 29 §1).
   *
   * **What is written is the document in hand**, not the one on disk, which is
   * `printing.ts`'s rule arriving at the file: the writer presses this having
   * just typed something, and a copy that silently predated their last
   * sentence would be the one failure this feature exists to prevent. The
   * pending flush is left alone rather than awaited — the host is handed the
   * live document, so the two cannot disagree and there is nothing to wait for.
   *
   * **Adopting is the whole difference.** On a save-as the new file becomes the
   * one being written to, so its hash and path replace what was held; on a copy
   * nothing local changes at all, because the writer never left.
   */
  const saveAs = useCallback(async (kind: SaveKind): Promise<SavedTo | null> => {
    const currentFile = fileRef.current;
    if (!currentFile) return null;

    const result = await window.vcwriter.saveProjectAs({
      kind,
      file: currentFile,
      // Its own folder, whichever window asks (from Ken: Save As opened in
      // another book's folder).
      ...(pathRef.current ? { fromPath: pathRef.current } : {}),
      suggestedName: suggestedFileName(currentFile.project.title, kind),
    });

    // A dismissed dialog is not a failure and must not paint one: the writer
    // changed their mind, and saying *could not save* would read as a fault.
    if (!result.ok || !result.data) {
      if (result.error && !/cancel/i.test(result.error)) setError(result.error);
      return null;
    }

    if (kind === 'as') {
      // A new name typed in the dialog is the project's now (main renamed it
      // in what it wrote): the title bar and everything else say it too.
      const written = result.data.file as ProjectFile | undefined;
      // The new name, if one was typed, and the new place: both are the project's now.
      const moved = {
        ...currentFile,
        project: { ...currentFile.project, title: written?.project.title ?? currentFile.project.title, savedPath: result.data.path },
      };
      fileRef.current = moved;
      setFile(moved);
      // The history is this document's and comes with it — unlike `adopt`,
      // which is for arriving at a *different* document (§6c's dropped
      // histories). The same book in a new file is the same book.
      pathRef.current = result.data.path;
      hashRef.current = result.data.contentHash;
      dirtyRef.current = false;
      // A file of its own, which nobody else has open (§12).
      setElsewhere(null);
      setPath(result.data.path);
      setSaveState('saved');
      setLastSavedAt(new Date().toISOString());
    }

    setError(null);
    return { kind, path: result.data.path, working: kind === 'as', ...(result.data.where ? { where: result.data.where } : {}) };
  }, [setElsewhere]);

  useEffect(() => {
    const interval = file?.settings.autosaveIntervalMs ?? 5000;
    const timer = window.setInterval(() => {
      void flush();
    }, interval);
    return () => window.clearInterval(timer);
  }, [file?.settings.autosaveIntervalMs, flush]);

  // A close or reload must not strand the last few seconds of writing.
  useEffect(() => {
    const handler = () => {
      void flush();
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [flush]);

  const runOpen = useCallback(
    async (
      operation: Promise<{
        ok: boolean;
        data?: { path: string; file: ProjectFile; contentHash: string };
        error?: string;
      }>,
    ) => {
      await flush();
      const result = await operation;
      if (!result.ok || !result.data) {
        if (result.error && !/cancelled/i.test(result.error)) setError(result.error);
        return;
      }
      adopt(result.data);
    },
    [adopt, flush],
  );

  const createProject = useCallback(
    async (input: { title: string; format: ProjectFormat; author?: string }) => {
      // Written in the language VC Writer is in (addendum 49 §9); the Edit
      // Check's Rules say otherwise for a book in another.
      const made = setWritingLanguage(createProjectFile(input), writingDefault());
      await runOpen(window.vcwriter.createProject({ ...input, file: made }));
    },
    [runOpen],
  );

  const createFrom = useCallback(
    async (next: ProjectFile) => {
      await runOpen(
        window.vcwriter.createProject({
          title: next.project.title,
          format: next.project.format,
          author: next.project.author,
          file: next,
        }),
      );
    },
    [runOpen],
  );

  const openProject = useCallback(async () => {
    await runOpen(window.vcwriter.openProject());
  }, [runOpen]);

  const openProjectAtPath = useCallback(
    async (target: string) => {
      await runOpen(window.vcwriter.openProjectAtPath(target));
    },
    [runOpen],
  );

  const update = useCallback((mutate: (current: ProjectFile) => ProjectFile) => {
    const current = fileRef.current;
    if (!current) return;
    // A read-only copy (addendum 32 §8). The mutation is not run at all, so
    // nothing is computed and thrown away, and **what is already written stays
    // pending**: the flush above is deliberately not guarded, because losing
    // the last few seconds of somebody's writing to a webhook that arrived
    // mid-sentence is the one thing this feature must never do.
    if (!canWrite) {
      if (elsewhereRef.current) setRefused((count) => count + 1);
      return;
    }
    // In a Writers Room the bridge puts this writer's name on whatever they
    // have just made (addendum 07 §6). Everywhere else there is no such method
    // and this line does nothing, which is the right answer for a script with
    // one author.
    // The outline and the track are kept in one order whichever moved
    // (from Ken: *they're definitely linked*).
    const edited = keepLinked(current, mutate(current));
    const next = window.vcwriter.signWork?.(edited) ?? edited;
    // What the writer did is what they can take back (§6c). The clock's
    // once-a-minute tick is not one of those, and must not drop a step into
    // the middle of a paragraph or throw the redo stack away while they type.
    if (isWritersAct(current, next)) {
      pastRef.current = remember(pastRef.current, current, next, Date.now());
      futureRef.current = [];
      saySteps();
    }
    fileRef.current = next;
    dirtyRef.current = true;
    setFile(next);
    setSaveState('dirty');
  }, [saySteps, canWrite]);

  /**
   * Back one step, and forward again (§6c).
   *
   * Every act in this program is a pure function of the document, so the step
   * before one **is** the document before it — there is no inverse to write
   * per act, and a module built tomorrow is undoable the day it is written.
   * Going back is marked dirty like any other change, because the document on
   * disk should be the one on the screen.
   */
  const step = useCallback(
    (from: 'past' | 'future') => {
      const current = fileRef.current;
      if (!current) return;
      // Nothing can be changed, so there is nothing to take back (§8).
      if (!canWrite) return;
      if (from === 'past') {
        const last = pastRef.current[pastRef.current.length - 1];
        if (!last) return;
        pastRef.current = pastRef.current.slice(0, -1);
        futureRef.current = [...futureRef.current, current];
        fileRef.current = last.file;
        setFile(last.file);
      } else {
        const next = futureRef.current[futureRef.current.length - 1];
        if (!next) return;
        futureRef.current = futureRef.current.slice(0, -1);
        pastRef.current = [...pastRef.current, { file: current, at: Date.now() }];
        fileRef.current = next;
        setFile(next);
      }
      dirtyRef.current = true;
      setSaveState('dirty');
      saySteps();
    },
    [saySteps, canWrite],
  );
  const undo = useCallback(() => step('past'), [step]);
  const redo = useCallback(() => step('future'), [step]);

  /**
   * Adopt a merged project after a sync. It is marked dirty so the next flush
   * writes the merge to disk — the file on this machine and the copy in the
   * cloud should not disagree once the writer has been told they agree.
   */
  const replace = useCallback(
    (next: ProjectFile) => {
      // A merge from the cloud is not this writer's act, and taking it back
      // would resurrect a document the other side has moved past — so the
      // history starts again here rather than offering to undo somebody else.
      forget();
      fileRef.current = next;
      dirtyRef.current = true;
      setFile(next);
      setSaveState('dirty');
    },
    [forget],
  );

  const adoptLoaded = useCallback(
    (loaded: { path: string; file: ProjectFile; contentHash: string }) => {
      adopt(loaded);
    },
    [adopt],
  );

  /** Another computer took the project over while it was open here (§12). */
  useEffect(
    () =>
      window.vcwriter.onProjectLost?.((lost) => {
        if (lost.path === pathRef.current) setElsewhere({ why: 'held', heldBy: lost.heldBy });
      }),
    [setElsewhere],
  );

  const claim = useCallback(
    async (force = false) => {
      const target = pathRef.current;
      if (!target || !window.vcwriter.claimProject) return;
      const result = await window.vcwriter.claimProject({ path: target, force });
      if (!result.ok || !result.data) {
        setError(result.error ?? 'Could not open the project');
        return;
      }
      // Still open elsewhere: the latest is shown read-only, unless this
      // window has writing of its own to keep for *Save a copy*.
      if (result.data.heldBy && dirtyRef.current) {
        setElsewhere({ why: 'held', heldBy: result.data.heldBy });
        return;
      }
      adopt(result.data);
    },
    [adopt, setElsewhere],
  );

  const closeProject = useCallback(() => {
    void flush().then(() => {
      void window.vcwriter.releaseProject?.();
      setElsewhere(null);
      forget();
      pathRef.current = null;
      fileRef.current = null;
      hashRef.current = undefined;
      setPath(null);
      setFile(null);
      setSaveState('idle');
    });
  }, [flush, forget, setElsewhere]);

  return {
    path,
    file,
    saveState,
    error,
    lastSavedAt,
    createProject,
    openProject,
    openProjectAtPath,
    update,
    undo,
    redo,
    canUndo: canWrite && steps.past > 0,
    canRedo: canWrite && steps.future > 0,
    createFrom,
    replace,
    adoptLoaded,
    saveNow: flush,
    saveAs,
    closeProject,
    elsewhere,
    unsaved: saveState === 'dirty' || saveState === 'error',
    refused,
    claim,
  };
};
