import { app, BrowserWindow as Windows, dialog, ipcMain, shell, webContents as allWebContents, type BrowserWindow, type WebContents } from 'electron';
import { randomUUID } from 'node:crypto';
import { basename, dirname, extname, join } from 'node:path';
import { mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import {
  copyTitle,
  createProjectFile,
  freeName,
  parseProjectFile,
  projectsNewestFirst,
  suggestedFileName,
  type ProjectFolder,
  type CaptureItem,
  type PhoneProjectName,
  type DeskStanding,
  type SaveKind,
  type LearningAidKind,
  type LearningSuggestion,
  type PrintOptions,
  type ProjectEntry,
  type SceneVerdict,
  type ProjectFile,
  type ProjectFormat,
  type DeepCheckAnswer,
  type DeepCheckInput,
  type AdaptationPartsInput,
  type AdaptationPartsAnswer,
  type EditCreditStanding,
} from '@vcwriter/domain';
import { exportProjectPdf, printProject, type PrintKind } from './export-pdf';
import { applyApplicationMenu, commandSender, type MenuSpec, type RoleLabels } from './menu';
import {
  accessToken,
  accountStatus,
  activateLicense,
  listCaptures,
  listPhoneNotes,
  listArchivedNotes,
  deleteCaptures,
  listDeletedNotes,
  restoreDeletedNotes,
  removeDeletedNotes,
  requestLearningAid,
  requestSceneReview,
  sendOneSheet,
  requestSignInCode,
  resolveCapture,
  learningAidStatus,
  noteCategoriesStatus,
  requestNoteCategories,
  sceneReviewStatus,
  requestDeepCheck,
  requestAdaptationParts,
  editCreditStanding,
  signOut,
  syncProject,
  roomStanding,
  contributeToRoom,
  fetchRoomMaster,
  verifySignInCode,
  type AccountStatus,
  type ActivationResult,
  type SceneReviewAvailability,
  type SyncOutcome,
  type DeletedNote,
} from './cloud';
import { deviceFingerprint, deviceName, devicePlatform } from './device';
import { licenseStanding, noteActivated, thisComputerActivated } from './license-check';
import {
  checkForUpdate,
  downloadUpdate,
  installUpdate,
  openUpdateInstaller,
  setAutomaticUpdates,
  showUpdateLog,
  updateState,
  type DownloadedUpdate,
  type UpdateState,
  type UpdateStatus,
} from './updater';
import { feedbackContext, sendFeedback } from './feedback';
import { mainLanguage, setMainLanguage } from './i18n';
import { downloadPack, installedPack, installedPacks, installPackFile, packCatalog, removePack } from './language-packs';
import { reportError, reportingSettings, setReportingEnabled } from './reporting';
import { kindlePreviewerStatus, openInKindlePreviewer } from './kindle-previewer';
import {
  PROJECT_EXTENSION,
  hash as hashOfContents,
  writeSnapshot,
  listSnapshots,
  loadProject,
  restoreSnapshot,
  saveProject,
  ProjectChangedError,
  type LoadedProject,
  type SnapshotSummary,
} from './project-store';
import {
  LOCK_BEAT_MS,
  beatLock,
  claimLock,
  heldElsewhere,
  releaseLock,
  releaseLockNow,
  type LockOwner,
  type ProjectHolder,
} from './project-lock';
import { t } from './i18n';

/**
 * The main-process half of the desktop API.
 *
 * All file system access lives here. The renderer never touches disk directly;
 * it asks through a narrow, typed channel list exposed by the preload script,
 * which is what lets the window run with context isolation on and node
 * integration off.
 */

export interface OpenResult {
  path: string;
  file: ProjectFile;
  contentHash: string;
  /** Open somewhere else already: this window has it read-only (addendum 29 §12). */
  heldBy?: ProjectHolder;
}

export interface DesktopApiResult<T> {
  ok: boolean;
  data?: T;
  error?: string;
  /** Why a save was refused (addendum 29 §12): open elsewhere, or changed since. */
  code?: 'held' | 'changed';
  heldBy?: ProjectHolder;
}

const RECENTS_LIMIT = 10;
const recentsPath = () => join(app.getPath('userData'), 'recent-projects.json');
const homePath = () => join(app.getPath('userData'), 'projects-folder.json');

/**
 * Where new projects go on this machine (addendum 34).
 *
 * **A fact about the computer rather than about the document**, so it lives
 * beside the recents in `userData` and never in a project file: a book opened
 * on a second machine must not drag the first machine's folders with it.
 *
 * The default is what the program used before anybody could choose, so a
 * machine that has never been asked behaves exactly as it did.
 */
const defaultHome = () => join(app.getPath('documents'), 'VC Writer');

const readHome = async (): Promise<string> => {
  try {
    const parsed: unknown = JSON.parse(await readFile(homePath(), 'utf8'));
    const folder = (parsed as { folder?: unknown })?.folder;
    return typeof folder === 'string' && folder.trim().length > 0 ? folder : defaultHome();
  } catch {
    return defaultHome();
  }
};

/**
 * **Remembered by being used.** Creating a project somewhere and saving one
 * somewhere both say where this writer keeps their work; *opening* one does
 * not, because a colleague's file read out of Downloads must not move where
 * your own books are written.
 */
const rememberHome = async (folder: string, chosen = false): Promise<void> => {
  // **A folder chosen on purpose stays chosen** (addendum 34 §9, from Ken:
  // *in the preferences, you can set a default path so you have all your
  // projects, no matter where you are*). Saving one file somewhere else does
  // not move a folder the writer set; it only moves one the program guessed.
  if (!chosen) {
    try {
      const was = JSON.parse(await readFile(homePath(), 'utf8')) as { chosen?: unknown };
      if (was?.chosen === true) return;
    } catch {
      // Nothing remembered yet: this is the first guess.
    }
  }
  await writeFile(homePath(), JSON.stringify({ folder, chosen }), 'utf8').catch(() => undefined);
};

/**
 * **The project each window has open, so its save dialogs open beside it**
 * (from Ken: *each project, when it saves, I want it to be associated with
 * that location, because I hate having to search… so you don't accidentally
 * save it in another file that you open*).
 *
 * Set whenever a window creates, opens, saves or saves-as a project (a copy
 * leaves the writer in the original, so it does not move it); read by Save
 * As, Save a copy and every export, which open in that project's folder
 * rather than wherever anything was last saved. A window with no project of
 * its own — a section popped out — uses the last one any window had.
 */
const projectOf = new Map<number, string>();
let lastProject: string | null = null;
const holdProject = (senderId: number, path: string): void => {
  projectOf.set(senderId, path);
  lastProject = path;
};
/**
 * **Which window has which project open for writing** (addendum 29 §12). One
 * hold per window, on the project it has open; opening another lets the first
 * go. A window that found the project open elsewhere holds nothing.
 */
const holds = new Map<number, { path: string; me: LockOwner }>();
const watched = new Set<number>();
const ownerFor = async (senderId: number): Promise<LockOwner> => ({
  device: await deviceFingerprint(),
  computer: deviceName(),
  holder: `${senderId}-${randomUUID()}`,
  pid: process.pid,
});
const letGo = async (senderId: number): Promise<void> => {
  const hold = holds.get(senderId);
  holds.delete(senderId);
  if (hold) await releaseLock(hold.path, hold.me);
};
/** Take the project for this window; who has it instead, when somebody does. */
const takeProject = async (sender: WebContents, path: string, force = false): Promise<ProjectHolder | null> => {
  const current = holds.get(sender.id);
  if (current && current.path !== path) await letGo(sender.id);
  const me = current?.path === path ? current.me : await ownerFor(sender.id);
  const claim = await claimLock(path, me, { force });
  if (!claim.held) {
    holds.delete(sender.id);
    return claim.by;
  }
  holds.set(sender.id, { path, me });
  if (!watched.has(sender.id)) {
    watched.add(sender.id);
    const id = sender.id;
    sender.once('destroyed', () => {
      watched.delete(id);
      void letGo(id);
    });
  }
  return null;
};
let beating: ReturnType<typeof setInterval> | null = null;
/**
 * The minute's *still here* for every project open here, and the word to a
 * window whose project another computer has since taken: it stops writing.
 */
const keepHolds = (): void => {
  if (beating) return;
  beating = setInterval(() => {
    for (const [id, hold] of [...holds]) {
      void beatLock(hold.path, hold.me).then((claim) => {
        if (claim.held || holds.get(id) !== hold) return;
        holds.delete(id);
        allWebContents.fromId(id)?.send('project:lost', { path: hold.path, heldBy: claim.by });
      });
    }
  }, LOCK_BEAT_MS);
  beating.unref?.();
  app.on('will-quit', () => {
    for (const hold of holds.values()) releaseLockNow(hold.path, hold.me);
    holds.clear();
  });
};
const heldMessage = (by: ProjectHolder): string =>
  by.sameComputer
    ? t('This project is open in another VC Writer window on this computer.')
    : t('This project is open on {computer}.', { computer: by.computer || t('another computer') });

const projectFolder = async (senderId: number): Promise<string> => {
  const path = projectOf.get(senderId) ?? lastProject;
  return path ? dirname(path) : readHome();
};

/** One project found in the projects folder (addendum 34 §9). */
interface FolderProject {
  path: string;
  title: string;
  format: string | null;
  modifiedAt: string;
}

/**
 * The project's title and format, read from the head of its file rather than
 * the whole of it: the project record is written near the start, and a folder
 * of forty books is not forty whole parses.
 */
const headOf = async (path: string): Promise<{ title: string; format: string | null }> => {
  const { open } = await import('node:fs/promises');
  const handle = await open(path, 'r');
  try {
    const buffer = Buffer.alloc(32 * 1024);
    const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0);
    const head = buffer.subarray(0, bytesRead).toString('utf8');
    const project = head.slice(Math.max(0, head.indexOf('"project"')));
    const title = /"title"\s*:\s*"((?:[^"\\]|\\.)*)"/.exec(project)?.[1];
    const format = /"format"\s*:\s*"([a-z_]+)"/.exec(project)?.[1] ?? null;
    return { title: title ? (JSON.parse(`"${title}"`) as string) : '', format };
  } finally {
    await handle.close();
  }
};

/**
 * **Every project in the projects folder** (addendum 34 §9). Recents are this
 * machine's memory; the folder is shared. Pointed at the same cloud-drive
 * folder, every computer lists every project in it, whichever one made it.
 * The folder itself and the folders directly in it are read, newest first.
 * A cloud drive's placeholder for a file not yet downloaded (iCloud's
 * `.Name.vcw.icloud`) is counted, not listed: it cannot be opened until the
 * drive brings it down.
 */
const projectsInFolder = async (): Promise<{ folder: string; projects: FolderProject[]; notDownloaded: number }> => {
  const folder = await readHome();
  const found: FolderProject[] = [];
  let notDownloaded = 0;
  const ending = `.${PROJECT_EXTENSION}`;
  const look = async (dir: string, depth: number) => {
    const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
    for (const entry of entries) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (depth === 0 && !entry.name.startsWith('.')) await look(full, 1);
        continue;
      }
      if (entry.name.startsWith('.') && entry.name.endsWith(`${ending}.icloud`)) {
        notDownloaded += 1;
        continue;
      }
      if (!entry.name.endsWith(ending) || entry.name.startsWith('.')) continue;
      try {
        const [info, head] = await Promise.all([stat(full), headOf(full)]);
        found.push({
          path: full,
          title: head.title || entry.name.slice(0, -ending.length),
          format: head.format,
          modifiedAt: info.mtime.toISOString(),
        });
      } catch {
        // A file that cannot be read is skipped, not fatal to the list.
      }
    }
  };
  await look(folder, 0);
  found.sort((a, b) => b.modifiedAt.localeCompare(a.modifiedAt));
  return { folder, projects: found.slice(0, 200), notDownloaded };
};

/**
 * What the machine remembers about a project it has seen.
 *
 * The title is kept beside the path deliberately. A list somebody deletes from
 * has to say what each project *is*, and opening ten whole project files to
 * read ten titles is a slow answer to a question the machine already knew.
 */
interface RecentProject {
  path: string;
  title: string;
}

/** Reads both shapes: the old file was an array of paths and may still be. */
const readRecentRecords = async (): Promise<RecentProject[]> => {
  try {
    const parsed: unknown = JSON.parse(await readFile(recentsPath(), 'utf8'));
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((entry): RecentProject[] => {
      if (typeof entry === 'string') return [{ path: entry, title: '' }];
      if (entry && typeof entry === 'object' && typeof (entry as RecentProject).path === 'string') {
        const record = entry as RecentProject;
        return [{ path: record.path, title: typeof record.title === 'string' ? record.title : '' }];
      }
      return [];
    });
  } catch {
    return [];
  }
};

const readRecents = async (): Promise<string[]> => (await readRecentRecords()).map((record) => record.path);

const writeRecents = async (records: RecentProject[]): Promise<void> => {
  await writeFile(recentsPath(), JSON.stringify(records), 'utf8').catch(() => undefined);
};

const rememberRecent = async (path: string, title = ''): Promise<void> => {
  const records = await readRecentRecords();
  const kept = records.filter((record) => record.path !== path);
  // A remembered title is not lost by an operation that did not carry one.
  const known = records.find((record) => record.path === path)?.title ?? '';
  await writeRecents([{ path, title: title.trim() || known }, ...kept].slice(0, RECENTS_LIMIT));
  app.addRecentDocument(path);
};

const forgetRecent = async (path: string): Promise<void> => {
  const records = await readRecentRecords();
  await writeRecents(records.filter((record) => record.path !== path));
};

/**
 * Every project this machine has, as the list a writer chooses from (spec §4).
 *
 * A file that has been moved or deleted outside the application is **kept in
 * the list and marked missing** rather than quietly dropped: the row is the
 * only way left to take it off, and a list that tidied itself would leave a
 * writer wondering whether they imagined the project.
 */
const listProjects = async (): Promise<ProjectEntry[]> => {
  const records = await readRecentRecords();
  const entries = await Promise.all(
    records.map(async (record): Promise<ProjectEntry> => {
      try {
        const info = await stat(record.path);
        return {
          path: record.path,
          title: record.title,
          savedAt: info.mtime.toISOString(),
          sizeBytes: info.size,
          missing: false,
        };
      } catch {
        return { path: record.path, title: record.title, savedAt: null, sizeBytes: null, missing: true };
      }
    }),
  );
  return projectsNewestFirst(entries);
};

const ok = <T>(data: T): DesktopApiResult<T> => ({ ok: true, data });
/**
 * What the system says when a file cannot be had, in words a writer can act
 * on and in their language (addendum 49 §14), rather than `ENOENT: no such
 * file or directory, open '…'`.
 */
const systemReason = (cause: unknown): string | null => {
  switch ((cause as { code?: unknown } | null)?.code) {
    case 'ENOENT':
      return t('That file or folder is no longer there. It may have been moved, renamed or deleted.');
    case 'EACCES':
    case 'EPERM':
      return t('This computer did not allow VC Writer to use that file or folder. Check its permissions, or choose another place.');
    case 'ENOSPC':
      return t('The disk is full. Make some room and try again.');
    case 'EBUSY':
      return t('Another program is using that file. Close it there and try again.');
    case 'EROFS':
      return t('That place cannot be written to. Choose another folder.');
    default:
      return null;
  }
};

const fail = (cause: unknown): DesktopApiResult<never> => ({
  ok: false,
  error: systemReason(cause) ?? t(cause instanceof Error ? cause.message : String(cause)),
});

const FILE_FILTERS = [{ name: 'VC Writer project', extensions: [PROJECT_EXTENSION] }];

const toOpenResult = (loaded: LoadedProject): OpenResult => ({
  path: loaded.path,
  file: loaded.file,
  contentHash: loaded.contentHash,
});

export interface PaneWindows {
  open(pane: string): void;
  close(pane: string): void;
  list(): string[];
  relay(fromWebContentsId: number, message: unknown): void;
}

export const registerIpcHandlers = (getWindow: () => BrowserWindow | null, panes?: PaneWindows): void => {
  keepHolds();
  /**
   * The renderer hands over its menu description and which items are ticked;
   * this builds the real menu from it (addendum 02 §13). It is re-installed
   * whenever a tick changes, which is cheap and keeps the two in step.
   */
  ipcMain.handle(
    'menu:install',
    (_event, input: { menus: MenuSpec[]; checked: string[]; labels?: RoleLabels }): DesktopApiResult<true> => {
      try {
        applyApplicationMenu(input.menus ?? [], input.checked ?? [], commandSender(getWindow), input.labels ?? {});
        return ok(true as const);
      } catch (cause) {
        return fail(cause);
      }
    },
  );

  // --- sections in windows of their own, and the link between them ---------

  if (panes) {
    ipcMain.handle('panes:open', (_event, pane: string): DesktopApiResult<true> => {
      try {
        // The pane key comes from the renderer, and it ends up in a URL and a
        // window registry: keep it to the shape the workspace actually uses.
        if (typeof pane !== 'string' || !/^[a-z]+(:[A-Za-z0-9_-]+)?$/.test(pane)) {
          return fail(new Error('Unknown section'));
        }
        panes.open(pane);
        return ok(true as const);
      } catch (cause) {
        return fail(cause);
      }
    });

    ipcMain.handle('panes:close', (_event, pane: string): DesktopApiResult<true> => {
      try {
        panes.close(String(pane));
        return ok(true as const);
      } catch (cause) {
        return fail(cause);
      }
    });

    ipcMain.handle('panes:list', (): DesktopApiResult<string[]> => ok(panes.list()));

    // The workspace forward, for a Go pressed in a window of its own: the
    // writing screen or a room it opens is in the workspace, which may be
    // behind, or minimised, on the other monitor.
    ipcMain.handle('panes:focusWorkspace', (): DesktopApiResult<true> => {
      const workspace = getWindow();
      if (workspace && !workspace.isDestroyed()) {
        if (workspace.isMinimized()) workspace.restore();
        workspace.show();
        workspace.focus();
      }
      return ok(true as const);
    });

    /**
     * The document link (addendum 02 §8). The main process relays and does
     * not read: the message is whatever the windows agreed between them, and
     * it goes to every window but the sender.
     */
    ipcMain.on('link:send', (event, message: unknown) => {
      panes.relay(event.sender.id, message);
    });
  }

  /**
   * Where new projects go, and changing it (addendum 34).
   *
   * Two methods rather than one that both reads and writes: the panel asks on
   * every visit and only a press changes anything.
   */
  ipcMain.handle(
    'project:home',
    async (): Promise<DesktopApiResult<ProjectFolder>> => ok({ path: await readHome(), canChoose: true }),
  );

  ipcMain.handle('project:chooseHome', async (): Promise<DesktopApiResult<ProjectFolder>> => {
    try {
      const window = getWindow();
      const options = {
        properties: ['openDirectory' as const, 'createDirectory' as const],
        defaultPath: await readHome(),
        title: t('Where new projects go'),
      };
      const choice = window
        ? await dialog.showOpenDialog(window, options)
        : await dialog.showOpenDialog(options);
      const folder = choice.filePaths[0];
      // Dismissing is not a failure and must not paint one (addendum 29 §1):
      // the writer changed their mind, and nothing has moved.
      if (choice.canceled || !folder) return ok({ path: await readHome(), canChoose: true });
      // Chosen on purpose, so it stays (§9).
      await rememberHome(folder, true);
      return ok({ path: folder, canChoose: true });
    } catch (cause) {
      return fail(cause);
    }
  });

  ipcMain.handle(
    'project:create',
    async (
      event,
      input: { title: string; format: ProjectFormat; author?: string; logline?: string; file?: ProjectFile },
    ): Promise<DesktopApiResult<OpenResult>> => {
      try {
        /**
         * **No second dialog.** The folder is set on the page the writer is
         * standing on, so asking again on the press would be two controls for
         * one act — and the save dialog it replaces was the question asked
         * after the screen that never mentioned it.
         */
        const folder = await readHome();
        await mkdir(folder, { recursive: true });
        const here = new Set(await readdir(folder).catch(() => [] as string[]));
        const stem = suggestedFileName(input.title, 'as');
        const name = freeName(stem, (candidate) => here.has(candidate), `.${PROJECT_EXTENSION}`);

        /**
         * **A document given, or an empty one** (addendum 33 §10). An import
         * is a project arriving, and it must arrive in a file of its own:
         * adopting it into the open project's path wrote a new book over
         * whatever was there.
         */
        const file = input.file ? parseProjectFile(input.file) : createProjectFile(input);
        const saved = await saveProject(join(folder, name), file);
        await rememberHome(folder);
        await rememberRecent(saved.path, file.project.title);
        holdProject(event.sender.id, saved.path);
        await takeProject(event.sender, saved.path);
        return ok({ path: saved.path, file, contentHash: saved.contentHash });
      } catch (cause) {
        return fail(cause);
      }
    },
  );

  ipcMain.handle('project:open', async (event): Promise<DesktopApiResult<OpenResult>> => {
    try {
      const window = getWindow();
      // *So when you open VC Writer, it'll be able to find that location.*
      const options = { properties: ['openFile' as const], filters: FILE_FILTERS, defaultPath: await readHome() };
      const choice = window
        ? await dialog.showOpenDialog(window, options)
        : await dialog.showOpenDialog(options);
      const path = choice.filePaths[0];
      if (choice.canceled || !path) return fail(new Error('Open cancelled'));

      const loaded = await loadProject(path);
      await rememberRecent(loaded.path, loaded.file.project.title);
      holdProject(event.sender.id, loaded.path);
      const heldBy = await takeProject(event.sender, loaded.path);
      return ok({ ...toOpenResult(loaded), ...(heldBy ? { heldBy } : {}) });
    } catch (cause) {
      return fail(cause);
    }
  });

  ipcMain.handle('project:openPath', async (event, path: string): Promise<DesktopApiResult<OpenResult>> => {
    try {
      const loaded = await loadProject(path);
      await rememberRecent(loaded.path, loaded.file.project.title);
      holdProject(event.sender.id, loaded.path);
      const heldBy = await takeProject(event.sender, loaded.path);
      return ok({ ...toOpenResult(loaded), ...(heldBy ? { heldBy } : {}) });
    } catch (cause) {
      return fail(cause);
    }
  });

  ipcMain.handle(
    'project:save',
    async (
      event,
      input: { path: string; file: unknown; previousHash?: string; snapshot?: boolean },
    ): Promise<DesktopApiResult<{ contentHash: string; written: boolean }>> => {
      try {
        // Validate on the way in: the renderer is the least trusted half of the
        // app, and a malformed document must never reach the file.
        const file = parseProjectFile(input.file);
        // Only the window that has the project open may write it (§12), and
        // never over a later save from somewhere else.
        // A window that holds it still asks, as the minute's beat would: the
        // writer may have taken it over on another computer since.
        const hold = holds.get(event.sender.id);
        const mine = hold?.path === input.path ? hold : null;
        const heldBy = mine ? await heldElsewhere(input.path, mine.me) : await takeProject(event.sender, input.path);
        if (heldBy) {
          if (mine) holds.delete(event.sender.id);
          return { ok: false, error: heldMessage(heldBy), code: 'held', heldBy };
        }
        const result = await saveProject(input.path, file, {
          ...(input.previousHash ? { previousHash: input.previousHash } : {}),
          snapshot: input.snapshot ?? false,
          guard: true,
        });
        holdProject(event.sender.id, input.path);
        return ok({ contentHash: result.contentHash, written: result.written });
      } catch (cause) {
        if (cause instanceof ProjectChangedError) return { ok: false, error: cause.message, code: 'changed' };
        return fail(cause);
      }
    },
  );

  /**
   * Save as, and save a copy (addendum 29 §1). **One handler, because the two
   * acts differ only in where the writer ends up** — which is the renderer's
   * business and not this file's: here both ask for a place and write the whole
   * document to it. A second handler would be a second answer to *how is a
   * project written somewhere else*, free to drift the first time one of them
   * learned something.
   *
   * The document is validated on the way in for `project:save`'s reason, and
   * **the place is remembered** by the same `rememberRecent` an open and a
   * create call, which is the whole of Ken's *save the location of that file so
   * it can re-find it*: no new record, and the copy turns up on `File ▸ Open`
   * and the Projects screen beside everything else.
   */
  ipcMain.handle(
    'project:saveAs',
    async (
      event,
      input: { kind: SaveKind; file: unknown; suggestedName?: string; fromPath?: string },
    ): Promise<DesktopApiResult<{ path: string; file: ProjectFile; contentHash: string }>> => {
      try {
        const incoming = parseProjectFile(input.file);
        // **The copy says it is one and the original is untouched.** Only the
        // copy's title is changed, and only here, so the document the writer
        // goes on editing is byte-identical whichever act was asked for.
        const file: ProjectFile =
          input.kind === 'copy'
            ? { ...incoming, project: { ...incoming.project, title: copyTitle(incoming.project.title) } }
            : incoming;

        const name = input.suggestedName || suggestedFileName(file.project.title, input.kind);
        // It opens **beside this project** (from Ken), or where this writer
        // keeps their work for one never saved anywhere (addendum 34).
        // The window says where its project is (from Ken, December 2026: Save
        // As opened in another book's folder); that wins over what this
        // process remembers, which a popped-out window or a taken-over project
        // could leave pointing at the last project any window had.
        const folder = typeof input.fromPath === 'string' && input.fromPath ? dirname(input.fromPath) : await projectFolder(event.sender.id);
        const suggested = join(folder, `${name}.${PROJECT_EXTENSION}`);
        const window = getWindow();
        const options = { defaultPath: suggested, filters: FILE_FILTERS };
        const choice = window
          ? await dialog.showSaveDialog(window, options)
          : await dialog.showSaveDialog(options);
        if (choice.canceled || !choice.filePath) return fail(new Error('Cancelled'));

        // **The name typed is the project's name** (from Ken, 4 December: he
        // saved as *Villains guide to writing2* and the title bar, the projects
        // list and the file all went on saying the old title). A project is
        // shown by the title inside it, so a new name given here becomes it —
        // unless it is just the name offered, which already matches.
        const typed = basename(choice.filePath, extname(choice.filePath)).trim();
        const named: ProjectFile =
          typed && typed !== name && typed !== file.project.title
            ? { ...file, project: { ...file.project, title: typed } }
            : file;

        // The place chosen goes into the project (from Ken): it says where it lives.
        const saved = await saveProject(choice.filePath, { ...named, project: { ...named.project, savedPath: choice.filePath } });
        // Putting a project somewhere says where this writer keeps them.
        await rememberHome(dirname(saved.path));
        await rememberRecent(saved.path, named.project.title);
        // Save As moves the writer to the new file; a copy leaves them in this one.
        if (input.kind !== 'copy') {
          holdProject(event.sender.id, saved.path);
          await takeProject(event.sender, saved.path);
        }
        return ok({ path: saved.path, file: named, contentHash: saved.contentHash });
      } catch (cause) {
        return fail(cause);
      }
    },
  );

  ipcMain.handle(
    'project:inFolder',
    async (): Promise<DesktopApiResult<{ folder: string; projects: FolderProject[]; notDownloaded: number }>> => {
      try {
        return ok(await projectsInFolder());
      } catch (cause) {
        return fail(cause);
      }
    },
  );

  /**
   * Ask again for a project this window has read-only (§12): **Check again**,
   * or **Edit here anyway** (`force`), the writer's word that the other
   * computer is closed. Answers the file as it is now, so the window starts
   * from the latest work rather than from what it read before.
   */
  ipcMain.handle(
    'project:claim',
    async (event, input: { path: string; force?: boolean }): Promise<DesktopApiResult<OpenResult>> => {
      try {
        const heldBy = await takeProject(event.sender, input.path, input.force ?? false);
        const loaded = await loadProject(input.path);
        if (!heldBy) holdProject(event.sender.id, loaded.path);
        return ok({ ...toOpenResult(loaded), ...(heldBy ? { heldBy } : {}) });
      } catch (cause) {
        return fail(cause);
      }
    },
  );

  /** Who has the project open elsewhere now, without taking it (§12). */
  ipcMain.handle('project:heldBy', async (event, path: unknown): Promise<DesktopApiResult<ProjectHolder | null>> => {
    try {
      if (typeof path !== 'string' || !path) return ok(null);
      const mine = holds.get(event.sender.id);
      return ok(await heldElsewhere(path, mine?.path === path ? mine.me : await ownerFor(event.sender.id)));
    } catch (cause) {
      return fail(cause);
    }
  });

  /**
   * **A yes-or-no question in the system's dialog** (from Ken, December 2026:
   * after *Edit here anyway* the scene's name froze and its caret kept
   * vanishing). The page's own `confirm()` is a blocking dialog Electron draws
   * for the page, and on Windows text boxes can come back from it without a
   * caret; this one is asked here, and the page is given the keyboard back.
   */
  ipcMain.handle('dialog:ask', async (event, input: { message?: unknown; detail?: unknown; yes?: unknown; no?: unknown }): Promise<boolean> => {
    const window = Windows.fromWebContents(event.sender);
    const text = (value: unknown, fallback: string) => (typeof value === 'string' && value ? value : fallback);
    const options = {
      type: 'question' as const,
      // A notice has one button; a question two, the safe one the default.
      buttons: input?.no === '' ? [text(input?.yes, 'OK')] : [text(input?.yes, 'OK'), text(input?.no, 'Cancel')],
      defaultId: input?.no === '' ? 0 : 1,
      cancelId: input?.no === '' ? 0 : 1,
      message: text(input?.message, ''),
      ...(typeof input?.detail === 'string' && input.detail ? { detail: input.detail } : {}),
    };
    const answer = window ? await dialog.showMessageBox(window, options) : await dialog.showMessageBox(options);
    if (window && !window.isDestroyed()) {
      window.focus();
      event.sender.focus();
    }
    return answer.response === 0;
  });

  /** The window closed its project: let it go for the other computers. */
  ipcMain.handle('project:release', async (event): Promise<DesktopApiResult<true>> => {
    await letGo(event.sender.id);
    return ok(true);
  });

  ipcMain.handle('project:recents', async (): Promise<DesktopApiResult<string[]>> => {
    try {
      return ok(await readRecents());
    } catch (cause) {
      return fail(cause);
    }
  });

  /**
   * Sending extracts into another project (addendum 42 §10): read it as it is
   * on disk, and write it back only if it is still that.
   */
  ipcMain.handle('project:read', async (_event, path: string): Promise<DesktopApiResult<OpenResult>> => {
    try {
      return ok(toOpenResult(await loadProject(path)));
    } catch (cause) {
      return fail(cause);
    }
  });

  ipcMain.handle('project:pick', async (): Promise<DesktopApiResult<{ path: string } | null>> => {
    try {
      const window = getWindow();
      const options = { properties: ['openFile' as const], filters: FILE_FILTERS, defaultPath: await readHome() };
      const choice = window ? await dialog.showOpenDialog(window, options) : await dialog.showOpenDialog(options);
      const path = choice.filePaths[0];
      return ok(choice.canceled || !path ? null : { path });
    } catch (cause) {
      return fail(cause);
    }
  });

  ipcMain.handle(
    'project:sendInto',
    async (event, input: { path: string; file: unknown; expectedHash: string }): Promise<DesktopApiResult<{ contentHash: string }>> => {
      try {
        // Not into a project somebody has open (§12): their next save would
        // either lose what was sent or be refused.
        const mine = holds.get(event.sender.id);
        if (mine?.path !== input.path) {
          const by = await heldElsewhere(input.path, mine?.me ?? (await ownerFor(event.sender.id)));
          if (by) return { ok: false, error: heldMessage(by), code: 'held', heldBy: by };
        }
        const file = parseProjectFile(input.file);
        const before = await readFile(input.path, 'utf8');
        if (hashOfContents(before) !== input.expectedHash) {
          return fail(new Error(file.project.title ? t('{title} changed while you were choosing. Nothing was sent; try again.', { title: file.project.title }) : t('That project changed while you were choosing. Nothing was sent; try again.')));
        }
        await writeSnapshot(input.path, before, 'pre_transfer');
        const result = await saveProject(input.path, file);
        return ok({ contentHash: result.contentHash });
      } catch (cause) {
        return fail(cause);
      }
    },
  );

  /**
   * **The linked screenplay file** (the adaptation spec): written whole, only
   * if it is still what the Adaptation page last read, and never into a file
   * somebody has open — their next save would lose it or be refused. No
   * snapshot on each write: the page writes often, and the screenplay keeps
   * its own snapshots when it is saved in Screenwriting.
   */
  ipcMain.handle(
    'project:writeLinked',
    async (event, input: { path: string; file: unknown; expectedHash: string | null }): Promise<DesktopApiResult<{ contentHash: string }>> => {
      try {
        const mine = holds.get(event.sender.id);
        if (mine?.path !== input.path) {
          const by = await heldElsewhere(input.path, mine?.me ?? (await ownerFor(event.sender.id)));
          if (by) return { ok: false, error: heldMessage(by), code: 'held', heldBy: by };
        }
        const file = parseProjectFile(input.file);
        if (input.expectedHash) {
          const before = await readFile(input.path, 'utf8').catch(() => null);
          if (before !== null && hashOfContents(before) !== input.expectedHash) {
            return { ok: false, error: t('The screenplay changed in Screenwriting. It has been read again.'), code: 'changed' };
          }
        }
        const result = await saveProject(input.path, file);
        await rememberRecent(input.path, file.project.title);
        return ok({ contentHash: result.contentHash });
      } catch (cause) {
        return fail(cause);
      }
    },
  );

  /** Where to save a new project file: the system's dialog, starting beside the project open here. */
  ipcMain.handle('project:pickSavePath', async (event, input: { suggestedName?: unknown }): Promise<DesktopApiResult<string | null>> => {
    try {
      const name = typeof input?.suggestedName === 'string' && input.suggestedName ? input.suggestedName : 'Screenplay';
      const options = { defaultPath: join(await projectFolder(event.sender.id), `${name}.${PROJECT_EXTENSION}`), filters: FILE_FILTERS };
      const window = getWindow();
      const choice = window ? await dialog.showSaveDialog(window, options) : await dialog.showSaveDialog(options);
      return ok(choice.canceled || !choice.filePath ? null : choice.filePath);
    } catch (cause) {
      return fail(cause);
    }
  });

  ipcMain.handle('project:list', async (): Promise<DesktopApiResult<ProjectEntry[]>> => {
    try {
      return ok(await listProjects());
    } catch (cause) {
      return fail(cause);
    }
  });

  /**
   * Taking a project away (spec §4).
   *
   * **To the platform's bin, never unlinked.** `shell.trashItem` is the one
   * delete a writer can undo without us, and a project is somebody's months of
   * work: an application that removed the file outright would be asking them
   * to trust a confirmation dialog with everything. Where the file has already
   * gone, this only takes the row off the list, which is still worth doing.
   *
   * The asking happens in the interface, where the writer can see what they
   * are being asked about. By the time it reaches here the answer is yes.
   */
  ipcMain.handle(
    'project:delete',
    async (_event, path: string): Promise<DesktopApiResult<{ deleted: boolean; recoverable: boolean }>> => {
      try {
        let deleted = false;
        try {
          await stat(path);
          await shell.trashItem(path);
          deleted = true;
        } catch {
          // Already gone, or the platform refused the bin. Either way the row
          // is what is left to remove, and the writer is told which happened.
          deleted = false;
        }
        await forgetRecent(path);
        return ok({ deleted, recoverable: deleted });
      } catch (cause) {
        return fail(cause);
      }
    },
  );

  ipcMain.handle('project:snapshots', async (_event, path: string): Promise<DesktopApiResult<SnapshotSummary[]>> => {
    try {
      return ok(await listSnapshots(path));
    } catch (cause) {
      return fail(cause);
    }
  });

  ipcMain.handle(
    'project:restoreSnapshot',
    async (event, input: { path: string; snapshotId: string }): Promise<DesktopApiResult<OpenResult>> => {
      try {
        const heldBy = holds.get(event.sender.id)?.path === input.path ? null : await takeProject(event.sender, input.path);
        if (heldBy) return { ok: false, error: heldMessage(heldBy), code: 'held', heldBy };
        return ok(toOpenResult(await restoreSnapshot(input.path, input.snapshotId)));
      } catch (cause) {
        return fail(cause);
      }
    },
  );

  // An export's files, into a folder of their own (addendum 23 §7). The
  // writer picks the parent; the folder is made there and the files go in,
  // so an eBook, its cover and its report arrive together.
  ipcMain.handle(
    'project:saveExport',
    async (
      event,
      input: { folderName: string; files: { name: string; bytes: Uint8Array; mediaType: string }[] },
    ): Promise<DesktopApiResult<{ folder: string; paths: string[] } | null>> => {
      try {
        const window = getWindow();
        const options = {
          title: t('Where to put the export'),
          // Beside the project (from Ken).
          defaultPath: await projectFolder(event.sender.id),
          properties: ['openDirectory', 'createDirectory'] as ('openDirectory' | 'createDirectory')[],
        };
        const choice = window ? await dialog.showOpenDialog(window, options) : await dialog.showOpenDialog(options);
        const parent = choice.filePaths[0];
        if (choice.canceled || !parent) return ok(null);
        const safe = input.folderName.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-').trim() || 'Export';
        const folder = join(parent, safe);
        await mkdir(folder, { recursive: true });
        const paths: string[] = [];
        for (const one of input.files) {
          const target = join(folder, one.name.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-'));
          await writeFile(target, Buffer.from(one.bytes));
          paths.push(target);
        }
        return ok({ folder, paths });
      } catch (cause) {
        return fail(cause);
      }
    },
  );

  // One file, where the writer says (addendum 38 §7): a Word export.
  ipcMain.handle(
    'project:saveFile',
    async (
      event,
      input: { name: string; bytes: Uint8Array; mediaType: string; kind: { name: string; extension: string } },
    ): Promise<DesktopApiResult<{ path: string } | null>> => {
      try {
        const window = getWindow();
        const options = {
          title: t('Export {kind}', { kind: input.kind.name }),
          // Beside the project (from Ken).
          defaultPath: join(await projectFolder(event.sender.id), input.name.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-')),
          filters: [{ name: input.kind.name, extensions: [input.kind.extension] }],
        };
        const choice = window ? await dialog.showSaveDialog(window, options) : await dialog.showSaveDialog(options);
        if (choice.canceled || !choice.filePath) return ok(null);
        await writeFile(choice.filePath, Buffer.from(input.bytes));
        return ok({ path: choice.filePath });
      } catch (cause) {
        return fail(cause);
      }
    },
  );

  ipcMain.handle(
    'project:exportPdf',
    async (
      event,
      input: {
        file: unknown;
        options?: PrintOptions;
        kind?: PrintKind;
        outlineId?: string;
        html?: string;
        paper?: { width: number; height: number };
      },
    ): Promise<DesktopApiResult<{ path: string; pageCount: number } | null>> => {
      try {
        // Offered beside the project (from Ken).
        return ok(await exportProjectPdf({ ...input, folder: await projectFolder(event.sender.id) }, getWindow()));
      } catch (cause) {
        return fail(cause);
      }
    },
  );

  ipcMain.handle(
    'project:print',
    async (
      _event,
      input: {
        file: unknown;
        options?: PrintOptions;
        kind?: PrintKind;
        outlineId?: string;
        html?: string;
        paper?: { width: number; height: number };
      },
    ): Promise<DesktopApiResult<boolean>> => {
      try {
        return ok(await printProject(input));
      } catch (cause) {
        return fail(cause);
      }
    },
  );

  // --- account, sync and captures ------------------------------------------

  ipcMain.handle('cloud:status', async (): Promise<DesktopApiResult<AccountStatus>> => {
    try {
      return ok(await accountStatus());
    } catch (cause) {
      return fail(cause);
    }
  });

  ipcMain.handle('cloud:requestCode', async (_event, email: string): Promise<DesktopApiResult<true>> => {
    try {
      await requestSignInCode(email);
      return ok(true);
    } catch (cause) {
      return fail(cause);
    }
  });

  ipcMain.handle(
    'cloud:verifyCode',
    async (_event, input: { email: string; code: string }): Promise<DesktopApiResult<AccountStatus>> => {
      try {
        return ok(await verifySignInCode(input.email, input.code));
      } catch (cause) {
        return fail(cause);
      }
    },
  );

  ipcMain.handle('cloud:signOut', async (): Promise<DesktopApiResult<true>> => {
    try {
      await signOut();
      return ok(true);
    } catch (cause) {
      return fail(cause);
    }
  });

  ipcMain.handle(
    'cloud:sync',
    async (_event, input: { file: unknown; path?: string }): Promise<DesktopApiResult<SyncOutcome>> => {
      try {
        return ok(await syncProject(input));
      } catch (cause) {
        return fail(cause);
      }
    },
  );

  // The Writers Room, from the desktop (addendum 07 §14, stage 11).
  //
  // Three doors and none of them is an overwrite: where this copy stands, work
  // sent up as a *contribution*, and the master fetched down as a document the
  // writer decides what to do with.
  ipcMain.handle(
    'room:standing',
    async (_event, input: { roomId: string; file: unknown }) => {
      try {
        return ok(await roomStanding(input));
      } catch (cause) {
        return fail(cause);
      }
    },
  );

  ipcMain.handle(
    'room:contribute',
    async (_event, input: { roomId: string; file: unknown; note?: string }) => {
      try {
        return ok(await contributeToRoom(input));
      } catch (cause) {
        return fail(cause);
      }
    },
  );

  ipcMain.handle('room:fetchMaster', async (_event, input: { roomId: string }) => {
    try {
      return ok(await fetchRoomMaster(input));
    } catch (cause) {
      return fail(cause);
    }
  });

  ipcMain.handle(
    'cloud:captures',
    async (_event, projectId: string | null): Promise<DesktopApiResult<CaptureItem[]>> => {
      try {
        return ok(await listCaptures(projectId));
      } catch (cause) {
        return fail(cause);
      }
    },
  );

  // The phone's notes by hand, the archive, and deleting (addendum 27 §25).
  ipcMain.handle('cloud:phoneNotes', async (): Promise<DesktopApiResult<{ notes: CaptureItem[]; projects: PhoneProjectName[] }>> => {
    try {
      return ok(await listPhoneNotes());
    } catch (cause) {
      return fail(cause);
    }
  });

  ipcMain.handle('cloud:archivedNotes', async (): Promise<DesktopApiResult<CaptureItem[]>> => {
    try {
      return ok(await listArchivedNotes());
    } catch (cause) {
      return fail(cause);
    }
  });

  ipcMain.handle('cloud:deleteCaptures', async (_event, ids: string[]): Promise<DesktopApiResult<number>> => {
    try {
      return ok(await deleteCaptures(ids));
    } catch (cause) {
      return fail(cause);
    }
  });

  ipcMain.handle('cloud:deletedNotes', async (): Promise<DesktopApiResult<DeletedNote[]>> => {
    try {
      return ok(await listDeletedNotes());
    } catch (cause) {
      return fail(cause);
    }
  });

  ipcMain.handle('cloud:restoreDeletedNotes', async (_event, ids: string[]): Promise<DesktopApiResult<number>> => {
    try {
      return ok(await restoreDeletedNotes(ids));
    } catch (cause) {
      return fail(cause);
    }
  });

  ipcMain.handle('cloud:removeDeletedNotes', async (_event, ids: string[]): Promise<DesktopApiResult<number>> => {
    try {
      return ok(await removeDeletedNotes(ids));
    } catch (cause) {
      return fail(cause);
    }
  });

  ipcMain.handle('cloud:resolveCapture', async (_event, capture: CaptureItem): Promise<DesktopApiResult<true>> => {
    try {
      await resolveCapture(capture);
      return ok(true);
    } catch (cause) {
      return fail(cause);
    }
  });

  ipcMain.handle(
    'cloud:reviewScene',
    async (
      _event,
      input: { sceneText: string; position?: string; format: 'screenplay' | 'prose'; language?: 'en' | 'es' },
    ): Promise<DesktopApiResult<SceneVerdict>> => {
      try {
        return ok(await requestSceneReview(input));
      } catch (cause) {
        return fail(cause);
      }
    },
  );

  ipcMain.handle('cloud:deepCheck', async (_event, input: DeepCheckInput): Promise<DesktopApiResult<DeepCheckAnswer>> => {
    try {
      return ok(await requestDeepCheck(input));
    } catch (cause) {
      return fail(cause);
    }
  });

  ipcMain.handle('cloud:adaptationParts', async (_event, input: AdaptationPartsInput): Promise<DesktopApiResult<AdaptationPartsAnswer>> => {
    try {
      return ok(await requestAdaptationParts(input));
    } catch (cause) {
      return fail(cause);
    }
  });

  ipcMain.handle('cloud:editCredits', async (): Promise<DesktopApiResult<EditCreditStanding>> => {
    try {
      return ok(await editCreditStanding());
    } catch (cause) {
      return fail(cause);
    }
  });

  ipcMain.handle('cloud:sceneReviewStatus', async (): Promise<DesktopApiResult<SceneReviewAvailability>> => {
    try {
      return ok(await sceneReviewStatus());
    } catch (cause) {
      return fail(cause);
    }
  });

  ipcMain.handle(
    'cloud:suggestLearningAid',
    async (
      _event,
      input: { kind: LearningAidKind; sectionText: string; sectionTitle: string },
    ): Promise<DesktopApiResult<LearningSuggestion>> => {
      try {
        return ok(await requestLearningAid(input));
      } catch (cause) {
        return fail(cause);
      }
    },
  );

  ipcMain.handle(
    'cloud:sendOneSheet',
    async (
      _event,
      input: { to: string; message: string; sheet: Record<string, string> },
    ): Promise<DesktopApiResult<true>> => {
      try {
        return ok(await sendOneSheet(input));
      } catch (cause) {
        return fail(cause);
      }
    },
  );

  ipcMain.handle('cloud:learningAidStatus', async (): Promise<DesktopApiResult<SceneReviewAvailability>> => {
    try {
      return ok(await learningAidStatus());
    } catch (cause) {
      return fail(cause);
    }
  });

  ipcMain.handle(
    'cloud:suggestNoteCategories',
    async (
      _event,
      input: { passages: string[]; categories: string[] },
    ): Promise<DesktopApiResult<Array<{ name: string; because: string }>>> => {
      try {
        return ok(await requestNoteCategories(input));
      } catch (cause) {
        return fail(cause);
      }
    },
  );

  ipcMain.handle('cloud:noteCategoriesStatus', async (): Promise<DesktopApiResult<SceneReviewAvailability>> => {
    try {
      return ok(await noteCategoriesStatus());
    } catch (cause) {
      return fail(cause);
    }
  });

  // --- licensing and updates -----------------------------------------------

  ipcMain.handle('license:activate', async (_event, serial?: string): Promise<DesktopApiResult<ActivationResult>> => {
    try {
      const platform = devicePlatform();
      if (!platform) return fail(new Error(t('VC Writer is licensed for Windows and macOS.')));
      const result = await activateLicense({
        serial: typeof serial === 'string' ? serial : '',
        deviceFingerprint: await deviceFingerprint(),
        deviceName: deviceName(),
        platform,
        appVersion: app.getVersion(),
      });
      // Written down so this computer writes from now on, offline included
      // (addendum 41 §10).
      if (result.activated) await noteActivated();
      return ok(result);
    } catch (cause) {
      return fail(cause);
    }
  });

  /** Whether this installation has been activated, or null where writing is not licensed (§10). */
  ipcMain.handle('license:activated', async (): Promise<DesktopApiResult<boolean | null>> => {
    try {
      const known = await thisComputerActivated();
      if (known !== false) return ok(known);
      // Not written down here, but perhaps activated before (a reinstall, an
      // update from a copy that never kept the note): the server is asked,
      // quietly, whether this computer already holds a seat. From Ken,
      // 5 December: *I've already activated it … it needs to remember that*.
      const platform = devicePlatform();
      if (!platform) return ok(false);
      const asked = await Promise.race([
        activateLicense({ serial: '', deviceFingerprint: await deviceFingerprint(), deviceName: deviceName(), platform, appVersion: app.getVersion() }).catch(
          () => null,
        ),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 8000)),
      ]);
      if (asked?.activated) {
        await noteActivated();
        return ok(true);
      }
      return ok(false);
    } catch (cause) {
      return fail(cause);
    }
  });

  /**
   * What this machine last heard about its licence (addendum 32 §8).
   *
   * It answers with the record rather than with a live reading: what follows
   * from a status and a date is the domain's to decide, in one place, so this
   * hands over the facts and nothing else.
   */
  ipcMain.handle(
    'license:standing',
    async (_event, recheck?: boolean): Promise<DesktopApiResult<DeskStanding | null>> => {
      try {
        return ok(await licenseStanding(recheck === true));
      } catch (cause) {
        return fail(cause);
      }
    },
  );

  ipcMain.handle('update:check', async (): Promise<DesktopApiResult<UpdateStatus>> => {
    try {
      return ok(await checkForUpdate());
    } catch (cause) {
      return fail(cause);
    }
  });

  /** Downloads through the account, telling the window how far it has got. */
  ipcMain.handle(
    'update:download',
    async (
      event,
      input: { expectedSha256: string; version: string },
    ): Promise<DesktopApiResult<DownloadedUpdate>> => {
      try {
        let last = -1;
        return ok(
          await downloadUpdate({
            ...input,
            accessToken: await accessToken().catch(() => null),
            deviceFingerprint: await deviceFingerprint().catch(() => null),
            onProgress: (fraction) => {
              const percent = Math.floor(fraction * 100);
              if (percent === last || event.sender.isDestroyed()) return;
              last = percent;
              event.sender.send('update:progress', fraction);
            },
          }),
        );
      } catch (cause) {
        return fail(cause);
      }
    },
  );

  /** Installs the downloaded update and quits; the error says why not. */
  ipcMain.handle('update:install', async (): Promise<DesktopApiResult<true>> => {
    try {
      const why = await installUpdate();
      return why ? fail(new Error(why)) : ok(true);
    } catch (cause) {
      return fail(cause);
    }
  });

  ipcMain.handle('update:state', async (): Promise<DesktopApiResult<UpdateState>> => {
    try {
      return ok(await updateState());
    } catch (cause) {
      return fail(cause);
    }
  });

  ipcMain.handle('update:setAutomatic', async (_event, on: boolean): Promise<DesktopApiResult<true>> => {
    try {
      await setAutomaticUpdates(on === true);
      return ok(true);
    } catch (cause) {
      return fail(cause);
    }
  });

  ipcMain.handle('update:openInstaller', async (): Promise<DesktopApiResult<true>> => {
    try {
      const why = await openUpdateInstaller();
      return why ? fail(new Error(why)) : ok(true);
    } catch (cause) {
      return fail(cause);
    }
  });

  ipcMain.handle('update:showLog', (): DesktopApiResult<true> => {
    showUpdateLog();
    return ok(true);
  });

  // --- comments and suggestions (addendum 50) ------------------------------

  ipcMain.handle('feedback:context', (): DesktopApiResult<ReturnType<typeof feedbackContext>> => ok(feedbackContext()));

  ipcMain.handle('feedback:send', async (_event, input: Parameters<typeof sendFeedback>[0]): Promise<DesktopApiResult<true>> => {
    try {
      await sendFeedback(input);
      return ok(true);
    } catch (cause) {
      return fail(cause);
    }
  });

  // --- language packs (addendum 49 §13) -------------------------------------

  const guarded =
    <A extends unknown[], T>(work: (...args: A) => Promise<T>) =>
    async (_event: unknown, ...args: A): Promise<DesktopApiResult<T>> => {
      try {
        return ok(await work(...args));
      } catch (cause) {
        return fail(cause);
      }
    };

  ipcMain.handle('i18n:setLanguage', guarded(async (id: string) => {
    await setMainLanguage(typeof id === 'string' ? id : 'en');
    return true as const;
  }));
  /** A pack added or removed may be the one in use: read the table again. */
  const relearn = <A extends unknown[], R>(run: (...args: A) => Promise<R>) => async (...args: A): Promise<R> => {
    const out = await run(...args);
    await setMainLanguage(mainLanguage());
    return out;
  };
  ipcMain.handle('packs:list', guarded(installedPacks));
  ipcMain.handle('packs:read', guarded((id: string) => installedPack(id)));
  ipcMain.handle('packs:catalog', guarded(packCatalog));
  ipcMain.handle('packs:download', guarded(relearn((id: string) => downloadPack(id))));
  ipcMain.handle('packs:remove', guarded(relearn((id: string) => removePack(id))));

  ipcMain.handle('packs:importFile', async (event) => {
    try {
      const window = Windows.fromWebContents(event.sender);
      const options = { properties: ['openFile' as const], filters: [{ name: 'Language pack', extensions: ['json'] }] };
      const choice = window ? await dialog.showOpenDialog(window, options) : await dialog.showOpenDialog(options);
      if (choice.canceled || !choice.filePaths[0]) return fail(new Error('Cancelled'));
      const installed = await installPackFile(choice.filePaths[0]);
      await setMainLanguage(mainLanguage());
      return ok(installed);
    } catch (cause) {
      return fail(cause);
    }
  });

  ipcMain.handle('packs:exportTemplate', async (event, input: { json: string; name: string }) => {
    try {
      const window = Windows.fromWebContents(event.sender);
      const options = { defaultPath: join(app.getPath('documents'), input.name), filters: [{ name: 'Language pack', extensions: ['json'] }] };
      const choice = window ? await dialog.showSaveDialog(window, options) : await dialog.showSaveDialog(options);
      if (choice.canceled || !choice.filePath) return fail(new Error('Cancelled'));
      await writeFile(choice.filePath, input.json, 'utf8');
      return ok({ path: choice.filePath });
    } catch (cause) {
      return fail(cause);
    }
  });

  // --- error reporting ------------------------------------------------------

  ipcMain.handle('reporting:get', async (): Promise<DesktopApiResult<{ enabled: boolean }>> => {
    try {
      return ok(await reportingSettings());
    } catch (cause) {
      return fail(cause);
    }
  });

  ipcMain.handle('reporting:set', async (_event, enabled: boolean): Promise<DesktopApiResult<{ enabled: boolean }>> => {
    try {
      return ok(await setReportingEnabled(enabled === true));
    } catch (cause) {
      return fail(cause);
    }
  });

  /**
   * A crash in the renderer. The message and stack arrive as strings and are
   * treated as untrusted text: the redactor runs over them in the main process
   * regardless of what the renderer did or did not do first.
   */
  ipcMain.handle(
    'reporting:report',
    async (_event, input: { name?: string; message?: string; stack?: string }): Promise<DesktopApiResult<boolean>> => {
      try {
        const error = new Error(String(input?.message ?? ''));
        error.name = String(input?.name ?? 'Error');
        error.stack = typeof input?.stack === 'string' ? input.stack : '';
        return ok(await reportError(error, 'renderer'));
      } catch (cause) {
        return fail(cause);
      }
    },
  );

  ipcMain.handle('app:version', () => ok({ version: app.getVersion(), platform: process.platform }));

  // Kindle Previewer (addendum 23 §9): where it is installed, and the EPUB opened in it.
  ipcMain.handle('app:kindlePreviewer', async (): Promise<DesktopApiResult<{ installed: boolean; path: string | null }>> => {
    try {
      return ok(await kindlePreviewerStatus());
    } catch (cause) {
      return fail(cause);
    }
  });
  ipcMain.handle('app:openInKindlePreviewer', async (_event, epubPath: string): Promise<DesktopApiResult<boolean>> => {
    try {
      const refusal = await openInKindlePreviewer(epubPath);
      return refusal ? { ok: false, error: refusal } : ok(true);
    } catch (cause) {
      return fail(cause);
    }
  });
};
