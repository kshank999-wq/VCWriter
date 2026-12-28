import { contextBridge, ipcRenderer, webFrame } from 'electron';
import type {
  Assignment,
  CaptureItem,
  DeepCheckAnswer,
  DeepCheckInput,
  AdaptationPartsAnswer,
  AdaptationPartsInput,
  EditCreditStanding,
  PhoneProjectName,
  Comment,
  DeskStanding,
  LearningAidKind,
  LearningSuggestion,
  MergeResult,
  PrintOptions,
  ProjectEntry,
  ProjectFile,
  ProjectFormat,
  RoomMaster,
  RoomRole,
  ProjectFolder,
  SaveKind,
  SceneVerdict,
  Seat,
  Standing,
  UpdateDecision,
  LanguagePack,
  LanguagePackInfo,
  PackCatalog,
} from '@vcwriter/domain';

/**
 * The only bridge between the renderer and the operating system.
 *
 * Each method is an explicit, typed channel. Nothing generic is exposed — no
 * `invoke(channel, ...)` escape hatch — so the renderer's reach is exactly this
 * list and no more.
 */

/** A note in Recently deleted (addendum 27 §34). */
export interface DeletedNoteSummary {
  id: string;
  text: string;
  capturedAt: string | null;
  filedInto: string | null;
  deletedAt: string;
  daysLeft: number;
}

export interface DesktopApiResult<T> {
  ok: boolean;
  data?: T;
  error?: string;
  /** Why a save was refused (addendum 29 §12): open elsewhere, or changed since. */
  code?: 'held' | 'changed';
  heldBy?: ProjectHolder;
}

/** Whoever else has a project open (addendum 29 §12). */
export interface ProjectHolder {
  computer: string;
  sameComputer: boolean;
  openedAt: string;
  beatAt: string;
}

/**
 * Where a save-as went on the writer's computer, where that is not the path
 * itself (addendum 29 §8): in the browser the path is the library's key, and
 * the file the writer chose is somewhere else, said in words.
 */
export interface SavedPlace {
  place: string;
  /** Whether later saves keep writing it. */
  live: boolean;
}

export interface OpenResult {
  path: string;
  file: ProjectFile;
  contentHash: string;
  /** Open somewhere else already: this window has it read-only (addendum 29 §12). */
  heldBy?: ProjectHolder;
}

export interface SnapshotSummary {
  id: string;
  path: string;
  createdAt: string;
  sizeBytes: number;
  /** Why the recovery point exists, so the writer can find the right one. */
  reason: 'autosave' | 'manual' | 'pre_migration' | 'pre_sync' | 'pre_transfer';
  /**
   * What this point is called, where it has a name.
   *
   * A local recovery point has none — it was taken by a timer and a date is
   * the only true thing to say about it. A Writers Room version does: *First
   * Draft*, *Room Pass*, *Network Notes* (addendum 07 §9), and the name is the
   * one thing a writer will actually look for in the list.
   */
  label?: string;
}

/**
 * The room this window is working in (addendum 07 §6).
 *
 * The seats are the whole of it: a record in the document names an author and
 * nothing else, and the colour, the name and the initials are read through
 * here every time they are drawn.
 */
export interface RoomIdentity {
  roomId: string;
  roomName: string;
  role: RoomRole | null;
  /** This writer's own seat — who is *reading*. */
  you: Seat | null;
  /**
   * Whose draft this window holds, which is not always the reader's.
   *
   * A page of Jo's draft is stamped JC whoever is looking at it (§6.1), so the
   * stamp and the bar read this and never `you`.
   */
  author: Seat | null;
  seats: Seat[];
  /** Whether this window holds the room's master or somebody's own draft. */
  showing: 'master' | 'contribution';
  /** A recorded version is read-only: it cannot be changed once it exists (§9). */
  readOnly: boolean;
  /** What this window is, in words — *Jo Calder — First pass* (§3.4). */
  label: string;
  /**
   * What the room has asked of whom (addendum 07 §8).
   *
   * Carried with the identity rather than fetched on its own, for the same
   * reason the seats are: a badge beside a scene needs the room's colours *and*
   * the room's asks to draw one thing, and two requests would draw it twice.
   *
   * **Never a lock.** Nothing in the renderer refuses an edit on the strength
   * of one; it is drawn, and that is all.
   */
  assignments: Assignment[];
  /**
   * What the room has said, and about what (addendum 07 §14).
   *
   * Carried with the identity for the third time and the same reason as the
   * seats and the assignments: a badge beside a scene needs all three to draw
   * one row, and three requests would draw it three times.
   */
  comments: Comment[];
}

export interface VcWriterApi {
  createProject(input: {
    title: string;
    format: ProjectFormat;
    author?: string;
    logline?: string;
    /**
     * A document to make the project **from**, rather than an empty one
     * (addendum 33 §10). An import is a project arriving, so it lands in a
     * file of its own; without this it was adopted into the open project's
     * file, which overwrote whatever was in it.
     */
    file?: ProjectFile;
  }): Promise<DesktopApiResult<OpenResult>>;
  openProject(): Promise<DesktopApiResult<OpenResult>>;
  openProjectAtPath(path: string): Promise<DesktopApiResult<OpenResult>>;
  saveProject(input: {
    path: string;
    file: ProjectFile;
    previousHash?: string;
    snapshot?: boolean;
  }): Promise<DesktopApiResult<{ contentHash: string; written: boolean }>>;
  /**
   * **One project, open in one place** (addendum 29 §12). Ask again for a
   * project this window has read-only — `force` takes it from a computer the
   * writer knows is closed — and get the file as it is now. Absent where a
   * project is not a file on a shared drive.
   */
  claimProject?(input: { path: string; force?: boolean }): Promise<DesktopApiResult<OpenResult>>;
  /** The project is closed here; other computers may have it. */
  releaseProject?(): Promise<DesktopApiResult<true>>;
  /** Who has this project open, if anyone else does now (§12): a quiet look, taking nothing. */
  projectHeldBy?(path: string): Promise<DesktopApiResult<{ computer: string; sameComputer: boolean; openedAt: string; beatAt: string } | null>>;
  /**
   * A yes-or-no question in the system's own dialog. In place of the page's
   * `confirm()`, which on Windows can leave text boxes without a caret
   * afterwards (from Ken, December 2026).
   */
  ask?(input: { message: string; detail?: string; yes: string; no: string }): Promise<boolean>;
  /** Another computer took the project over while it was open here. */
  onProjectLost?(handler: (lost: { path: string; heldBy: ProjectHolder }) => void): () => void;
  /**
   * Write the whole document somewhere else (addendum 29 §1).
   *
   * **One method for both acts**, because they differ only in which file the
   * writer is in afterwards, and that is the renderer's to act on rather than
   * the host's to decide — so the host is asked the same question either way
   * and answers with where it landed. `kind` reaches the host only so a copy
   * can be titled as one and the dialog can suggest the right name.
   *
   * What *where* means is the host's own: a folder and a file name on the
   * desktop, the browser's own library in the preview. Neither is sniffed for
   * (`window.vcwriter` is deliberately identical in both), which is why the
   * result carries the `path` it used and the screen says it back rather than
   * composing a sentence about a place it assumed.
   */
  saveProjectAs(input: {
    kind: SaveKind;
    file: ProjectFile;
    suggestedName?: string;
    /** Where the project being saved lives now: the dialog opens in its folder. */
    fromPath?: string;
  }): Promise<DesktopApiResult<OpenResult & { where?: SavedPlace }>>;
  /**
   * Where new projects go, and whether this host can be asked for somewhere
   * else (addendum 34).
   *
   * **What a place is, is the host's** (`saveProjectAs`'s own rule): a folder
   * on the desktop, nothing at all in the browser, which keeps projects in its
   * own storage. The renderer asks and says back what it is told rather than
   * sniffing which host it is in — `window.vcwriter` is deliberately identical
   * in both.
   */
  projectsFolder(): Promise<DesktopApiResult<ProjectFolder>>;
  /**
   * Ask for a different one. Dismissing the picker is not a failure: it comes
   * back with the folder unchanged, because the writer changed their mind and
   * nothing has moved.
   */
  chooseProjectsFolder(): Promise<DesktopApiResult<ProjectFolder>>;
  recentProjects(): Promise<DesktopApiResult<string[]>>;
  /**
   * Every project in the projects folder, newest first (addendum 34 §9): the
   * folder is shared across computers where recents are not.
   */
  projectsInFolder?(): Promise<
    DesktopApiResult<{ folder: string; projects: { path: string; title: string; format: string | null; modifiedAt: string }[]; notDownloaded: number }>
  >;
  /**
   * Every project this machine has, with enough about each to choose between
   * them: the title, when it was last written, how big it is (spec §4).
   *
   * Not `recentProjects`, which is a list of paths and right for what it does.
   * A list somebody deletes from has to say what each one *is*.
   */
  listProjects(): Promise<DesktopApiResult<ProjectEntry[]>>;
  /**
   * Another project, read without opening it (addendum 42 §10): where
   * extracts are about to be sent. Nothing about the open project changes,
   * and it is not added to the recent list.
   */
  readProject(path: string): Promise<DesktopApiResult<OpenResult>>;
  /**
   * Choose a project anywhere, for extracts to be sent to (addendum 42 §11):
   * its path, or null where the picker was dismissed. Nothing is opened. In
   * the browser the chosen file is copied into the browser's own library,
   * which is where its projects live, and that copy's path comes back.
   */
  pickProject(): Promise<DesktopApiResult<{ path: string } | null>>;
  /**
   * Write into that project what was sent to it. Refused when the file has
   * changed since `readProject` (`expectedHash`), so nothing written there in
   * the meantime is overwritten; a recovery point of it is taken first.
   */
  sendIntoProject(input: { path: string; file: ProjectFile; expectedHash: string }): Promise<DesktopApiResult<{ contentHash: string }>>;
  /**
   * Novel to screenplay: write the linked screenplay file, only if it is still
   * what was last read (`expectedHash`; null for a new file the writer chose),
   * and never into one somebody has open.
   */
  writeLinkedProject?(input: { path: string; file: ProjectFile; expectedHash: string | null }): Promise<DesktopApiResult<{ contentHash: string }>>;
  /** Where to save a new project file, asked in the system's dialog. */
  pickSavePath?(input: { suggestedName: string }): Promise<DesktopApiResult<string | null>>;
  /**
   * Take one away. The only thing in the application that cannot be undone,
   * which is why the interface asks first and this does not.
   *
   * `recoverable` says what happened: on the desktop the file goes to the
   * platform's bin and can be put back, so the writer is told where to look.
   */
  deleteProject(path: string): Promise<DesktopApiResult<{ deleted: boolean; recoverable: boolean }>>;
  listSnapshots(path: string): Promise<DesktopApiResult<SnapshotSummary[]>>;
  restoreSnapshot(input: { path: string; snapshotId: string }): Promise<DesktopApiResult<OpenResult>>;
  /** Returns null when the writer cancelled the save dialog. */
  exportPdf(input: {
    file: ProjectFile;
    options?: PrintOptions;
    /**
     * Which document: the manuscript, the AV sheet, the board (addendum 05
     * §8), the Story Grid (addendum 04 §8) or an outline (addendum 06 §12).
     * Omitted means the script — and a short-form project prints its sheet
     * whatever is asked for, because it has no script to print instead.
     */
    kind?: 'script' | 'sheet' | 'board' | 'grid' | 'outline' | 'one-sheet' | 'narrative' | 'book' | 'document' | 'bins' | 'map';
    /** Which outline, when there is more than one. Left out, it is the first. */
    outlineId?: string;
    /**
     * The book, already drawn (addendum 20 §4). The one document whose markup
     * the renderer hands over rather than the main process building it: its
     * pages exist only where the type was measured, which is the renderer.
     * The window that prints it still runs with scripts off.
     */
    html?: string;
    /** The paper for the book: the trim, in inches. */
    paper?: { width: number; height: number };
    /**
     * Where the file went, and how many pages it came to. **`path` is null
     * where nothing has been written** — a browser cannot make a PDF itself,
     * so it opens the document in a window and saving it is the writer's
     * press (addendum 20 §9ah); null for the whole result still means the
     * writer cancelled. One reading says what either answer means
     * (`sayExport` in `printing.ts`), so no screen writes its own.
     */
  }): Promise<DesktopApiResult<{ path: string | null; pageCount: number } | null>>;
  /**
   * Write an export's files into a folder of their own (addendum 23 §7): the
   * writer picks where, the folder is made there, and every file goes in.
   * Null when the writer cancelled.
   */
  saveExport(input: {
    folderName: string;
    files: { name: string; bytes: Uint8Array; mediaType: string }[];
  }): Promise<DesktopApiResult<{ folder: string; paths: string[] } | null>>;
  /**
   * Save one file the writer names (addendum 38 §7): a Word export. The
   * writer picks where; null when they cancelled.
   */
  saveFile(input: {
    name: string;
    bytes: Uint8Array;
    mediaType: string;
    /** What the save dialog offers it as: *Word document*, `docx`. */
    kind: { name: string; extension: string };
  }): Promise<DesktopApiResult<{ path: string } | null>>;
  print(input: {
    file: ProjectFile;
    options?: PrintOptions;
    kind?: 'script' | 'sheet' | 'board' | 'grid' | 'outline' | 'one-sheet' | 'narrative' | 'book' | 'document' | 'bins' | 'map';
    outlineId?: string;
    html?: string;
    paper?: { width: number; height: number };
  }): Promise<DesktopApiResult<boolean>>;
  appInfo(): Promise<DesktopApiResult<{ version: string; platform: string }>>;
  /**
   * Whether Amazon's Kindle Previewer is on this computer (addendum 23 §9),
   * and opening an exported EPUB in it. Absent in the browser, where there
   * is no computer to look on; the panel then says KDP recommends it.
   */
  kindlePreviewer?(): Promise<DesktopApiResult<{ installed: boolean; path: string | null }>>;
  openInKindlePreviewer?(epubPath: string): Promise<DesktopApiResult<boolean>>;

  /**
   * Whether this bridge has exactly one project and should open it on start.
   *
   * True in a Writers Room, where the project is decided before the page loads
   * and there is nothing to pick: opening the room *is* opening it (addendum
   * 07 §5). Absent on the desktop and in the plain preview, where a writer has
   * files and choosing between them is the first thing they do.
   */
  autoOpen?(): boolean;

  /**
   * Who is in this room, where this window is in one (addendum 07 §6).
   *
   * Absent on the desktop and in the plain preview, which is the honest answer
   * rather than an empty room: a script written alone has no contributors and
   * nothing to colour.
   */
  roomIdentity?(): Promise<DesktopApiResult<RoomIdentity>>;

  /**
   * This writer's name on the work they have just made (addendum 07 §6).
   *
   * Called on every edit, and absent everywhere but a room — a script written
   * alone has one author and nothing to attribute. Only records that were not
   * in the draft when it opened are touched, and a record that is already
   * signed is never re-signed.
   */
  signWork?(file: ProjectFile): ProjectFile;

  /**
   * Send this draft for review (addendum 07 §10).
   *
   * **One button, and what you are looking at decides where it goes**: the
   * Script to the review queue, research and ideas to the brainstorming room.
   * A point on the line is recorded and *that* is what goes — nothing is
   * copied out of the writer's draft, and their desk is untouched.
   *
   * Absent outside a room, where there is nobody to submit to.
   */
  submitWork?(input: {
    kind: 'script' | 'research';
    note: string;
    /** The assignment this answers; left out for the writer's own work (addendum 07 §28). */
    assignmentId?: string | null;
  }): Promise<DesktopApiResult<{ label: string; at: string }>>;
  /**
   * The writer's open assignments in this room, for Submit's *What is it for?*
   * (addendum 07 §28). Absent outside a room.
   */
  myAssignments?(): Promise<DesktopApiResult<Array<{ id: string; title: string; dueOn: string | null }>>>;
  /**
   * The room's master, read only (addendum 07 §31): its version, the master
   * version this draft was made from, and its document when asked. Absent
   * outside a room.
   */
  roomMaster?(input?: { withText?: boolean }): Promise<
    DesktopApiResult<{ versionId: string | null; label: string; baseVersionId: string | null; file: unknown | null }>
  >;

  // Sync is optional: a writer who never signs in has a fully working desktop
  // application whose projects live in files.
  accountStatus(): Promise<DesktopApiResult<AccountStatus>>;
  requestSignInCode(email: string): Promise<DesktopApiResult<true>>;
  verifySignInCode(input: { email: string; code: string }): Promise<DesktopApiResult<AccountStatus>>;
  signOut(): Promise<DesktopApiResult<true>>;
  syncProject(input: { file: ProjectFile; path?: string }): Promise<DesktopApiResult<SyncOutcome>>;
  /**
   * The Writers Room, from the desktop (addendum 07 §14).
   *
   * **Three doors, and none of them is an overwrite.** `roomStanding` says
   * where this copy is against the room's master in §14's own four words;
   * `contributeToRoom` sends work up, where it arrives as a contribution the
   * showrunner curates rather than as the master; `fetchRoomMaster` brings the
   * agreed draft down and *returns* it, leaving what to do with it to the
   * writer, because a fetch that silently replaced the file on disk would be
   * the same overwrite in the other direction.
   */
  roomStanding(input: {
    roomId: string;
    file: ProjectFile;
  }): Promise<DesktopApiResult<{ standing: Standing; master: RoomMaster; advice: string }>>;
  contributeToRoom(input: {
    roomId: string;
    file: ProjectFile;
    note?: string;
  }): Promise<DesktopApiResult<{ label: string; at: string }>>;
  fetchRoomMaster(input: {
    roomId: string;
  }): Promise<DesktopApiResult<{ file: ProjectFile; versionId: string | null; label: string }>>;
  listCaptures(projectId: string | null): Promise<DesktopApiResult<CaptureItem[]>>;
  resolveCapture(capture: CaptureItem): Promise<DesktopApiResult<true>>;
  /** Every note waiting on the phone, any project, with their names (addendum 27 §25). */
  listPhoneNotes(): Promise<DesktopApiResult<{ notes: CaptureItem[]; projects: PhoneProjectName[] }>>;
  /** The archive: notes filed or set aside (addendum 27 §25). */
  listArchivedNotes(): Promise<DesktopApiResult<CaptureItem[]>>;
  /** Delete notes: they go to Recently deleted for 30 days (addendum 27 §25, §34). */
  deleteCaptures(ids: string[]): Promise<DesktopApiResult<number>>;
  /** Recently deleted notes, restore and remove for good (addendum 27 §34). */
  listDeletedNotes?(): Promise<DesktopApiResult<DeletedNoteSummary[]>>;
  restoreDeletedNotes?(ids: string[]): Promise<DesktopApiResult<number>>;
  removeDeletedNotes?(ids: string[]): Promise<DesktopApiResult<number>>;
  reviewScene(input: {
    sceneText: string;
    position?: string;
    format: 'screenplay' | 'prose';
    language?: 'en' | 'es';
  }): Promise<DesktopApiResult<SceneVerdict>>;
  /** One run of the paid AI check (addendum 47). Findings only; never replacement text. */
  deepCheck?(input: DeepCheckInput): Promise<DesktopApiResult<DeepCheckAnswer>>;
  /** Phase 5 of the adaptation: AI labels for a chapter's paragraphs, paid in edit credits. */
  adaptationParts?(input: AdaptationPartsInput): Promise<DesktopApiResult<AdaptationPartsAnswer>>;
  /** The writer's edit-credit balance, in words. */
  editCredits?(): Promise<DesktopApiResult<EditCreditStanding>>;
  /** Whether a read can be asked for, and if not, what to tell the writer. */
  sceneReviewStatus(): Promise<DesktopApiResult<{ available: boolean; reason: string | null }>>;
  /**
   * One end-of-section learning aid (addendum 16 §10).
   *
   * **The shape is the permission**: there is no field here for the author's
   * own words, so what comes back can only ever be recorded as a suggestion.
   */
  suggestLearningAid(input: {
    kind: LearningAidKind;
    sectionText: string;
    sectionTitle: string;
  }): Promise<DesktopApiResult<LearningSuggestion>>;
  /** Whether one can be asked for, so the button is absent rather than broken. */
  learningAidStatus(): Promise<DesktopApiResult<{ available: boolean; reason: string | null }>>;
  /**
   * Name the groupings in a sitting's unsorted notes (addendum 26 §14a).
   *
   * **The shape is the permission**: passages and category names go up, names
   * and sentences come back. There is no field here for a card, a range or a
   * category id, so nothing that crosses this boundary can file anything.
   */
  suggestNoteCategories(input: {
    passages: string[];
    categories: string[];
  }): Promise<DesktopApiResult<Array<{ name: string; because: string }>>>;
  noteCategoriesStatus(): Promise<DesktopApiResult<{ available: boolean; reason: string | null }>>;
  /**
   * Send the project's one-sheet to somebody (master spec §4).
   *
   * Carries the **fields**, never the rendered page: the server builds the
   * markup, so nothing from here can become HTML in a message sent over
   * vc-writer.com's own domain.
   */
  sendOneSheet(input: {
    to: string;
    message: string;
    sheet: Record<string, string>;
  }): Promise<DesktopApiResult<true>>;

  // Licensing and updates (§3.3).
  /** An empty or absent serial activates on the signed-in account's own licence. */
  activateLicense(serial?: string): Promise<DesktopApiResult<ActivationResult>>;
  /** Whether this installation is activated; null where writing is not licensed (addendum 41 §10). */
  licenseActivated?(): Promise<DesktopApiResult<boolean | null>>;
  /**
   * What this machine last heard about its licence (addendum 32 §8).
   *
   * The **record** and not a live reading, and null where nothing has been
   * heard — a fresh install, a copy that has not signed in, an account with no
   * licence, or a host that does not licence writing at all. What follows from
   * it is `writingStanding`'s in the domain, so the desktop and the browser
   * cannot disagree about what a lapse means.
   *
   * `recheck` is the button's: it waits on vc-writer.com, where the ordinary
   * call answers from the record and asks behind the answer. Either way a
   * failure to reach the site changes nothing.
   */
  licenseStanding(recheck?: boolean): Promise<DesktopApiResult<DeskStanding | null>>;
  checkForUpdate(): Promise<DesktopApiResult<UpdateStatus>>;
  downloadUpdate(input: {
    expectedSha256: string;
    version: string;
  }): Promise<DesktopApiResult<{ path: string; version: string; verified: boolean }>>;
  /** What is sent with a comment: the version and the computer (addendum 50). */
  feedbackContext?(): Promise<DesktopApiResult<{ appVersion: string; platform: string; osVersion: string }>>;
  /** Help → Comments and suggestions (addendum 50). */
  sendFeedback?(input: {
    kind: 'feature' | 'workflow' | 'comment' | 'problem';
    message: string;
    mayContact: boolean;
    contactEmail: string;
    language: string;
    screen: string;
    format: string;
  }): Promise<DesktopApiResult<true>>;
  /** The language the main process says its messages in (addendum 49 §14). */
  setLanguage?(id: string): Promise<DesktopApiResult<true>>;
  /** Language packs kept on this computer, and what vc-writer.com offers (addendum 49 §13). */
  languagePacks?: {
    list(): Promise<DesktopApiResult<LanguagePackInfo[]>>;
    read(id: string): Promise<DesktopApiResult<LanguagePack | null>>;
    catalog(): Promise<DesktopApiResult<PackCatalog>>;
    download(id: string): Promise<DesktopApiResult<LanguagePackInfo>>;
    remove(id: string): Promise<DesktopApiResult<void>>;
    importFile(): Promise<DesktopApiResult<{ info: LanguagePackInfo; dropped: number }>>;
    exportTemplate(input: { json: string; name: string }): Promise<DesktopApiResult<{ path: string }>>;
  };
  /** Installs the downloaded update and quits for the installer; the error says why not. */
  installUpdate(): Promise<DesktopApiResult<true>>;
  /** The update setting, a download waiting, and how the last install went (read once). */
  updateState?(): Promise<DesktopApiResult<UpdateState>>;
  setAutomaticUpdates?(on: boolean): Promise<DesktopApiResult<true>>;
  /** The last update's installer, opened by hand (or the account page if it has gone). */
  openUpdateInstaller?(): Promise<DesktopApiResult<true>>;
  showUpdateLog?(): Promise<DesktopApiResult<true>>;
  /** How far the update download has got, 0..1. */
  onUpdateProgress?(listener: (fraction: number) => void): () => void;
  /** Whether the writer has opted in to sending error reports. Off by default. */
  reportingSettings(): Promise<DesktopApiResult<{ enabled: boolean }>>;
  setReporting(enabled: boolean): Promise<DesktopApiResult<{ enabled: boolean }>>;
  reportError(input: { name: string; message: string; stack: string }): Promise<DesktopApiResult<boolean>>;

  /**
   * Spelling, for a right-click menu the page draws itself (the beat editor's):
   * whether a word is misspelled and what it might be, and adding it to the
   * dictionary. Absent in the browser preview, which has no spellchecker to ask.
   */
  spelling?: {
    check(word: string): { misspelled: boolean; suggestions: string[] };
    addWord(word: string): Promise<boolean>;
    /** The spell checker's language (Windows; a Mac checks each word in its own). */
    setLanguage?(tag: string): Promise<boolean>;
  };

  /**
   * Natural voices for read-back (addendum 45): whether the model is
   * installed, fetching it on request with progress, removing it, and
   * speaking a line — mono samples at `sampleRate`. Absent in the browser
   * preview.
   */
  naturalVoices?: {
    status(): Promise<DesktopApiResult<{ installed: boolean; installing: boolean }>>;
    install(onProgress: (progress: { fraction: number; file: string }) => void): Promise<DesktopApiResult<{ installed: boolean; installing: boolean }>>;
    remove(): Promise<DesktopApiResult<{ installed: boolean; installing: boolean }>>;
    speak(input: { text: string; voice: string; speed: number }): Promise<DesktopApiResult<{ samples: Float32Array; sampleRate: number }>>;
    /** The background download at start-up, as it goes (addendum 45 §11). */
    onProgress?(listener: (progress: { fraction: number; file: string }) => void): () => void;
    /** The voices have arrived (or gone). */
    onChanged?(listener: () => void): () => void;
    /** Drop lines asked for and not yet made: the reading stopped. */
    cancel?(): Promise<DesktopApiResult<void>>;
    /** Load the model ahead of the first line. */
    warm?(): Promise<DesktopApiResult<void>>;
    /** This window starts reading: any other window's reading stops. */
    claim?(): Promise<DesktopApiResult<void>>;
    /** Another window started reading. */
    onClaimed?(listener: () => void): () => void;
  };

  /**
   * Dictation heard on this computer (addendum 05): whether the speech model
   * is installed, fetching it with progress, removing it, asking for the
   * microphone, and turning a stretch of 16 kHz mono sound into words.
   * Absent in the browser preview.
   */
  speech?: {
    status(): Promise<DesktopApiResult<{ installed: boolean; installing: boolean }>>;
    install(onProgress: (progress: { fraction: number; file: string }) => void): Promise<DesktopApiResult<{ installed: boolean; installing: boolean }>>;
    remove(): Promise<DesktopApiResult<{ installed: boolean; installing: boolean }>>;
    microphone(): Promise<DesktopApiResult<boolean>>;
    /** `fresh` starts a new go at dictating, so what was said before is not taken as context. */
    transcribe(samples: Float32Array, fresh?: boolean): Promise<DesktopApiResult<string>>;
  };

  /** Sections in windows of their own, and the link between them (§8). */
  panes: PaneApi;
  link: LinkApi;
  /** The native application menu (§13). */
  menu: MenuApi;
}

/**
 * The menus are described in the renderer and built natively here, so the
 * two can never say different things. `install` hands over that description
 * and which items are ticked; `onCommand` is how the choice comes back.
 */
export interface MenuApi {
  /** `labels`: the platform's own items (Undo, Quit…) in the writer's language. */
  install(input: { menus: unknown; checked: string[]; labels?: Record<string, string> }): Promise<DesktopApiResult<true>>;
  onCommand(handler: (command: string) => void): () => void;
  /** True when the main process is drawing the real menu, so the in-app bar stands down. */
  native(): boolean;
}

/**
 * Moving a section of the workspace to a window of its own — and, from there,
 * to another monitor. A pane key is `script`, `research`, `viewer`, `tracks`,
 * or `beat:<id>`; beats key on their own id so two can be open at once.
 */
export interface PaneApi {
  open(pane: string): Promise<DesktopApiResult<true>>;
  close(pane: string): Promise<DesktopApiResult<true>>;
  list(): Promise<DesktopApiResult<string[]>>;
  /** Told whenever a section is taken out or put back. Returns an unsubscribe. */
  onChanged(handler: (panes: string[]) => void): () => void;
  /** Which section this window *is*, or null in the workspace itself. */
  self(): string | null;
  /** Bring the workspace window forward: a Go pressed on another monitor lands where it can be seen. */
  focusWorkspace?(): Promise<DesktopApiResult<true>>;
}

/**
 * The document link. The main process relays these messages between windows
 * and never reads them; what they mean is agreed in the renderer (`link.ts`).
 */
export interface LinkApi {
  send(message: Record<string, unknown>): void;
  subscribe(handler: (message: Record<string, unknown>) => void): () => void;
}

export interface ActivationResult {
  activated: boolean;
  reason?: string;
  message?: string;
}

export interface UpdateStatus {
  decision: UpdateDecision;
  currentVersion: string;
}

export interface UpdateState {
  currentVersion: string;
  automatic: boolean;
  ready: string | null;
  report: { outcome: 'installed' | 'failed'; version: string; reason: string | null; log: string | null; installer: boolean } | null;
}

export interface AccountStatus {
  configured: boolean;
  signedIn: boolean;
  email: string | null;
}

export interface SyncOutcome {
  merged: ProjectFile;
  conflicts: MergeResult['conflicts'];
  summary: MergeResult['summary'];
  syncedAt: string;
}

const api: VcWriterApi = {
  createProject: (input) => ipcRenderer.invoke('project:create', input),
  openProject: () => ipcRenderer.invoke('project:open'),
  openProjectAtPath: (path) => ipcRenderer.invoke('project:openPath', path),
  saveProject: (input) => ipcRenderer.invoke('project:save', input),
  claimProject: (input) => ipcRenderer.invoke('project:claim', input),
  releaseProject: () => ipcRenderer.invoke('project:release'),
  projectHeldBy: (path) => ipcRenderer.invoke('project:heldBy', path),
  ask: (input) => ipcRenderer.invoke('dialog:ask', input),
  onProjectLost(handler) {
    const listener = (_event: unknown, lost: { path: string; heldBy: ProjectHolder }) => handler(lost);
    ipcRenderer.on('project:lost', listener);
    return () => ipcRenderer.off('project:lost', listener);
  },
  saveProjectAs: (input) => ipcRenderer.invoke('project:saveAs', input),
  projectsFolder: () => ipcRenderer.invoke('project:home'),
  chooseProjectsFolder: () => ipcRenderer.invoke('project:chooseHome'),
  recentProjects: () => ipcRenderer.invoke('project:recents'),
  projectsInFolder: () => ipcRenderer.invoke('project:inFolder'),
  listProjects: () => ipcRenderer.invoke('project:list'),
  readProject: (path) => ipcRenderer.invoke('project:read', path),
  pickProject: () => ipcRenderer.invoke('project:pick'),
  sendIntoProject: (input) => ipcRenderer.invoke('project:sendInto', input),
  writeLinkedProject: (input) => ipcRenderer.invoke('project:writeLinked', input),
  pickSavePath: (input) => ipcRenderer.invoke('project:pickSavePath', input),
  deleteProject: (path: string) => ipcRenderer.invoke('project:delete', path),
  listSnapshots: (path) => ipcRenderer.invoke('project:snapshots', path),
  restoreSnapshot: (input) => ipcRenderer.invoke('project:restoreSnapshot', input),
  exportPdf: (input) => ipcRenderer.invoke('project:exportPdf', input),
  saveExport: (input) => ipcRenderer.invoke('project:saveExport', input),
  saveFile: (input) => ipcRenderer.invoke('project:saveFile', input),
  print: (input) => ipcRenderer.invoke('project:print', input),
  appInfo: () => ipcRenderer.invoke('app:version'),
  kindlePreviewer: () => ipcRenderer.invoke('app:kindlePreviewer'),
  openInKindlePreviewer: (epubPath) => ipcRenderer.invoke('app:openInKindlePreviewer', epubPath),
  accountStatus: () => ipcRenderer.invoke('cloud:status'),
  requestSignInCode: (email) => ipcRenderer.invoke('cloud:requestCode', email),
  verifySignInCode: (input) => ipcRenderer.invoke('cloud:verifyCode', input),
  signOut: () => ipcRenderer.invoke('cloud:signOut'),
  syncProject: (input) => ipcRenderer.invoke('cloud:sync', input),
  roomStanding: (input) => ipcRenderer.invoke('room:standing', input),
  contributeToRoom: (input) => ipcRenderer.invoke('room:contribute', input),
  fetchRoomMaster: (input) => ipcRenderer.invoke('room:fetchMaster', input),
  listCaptures: (projectId) => ipcRenderer.invoke('cloud:captures', projectId),
  resolveCapture: (capture) => ipcRenderer.invoke('cloud:resolveCapture', capture),
  listPhoneNotes: () => ipcRenderer.invoke('cloud:phoneNotes'),
  listArchivedNotes: () => ipcRenderer.invoke('cloud:archivedNotes'),
  deleteCaptures: (ids) => ipcRenderer.invoke('cloud:deleteCaptures', ids),
  listDeletedNotes: () => ipcRenderer.invoke('cloud:deletedNotes'),
  restoreDeletedNotes: (ids) => ipcRenderer.invoke('cloud:restoreDeletedNotes', ids),
  removeDeletedNotes: (ids) => ipcRenderer.invoke('cloud:removeDeletedNotes', ids),
  reviewScene: (input) => ipcRenderer.invoke('cloud:reviewScene', input),
  sceneReviewStatus: () => ipcRenderer.invoke('cloud:sceneReviewStatus'),
  deepCheck: (input) => ipcRenderer.invoke('cloud:deepCheck', input),
  adaptationParts: (input) => ipcRenderer.invoke('cloud:adaptationParts', input),
  editCredits: () => ipcRenderer.invoke('cloud:editCredits'),
  suggestLearningAid: (input) => ipcRenderer.invoke('cloud:suggestLearningAid', input),
  learningAidStatus: () => ipcRenderer.invoke('cloud:learningAidStatus'),
  suggestNoteCategories: (input) => ipcRenderer.invoke('cloud:suggestNoteCategories', input),
  noteCategoriesStatus: () => ipcRenderer.invoke('cloud:noteCategoriesStatus'),
  sendOneSheet: (input) => ipcRenderer.invoke('cloud:sendOneSheet', input),
  activateLicense: (serial) => ipcRenderer.invoke('license:activate', serial),
  licenseActivated: () => ipcRenderer.invoke('license:activated'),
  licenseStanding: (recheck) => ipcRenderer.invoke('license:standing', recheck === true),
  checkForUpdate: () => ipcRenderer.invoke('update:check'),
  downloadUpdate: (input) => ipcRenderer.invoke('update:download', input),
  installUpdate: () => ipcRenderer.invoke('update:install'),
  sendFeedback: (input) => ipcRenderer.invoke('feedback:send', input),
  feedbackContext: () => ipcRenderer.invoke('feedback:context'),
  setLanguage: (id) => ipcRenderer.invoke('i18n:setLanguage', id),
  languagePacks: {
    list: () => ipcRenderer.invoke('packs:list'),
    read: (id) => ipcRenderer.invoke('packs:read', id),
    catalog: () => ipcRenderer.invoke('packs:catalog'),
    download: (id) => ipcRenderer.invoke('packs:download', id),
    remove: (id) => ipcRenderer.invoke('packs:remove', id),
    importFile: () => ipcRenderer.invoke('packs:importFile'),
    exportTemplate: (input) => ipcRenderer.invoke('packs:exportTemplate', input),
  },
  updateState: () => ipcRenderer.invoke('update:state'),
  setAutomaticUpdates: (on) => ipcRenderer.invoke('update:setAutomatic', on),
  openUpdateInstaller: () => ipcRenderer.invoke('update:openInstaller'),
  showUpdateLog: () => ipcRenderer.invoke('update:showLog'),
  onUpdateProgress: (listener) => {
    const handler = (_event: unknown, fraction: number) => listener(fraction);
    ipcRenderer.on('update:progress', handler);
    return () => {
      ipcRenderer.removeListener('update:progress', handler);
    };
  },
  reportingSettings: () => ipcRenderer.invoke('reporting:get'),
  setReporting: (enabled) => ipcRenderer.invoke('reporting:set', enabled),
  reportError: (input) => ipcRenderer.invoke('reporting:report', input),

  panes: {
    open: (pane) => ipcRenderer.invoke('panes:open', pane),
    close: (pane) => ipcRenderer.invoke('panes:close', pane),
    list: () => ipcRenderer.invoke('panes:list'),
    focusWorkspace: () => ipcRenderer.invoke('panes:focusWorkspace'),
    onChanged(handler) {
      const listener = (_event: unknown, panes: string[]) => handler(panes);
      ipcRenderer.on('panes:changed', listener);
      return () => ipcRenderer.off('panes:changed', listener);
    },
    // Which section this window is, from the URL the main process opened it
    // with. The workspace has no `pane`, so it gets null. The preload is
    // compiled against Node's types, hence the reach for the window's own.
    self: () => {
      const search = (globalThis as { location?: { search?: string } }).location?.search ?? '';
      return new URLSearchParams(search).get('pane');
    },
  },

  menu: {
    install: (input) => ipcRenderer.invoke('menu:install', input),
    onCommand(handler) {
      const listener = (_event: unknown, command: string) => handler(command);
      ipcRenderer.on('menu:command', listener);
      return () => ipcRenderer.off('menu:command', listener);
    },
    // Only a Mac keeps its menus outside the window; everywhere else the bar
    // in the window is the one the writer uses.
    native: () => process.platform === 'darwin',
  },

  spelling: {
    check: (word) => {
      const misspelled = word.trim().length > 0 && webFrame.isWordMisspelled(word);
      return { misspelled, suggestions: misspelled ? webFrame.getWordSuggestions(word).slice(0, 6) : [] };
    },
    addWord: (word) => ipcRenderer.invoke('spelling:add', word),
    setLanguage: (tag) => ipcRenderer.invoke('spelling:language', tag),
  },

  naturalVoices: {
    status: () => ipcRenderer.invoke('naturalVoices:status'),
    async install(onProgress) {
      const listener = (_event: unknown, progress: { fraction: number; file: string }) => onProgress(progress);
      ipcRenderer.on('naturalVoices:progress', listener);
      try {
        return await ipcRenderer.invoke('naturalVoices:install');
      } finally {
        ipcRenderer.off('naturalVoices:progress', listener);
      }
    },
    remove: () => ipcRenderer.invoke('naturalVoices:remove'),
    speak: (input) => ipcRenderer.invoke('naturalVoices:speak', input),
    onProgress(listener) {
      const handler = (_event: unknown, progress: { fraction: number; file: string }) => listener(progress);
      ipcRenderer.on('naturalVoices:progress', handler);
      return () => ipcRenderer.off('naturalVoices:progress', handler);
    },
    onChanged(listener) {
      const handler = () => listener();
      ipcRenderer.on('naturalVoices:changed', handler);
      return () => ipcRenderer.off('naturalVoices:changed', handler);
    },
    cancel: () => ipcRenderer.invoke('naturalVoices:cancel'),
    warm: () => ipcRenderer.invoke('naturalVoices:warm'),
    claim: () => ipcRenderer.invoke('naturalVoices:claim'),
    onClaimed(listener) {
      const handler = () => listener();
      ipcRenderer.on('naturalVoices:claimed', handler);
      return () => ipcRenderer.off('naturalVoices:claimed', handler);
    },
  },

  speech: {
    status: () => ipcRenderer.invoke('speech:status'),
    async install(onProgress) {
      const listener = (_event: unknown, progress: { fraction: number; file: string }) => onProgress(progress);
      ipcRenderer.on('speech:progress', listener);
      try {
        return await ipcRenderer.invoke('speech:install');
      } finally {
        ipcRenderer.off('speech:progress', listener);
      }
    },
    remove: () => ipcRenderer.invoke('speech:remove'),
    microphone: () => ipcRenderer.invoke('speech:microphone'),
    transcribe: (samples, fresh) => ipcRenderer.invoke('speech:transcribe', samples, fresh === true),
  },

  link: {
    send: (message) => ipcRenderer.send('link:send', message),
    subscribe(handler) {
      const listener = (_event: unknown, message: Record<string, unknown>) => handler(message);
      ipcRenderer.on('link:message', listener);
      return () => ipcRenderer.off('link:message', listener);
    },
  },
};

contextBridge.exposeInMainWorld('vcwriter', api);
