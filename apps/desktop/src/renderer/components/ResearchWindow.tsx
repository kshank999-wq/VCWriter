import { tr } from '../i18n/rich';
import { ContextMenu } from './ContextMenu';
import { N_, t, useLanguage } from '../i18n';
import { subWords } from '../nouns';
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { RoomSave } from './RoomSave';
import { RoomFormat } from './RoomFormat';
import {
  deleteResearchItem,
  describeDeleting,
  graveyardCount,
  removeCharacter,
  removeTrack,
  archiveTrack,
  dissolveTrack,
  folderRemoval,
  trackRemoval,
  motifsInOrder,
  themesInOrder,
  threadsInOrder,
  addCharacter,
  addResearchCategory,
  addResearchItem,
  approveCapture,
  groupOffer,
  openGroupFolder,
  castByCategory,
  cuesWithoutCharacter,
  notedCast,
  characterBoard,
  inboxGroups,
  rejectCapture,
  suggestRouting,
  captureKeyName,
  repairCaptureTitles,
  trackKindSchema,
  tracksInOrder,
  markResearchUsed,
  moveResearchItem,
  unfileNote,
  ref,
  removeResearchCategory,
  reparentResearchCategory,
  researchItemsIn,
  researchTree,
  restoreResearchItem,
  setResearchArchived,
  updateTrack,
  updateResearchCategory,
  updateResearchItem,
  contentsShelf,
  isInstructional,
  isProseFormat,
  living,
  locationsInOrder,
  setupsBoard,
  nounsFor,
  type ApprovalDecision,
  type BeatId,
  type CaptureItem,
  type Character,
  type Track,
  type CharacterId,
  type ProjectFile,
  type OutlineFolder,
  type ProjectFormat,
  type ResearchCategoryId,
  type ResearchFolder,
  type ResearchItem,
  type ResearchItemId,
  type StoryMarkerId,
  type ResearchView,
  WORK_STANDING_WORDS,
  reviewRows,
  type SaveKind,
  isWordProcessor,
  fileNoteUnder,
  noteUsed,
  outlineFolders,
  foldFolders,
  importFiles,
  type NotePlace,
  beatForPlace,
  placeInScene,
  placeTraitInScene,
  placedAt,
  type CharacterTraitId,
} from '@vcwriter/domain';
import { PopOutButton } from './PopOutButton';
import { InlineText } from './InlineText';
import { RelatedPanel } from './RelatedPanel';
import { SetupsPanel } from './SetupsPanel';
import { GraphicsPanel } from './GraphicsPanel';
import { ContentsPanel } from './ContentsPanel';
import { ReferencesPanel } from './citations/ReferencesPanel';
import { NoteDialog } from './NoteDialog';
import { NoteRewrite } from './NoteRewrite';
import { OutlineSidebar } from './OutlineSidebar';
import { ResearchFolderView } from './ResearchFolderView';
import { useMovedDialog } from '../use-moved-dialog';
import { ChapterPageDialog } from './ChapterPageDialog';
import { GraveyardPanel } from './GraveyardPanel';
import { ImportNotesPanel, readOne } from './ImportNotesPanel';
import { LinksTimeline } from './LinksTimeline';
import { LocationsPanel } from './LocationsPanel';
import { StoryLinksList } from './StoryLinksList';
import { ToPlace, type Placing } from './ToPlace';
import { ThemesPanel } from './ThemesPanel';
import { CastPanel } from './CastPanel';
import { CharacterCreator, type CreatorTab } from './CharacterCreator';
import { CharacterMap } from './CharacterMap';
import { MobileInbox } from './MobileInbox';
import { usePhoneNotes } from '../phone-notes';
import { NoteArchive, PhoneGroups, RecentlyDeletedNotes } from './PhoneTransfer';
import { CharacterReview, type ReviewMode } from './CharacterReview';
import { useModal } from '../use-modal';

interface ResearchWindowProps {
  file: ProjectFile;
  open: boolean;
  /** Which view to land on, when something sent the writer here to look. */
  openOn?: ResearchView;
  /**
   * Which of this room's own screens to land on (addendum 33). File ▸ Import
   * routes notes and pictures here rather than building a second importer on
   * a menu: this room already has the one that works.
   */
  openAt?: ResearchAt;
  /** A link clicked on a timeline: Research opens at Links with it lit. */
  focusLink?: { id: string; nonce: number } | null;
  /** The beat being written, so material can be marked used where it landed. */
  currentBeatId: BeatId | null;
  onClose(): void;
  onUpdate(mutate: (current: ProjectFile) => ProjectFile): void;
  /** Move research into a window of its own, for a second monitor (§8). */
  onPopOut?(): void;
  /**
   * Save the project somewhere else, from in here (addendum 29 §2). A room
   * covers the menu bar, so without this the two acts are reachable only by a
   * shortcut nobody can see. Absent where a host hands nothing down.
   */
  onSaveAs?(kind: SaveKind): void;
  /** Open the Note Sorter, which Research now holds the way in to. */
  onOpenSorter?(): void;
  /**
   * Go and look at a passage. Given by the workspace, where there is a script
   * beside this to go to; absent in the popped-out window, which has none.
   */
  onGoToBeat?(beatId: BeatId): void;
}

/** What the side menu can be pointed at. */
type Selection =
  | { kind: 'view'; view: ResearchView }
  | { kind: 'folder'; id: ResearchCategoryId }
  | { kind: 'plots' }
  /**
   * **Links & threads** (from Ken: *I don't see a way to create a link or a
   * thread… we need a screen or a button that takes us to where we can have
   * our links and our threads, which is often set up in payoffs and arcs*):
   * the story's wiring in one place, a tab each.
   */
  | { kind: 'wiring' }
  | { kind: 'setups' }
  /** Themes and motifs (addendum 12), one screen with two tabs inside it. */
  | { kind: 'thematics' }
  /** The location library (addendum 14). */
  | { kind: 'locations' }
  /** The story-relationship timeline (addendum 15) — every track at once. */
  | { kind: 'links' }
  /** The graphics library (addendum 16 §9): every prose format's, since a novel has plates. */
  | { kind: 'graphics' }
  /** Bringing notes and pictures in (addendum 16 §4). Instructional books only. */
  | { kind: 'importer' }
  /** The relationship mind map (addendum 08 §12) — a view of the whole cast. */
  | { kind: 'charmap' }
  /** Search, filters and the review modes (addendum 08 §18). */
  | { kind: 'review' }
  /** What the phone caught, waiting to be placed (addendum 09 §9). */
  | { kind: 'mobile' }
  /** What has been deleted and can still be put back (addendum 24). */
  | { kind: 'graveyard' }
  /**
   * The book's chapters and sections, and what is filed under each
   * (addendum 28 §4). Instructional books only, and it **defines nothing** —
   * the chapters are the Outliner's and this is a reading of them.
   */
  | { kind: 'contents' }
  /** The Reference Library (addendum 43): an instructional book's sources and how it cites them. */
  | { kind: 'references' }
  /**
   * Somebody open in the Character Creator (addendum 08 §5).
   *
   * The Creator is a **selection** rather than a thing laid over one, and that
   * is the whole of why it stays put: the side menu can be pointed at a person
   * the same way it is pointed at a folder, so leaving them is clicking
   * something else and coming back is clicking them again.
   */
  | { kind: 'creator'; id: CharacterId };

/**
 * The four views, named for the format.
 *
 * *Used in the script* is exactly the phrasing §14 forbids on a book, so the
 * label reads the noun table rather than saying a word of its own — the same
 * rule every other surface follows since addendum 16 §1.
 */
const viewsFor = (format: ProjectFormat): ReadonlyArray<{ view: ResearchView; label: string }> => [
  { view: 'all', label: t('All research') },
  { view: 'unused', label: t('Not yet used') },
  // Notes sorted into the outline leave their folders and wait here until
  // used (addendum 28 §10, from Ken: *it needs to disappear into an archive
  // folder*).
  { view: 'sorted', label: t('Sorted into the outline') },
  { view: 'used', label: t('Used in the {manuscript}', { manuscript: t(nounsFor(format).manuscript).toLowerCase() }) },
  { view: 'archived', label: t('Put away') },
];

/**
 * The research window (addendum 02 §7).
 *
 * Research is where the material is kept before, during and after it is
 * used — a working inventory, not a junk drawer — so it gets the whole
 * screen rather than a quarter of it, and its own shape: **folders down the
 * left**, what is in the selected folder in the middle, and the selected
 * thing itself on the right.
 *
 * The folders are a tree: a character folder holds a folder of their
 * journey, which holds the notes of it. Above them are the views that are
 * not places — everything, what has not been used yet, what has, and what
 * was put away — which is the part Causality's fixed folders cannot do.
 * Dragging a note onto a folder files it there; dragging a folder onto
 * another files that.
 *
 * Everything that is not the script lives here, so the plot tracks and the
 * setups and payoffs are the last two entries in the same menu.
 */
/** Which of the room's own screens to land on; the wiring ones name a tab of Links & threads. */
export type ResearchAt = 'importer' | 'graphics' | 'wiring' | 'wiring-links' | 'wiring-setups' | 'wiring-themes';

export function ResearchWindow({
  file,
  open,
  openOn,
  openAt,
  focusLink,
  currentBeatId,
  onClose,
  onUpdate,
  onPopOut,
  onSaveAs,
  onGoToBeat,
  onOpenSorter,
}: ResearchWindowProps) {
  useLanguage();
  // A room like the others rather than a modal dialog (from Ken: *on the
  // research page the buttons at the bottom for navigation disappear*): a
  // modal sits over the whole window and makes the bottom bar unreachable.
  if (!open) return null;
  return (
    <div className="research-window research-room" role="dialog" aria-label={t('Research')}>
      {open ? (
        <ResearchBody
          file={file}
          currentBeatId={currentBeatId}
          onClose={onClose}
          onUpdate={onUpdate}
          {...(openOn ? { openOn } : {})}
          {...(openAt ? { openAt } : {})}
          focusLink={focusLink ?? null}
          {...(onPopOut ? { onPopOut } : {})}
          {...(onSaveAs ? { onSaveAs } : {})}
          {...(onGoToBeat ? { onGoToBeat } : {})}
          {...(onOpenSorter ? { onOpenSorter } : {})}
        />
      ) : null}
    </div>
  );
}

/**
 * The window's contents, without the window. A research window on a second
 * monitor is this, in an OS window rather than over the workspace (§8).
 */
export function ResearchBody({
  file,
  currentBeatId,
  openOn,
  openAt,
  focusLink,
  onClose,
  onUpdate,
  onPopOut,
  onSaveAs,
  onGoToBeat,
  onOpenSorter,
}: {
  file: ProjectFile;
  currentBeatId: BeatId | null;
  onOpenSorter?(): void;
  /** Which view to land on. The report's "research not used" arrives here. */
  openOn?: ResearchView;
  /** Which of this room's own screens to land on — File ▸ Import arrives here. */
  openAt?: ResearchAt;
  /** A link clicked on a timeline: Research opens at Links with it lit. */
  focusLink?: { id: string; nonce: number } | null;
  onGoToBeat?(beatId: BeatId): void;
  onClose(): void;
  onUpdate: ResearchWindowProps['onUpdate'];
  onPopOut?(): void;
  /**
   * Save the project somewhere else, from in here (addendum 29 §2). A room
   * covers the menu bar, so without this the two acts are reachable only by a
   * shortcut nobody can see. Absent where a host hands nothing down.
   */
  onSaveAs?(kind: SaveKind): void;
}) {
  useLanguage();
  const [selection, setSelection] = useState<Selection>({ kind: 'view', view: openOn ?? 'all' });

  // Arriving from somewhere that named a view — the report's count of what
  // nothing points at — lands on it, even if the window was already open.
  useEffect(() => {
    if (openOn) setSelection({ kind: 'view', view: openOn });
  }, [openOn]);

  // Sent here by File ▸ Import (addendum 33). Keyed on arriving rather than
  // on the value, so closing the importer and staying in the room does not
  // put it back in front — addendum 20 §16b's `openOnKind` rule.
  useEffect(() => {
    if (focusLink) setSelection({ kind: 'links' });
  }, [focusLink?.nonce]);
  useEffect(() => {
    if (!openAt) return;
    // A link clicked on the track opens Links & threads at its own tab.
    if (openAt === 'wiring-links' || openAt === 'wiring-setups' || openAt === 'wiring-themes') {
      setSelection({ kind: 'wiring' });
      setWiringTab(openAt === 'wiring-links' ? 'links' : openAt === 'wiring-themes' ? 'themes' : 'setups');
      return;
    }
    setSelection({ kind: openAt });
  }, [openAt]);
  const [selectedItemId, setSelectedItemId] = useState<ResearchItemId | null>(null);
  /** Which tab of Links & threads is open. */
  const [wiringTab, setWiringTab] = useState<'links' | 'setups' | 'plots' | 'themes' | 'arcs'>('links');
  /**
   * The note open in the middle (addendum 28 §6), and where its cursor starts.
   * About this minute, so it is remembered nowhere — a note that reopened by
   * itself a fortnight later is one you go looking for (addendum 02 §6d).
   */
  const [writing, setWriting] = useState<{ id: ResearchItemId; on: 'title' | 'body' } | null>(null);
  /**
   * *All research* shows the folders rather than every rough note (addendum
   * 28 §8, from Ken: *that research area should be folders with categories*).
   * The flat list is still one press away.
   */
  const [everyNote, setEveryNote] = useState(false);
  /** A folder open in a box of its own, where there are no windows to open. */
  const [folderBox, setFolderBox] = useState<ResearchCategoryId | null>(null);
  /**
   * Open a folder on its own — a window in the desktop app, which can go to
   * another monitor, or a movable box in the browser.
   */
  const openFolder = (id: ResearchCategoryId) => {
    const panes = window.vcwriter?.panes;
    if (panes) void panes.open(`folder:${id as string}`);
    else setFolderBox(id);
  };
  /** The note open in the rewrite screen (addendum 28 §7). */
  const [rewriting, setRewriting] = useState<ResearchItemId | null>(null);
  /**
   * The outline folder whose notes are open in the pane beside (from Ken: *you
   * open that chapter, section, scene, and it has another right-hand menu list
   * of those notes that were dropped in; you double-click those, and that's
   * where you can rewrite it, and then you can add it as a beat*).
   */
  const [openFolderKey, setOpenFolderKey] = useState<string | null>(null);
  /** A note asked to be shown in the outline beside (from Ken, 6 December). */
  const [revealNote, setRevealNote] = useState<{ id: ResearchItemId; nonce: number } | null>(null);
  const filedInOutline = useMemo(
    () => new Set(outlineFolders(file).flatMap((folder) => folder.notes.map((note) => note.id as string))),
    [file],
  );
  const findInOutline = (item: ResearchItem) => {
    setSelectedItemId(item.id);
    if (!outlineShown) showOutline(true);
    setRevealNote({ id: item.id, nonce: Date.now() });
  };
  /** Where a rewrite opened from that list goes, said on its button. */
  const [rewriteInto, setRewriteInto] = useState<string | null>(null);
  /**
   * Whether the outline stands beside the notes (addendum 28 §7). Shown unless
   * the writer hid it, and remembered on this computer.
   */
  const [outlineShown, setOutlineShown] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('vcwriter.research.outline') !== 'hidden';
    } catch {
      return true;
    }
  });
  const showOutline = (shown: boolean) => {
    setOutlineShown(shown);
    try {
      window.localStorage.setItem('vcwriter.research.outline', shown ? 'shown' : 'hidden');
    } catch {
      // A per-computer convenience; nothing is lost without it.
    }
  };
  /**
   * Where opening somebody came from, so **Back** goes there rather than
   * somewhere plausible. Opening from the map should return to the map.
   */
  const [cameFrom, setCameFrom] = useState<Selection | null>(null);
  /**
   * The mode and the person the review was asked to open on (addendum 25 §3).
   * Held here rather than in the review, because the ask comes from another
   * screen and the review is unmounted between the two.
   */
  const [reviewOn, setReviewOn] = useState<{ mode: ReviewMode; characterId: CharacterId } | null>(null);
  /**
   * The tab each person was last left on.
   *
   * Kept out here rather than inside the Creator because the Creator is
   * unmounted the moment the writer looks at a folder. Coming back to somebody
   * mid-way through their arc and landing on Overview would make the module
   * feel like it had forgotten them.
   */
  const [tabFor, setTabFor] = useState<Readonly<Record<string, CreatorTab>>>({});
  /**
   * An instructional book keeps a different research shelf (addendum 16 §3),
   * and §15 requires the two stay distinct — so the *menu* is the taxonomy.
   * A professor is not offered a Character Creator to ignore.
   */
  const instructional = isInstructional(file.project.format);
  /** A Document project keeps a Reference Library too (addendum 43 §11). */
  const wordProcessor = isWordProcessor(file.project.format);
  const prose = isProseFormat(file.project.format);
  const views = useMemo(() => viewsFor(file.project.format), [file.project.format]);
  const [query, setQuery] = useState('');
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(() => new Set());
  const [dragging, setDragging] = useState<{ kind: 'item' | 'folder' | 'capture'; id: string } | null>(null);
  /** Character work or a theme being dragged onto a scene in the outline (from Ken). */
  const [placing, setPlacing] = useState<Placing | null>(null);
  const [placeSay, setPlaceSay] = useState<string | null>(null);
  /**
   * The chapter whose own page is open (addendum 28 §4a).
   *
   * The room holds its own `ChapterPageDialog` for the reason the Layout room
   * does (addendum 20 §9d): handing the chapter up to the workspace was fine
   * while the screen was only ever reached from the File menu, and wrong the
   * moment a room offers a way into it — a route that only works while the
   * workspace is in front of it is not a route.
   */
  const [chapterPageFor, setChapterPageFor] = useState<StoryMarkerId | null>(null);
  /**
   * What the phone has sent and nobody has placed (addendum 09 §9).
   *
   * Read here rather than inside the inbox because the *drops* happen out in
   * the side menu, on folders and on the cast — so the list and the thing that
   * removes from it have to be the same piece of state.
   */
  const phone = usePhoneNotes(file.project.id as string);

  /**
   * Notes brought in from VC Writer Notes by an earlier build were named after
   * their first line rather than the title they had on the phone (from Ken:
   * *the notes that are being imported… are not coming in with the correct
   * titles*). Once, when Research opens, every note filed from the phone is
   * matched to the note it came from and given back its title, category and
   * date; a title changed at the desk is left alone.
   */
  const repaired = useRef(false);
  useEffect(() => {
    if (repaired.current) return;
    const api = window.vcwriter;
    if (typeof api?.listArchivedNotes !== 'function') return;
    repaired.current = true;
    void Promise.all([api.listArchivedNotes(), Promise.resolve({ ok: true as const, data: phone.notes })])
      .then(([archived, waiting]) => {
        const captures = [...(archived.ok ? archived.data ?? [] : []), ...(waiting.ok ? waiting.data : [])];
        if (captures.length === 0) return;
        // Only when something needs it: an update marks the project changed.
        if (repairCaptureTitles(file, captures) === file) return;
        onUpdate((current) => repairCaptureTitles(current, captures));
      })
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  /** Which view of the phone's notes is open in Mobile App (addendum 27 §25). */
  const [mobileTab, setMobileTab] = useState<'inbox' | 'phone' | 'archive' | 'deleted'>('inbox');
  const [archiveRead, setArchiveRead] = useState(0);
  const captures = phone.notes;

  const waiting = useMemo(
    () =>
      inboxGroups(captures, file.project.format as ProjectFormat).reduce(
        (total, group) => total + group.captures.length,
        0,
      ),
    [captures, file.project.format],
  );

  // How many are waiting in the graveyard, for the menu's count.
  // The Archive's count takes in removed writing too (from Ken).
  const buried = graveyardCount(file) + (file.removedWriting ?? []).length;
  const tree = useMemo(() => researchTree(file), [file]);
  const folders = useMemo(() => flatten(tree), [tree]);

  /**
   * The cast **under its headings** (§8b, from Ken: *we need to have
   * something that defines and organizes in that character screen, major
   * characters*).
   *
   * `castByCategory` has grouped them since the categories were built, and
   * the menu threw the groups away with a `flatMap` — so a project that had
   * said who its leads were showed one undifferentiated list. The headings
   * are the writer's own words and their order is main-before-minor, which
   * is the order names are offered in while a cue is typed.
   *
   * **An empty heading is dropped here** and kept in the cast panel, which
   * is not a contradiction: the panel is where a writer *files* somebody, so
   * an empty heading there is where the next one goes, while this is a list
   * of people to click into and a heading over nobody points at nothing. A
   * new project seeds three, so without this a cast of two under one of them
   * would be drawn beneath two empty labels.
   */
  const groups = useMemo(() => castByCategory(file).filter((group) => group.characters.length > 0), [file]);
  const cast = useMemo(() => groups.flatMap((group) => group.characters), [groups]);
  /** Has anybody a type at all? Until somebody has, the list is just a list. */
  const typed = useMemo(() => groups.some((group) => group.category !== null), [groups]);
  /**
   * Names that speak in the manuscript and have no character record (§4d).
   * `cuesWithoutCharacter` has answered this since addendum 08 stage 13; what
   * was missing was anywhere to act on it.
   */
  const unknownCues = useMemo(() => cuesWithoutCharacter(file), [file]);

  /**
   * How much is waiting on each of them, read off the usage links like
   * everywhere else — never a count kept on the character, which would be a
   * second place for the truth to live.
   */
  const onDeck = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const person of cast) {
      counts[person.id as string] = characterBoard({ characterId: person.id as string, file }).counts.onDeck;
    }
    return counts;
  }, [cast, file]);

  /**
   * How many found rows the search shows before it says there are more.
   * A search that returned two hundred is one nobody reads.
   */
  const FOUND_LIMIT = 12;

  /** Character work matching the search, across the whole cast (§7). */
  const found = useMemo(
    () => (query.trim().length === 0 ? [] : reviewRows(file, { query }).slice(0, FOUND_LIMIT)),
    [file, query],
  );

  const items = useMemo(() => {
    if (selection.kind === 'folder') return researchItemsIn(file, { categoryId: selection.id }, { query });
    if (selection.kind === 'view') return researchItemsIn(file, { view: selection.view }, { query });
    return [];
  }, [file, selection, query]);

  const selectedItem = selectedItemId ? file.researchItems.find((item) => item.id === selectedItemId) ?? null : null;
  const folderNouns = nounsFor(file.project.format);
  /** The open outline folder, read fresh so a note filed or used shows at once. */
  const filedHere = openFolderKey ? (outlineFolders(file).find((folder) => folder.key === openFolderKey) ?? null) : null;
  const folderOf = (item: ResearchItem) => file.researchCategories.find((category) => category.id === item.categoryId);

  /** Where a new note goes: the folder in hand, or the first one there is. */
  const homeFolder = (): ResearchCategoryId | null =>
    selection.kind === 'folder' ? selection.id : (folders[0]?.category.id ?? null);

  const addNote = () => {
    const categoryId = homeFolder();
    if (!categoryId) return;
    onUpdate((current) => {
      const next = addResearchItem(current, { categoryId, title: t('New note') });
      const made = next.researchItems[next.researchItems.length - 1];
      if (made) {
        setSelectedItemId(made.id);
        // **The act opens the screen it made.** Ken's complaint is about this
        // press: before it, + Note made a note and left focus on the button,
        // so a writer had to go and find a 287px box in the right-hand column.
        setWriting({ id: made.id, on: 'title' });
      }
      return next;
    });
    if (selection.kind === 'view') setSelection({ kind: 'folder', id: categoryId });
  };

  const importPicker = useRef<HTMLInputElement>(null);
  /** What the last import brought in, said beside the button. */
  const [imported, setImported] = useState<string | null>(null);
  const importNotes = async (chosen: FileList | null) => {
    if (!chosen || chosen.length === 0) return;
    const find = (key: string) => file.researchCategories.find((one) => one.systemKey === key)?.id ?? null;
    const inbox = find('inbox');
    const notes = find('notes') ?? inbox ?? folders[0]?.category.id ?? null;
    if (!notes) return;
    const read = (await Promise.all(Array.from(chosen).map(readOne))).flat();
    // Worked out before the updater runs, so StrictMode cannot import twice.
    const done = importFiles(file, read, {
      notesCategoryId: notes as ResearchCategoryId,
      ...(inbox ? { inboxCategoryId: inbox as ResearchCategoryId } : {}),
      toInbox: true,
    });
    onUpdate(() => done.file);
    const count = done.file.researchItems.length - file.researchItems.length;
    setImported(count > 0 ? (count === 1 ? t('1 note imported') : t('{count} notes imported', { count })) : t('Nothing could be read from that'));
    const landed = (inbox ?? notes) as ResearchCategoryId;
    setSelection({ kind: 'folder', id: landed });
  };

  const addFolder = () => {
    const parentId = selection.kind === 'folder' ? selection.id : null;
    onUpdate((current) => addResearchCategory(current, { name: t('New folder'), parentId }).file);
  };

  /**
   * Place a note from the phone (addendum 09 §1).
   *
   * **One function for every way of doing it** — the drag, the button under the
   * suggestion, all of it — because placing a note has two halves that must not
   * come apart: the project gains something, and the capture stops waiting. A
   * second copy of this would eventually do one without the other.
   */
  const placeCapture = async (capture: CaptureItem, decision: ApprovalDecision) => {
    phone.setError(null);
    try {
      // Worked out before the updater runs: an updater can run twice in
      // StrictMode, and reading the result from inside it would double the note.
      const result = approveCapture(file, capture, decision);
      onUpdate(() => result.file);

      // The note is in the project; only the queue entry can still fail, and
      // saying so beats pretending nothing happened.
      const why = await phone.resolve(result.capture);
      if (why) phone.setError(why);
    } catch (cause) {
      phone.setError(cause instanceof Error ? cause.message : t('That note could not be filed'));
    }
  };

  /**
   * A whole spoken group, filed at once (addendum 09 §12).
   *
   * **The folder is made here and nowhere else.** The phone said a word and
   * created nothing; this is the deliberate press, by somebody looking at what
   * is about to go in it.
   *
   * The file is threaded by hand rather than by calling `placeCapture` in a
   * loop: that one reads `file` from the closure, so every note after the first
   * would be approved against the document as it stood before any of them —
   * which is addendum 18 stage 7's lesson, a value caught before the host has
   * run the update.
   */
  const placeGroup = async (category: string | null, group: string) => {
    phone.setError(null);
    const offer = groupOffer(file, captures, category, group);
    if (!offer.parentId || offer.count === 0) {
      phone.setError(offer.why);
      return;
    }

    try {
      const opened = openGroupFolder(file, category, group);
      let next = opened.file;
      const waiting = captures.filter(
        (one) =>
          (one.status === 'pending' || one.status === 'needs_review') &&
          one.category === category &&
          (one.subcategory ?? '').trim().toLowerCase() === group.trim().toLowerCase(),
      );

      for (const capture of waiting) {
        const result = approveCapture(next, capture, { kind: 'research', categoryId: opened.categoryId });
        next = result.file;
        const why = await phone.resolve(result.capture);
        if (why) {
          // What has been filed is filed; say what stopped rather than
          // pretending the whole press failed or that all of it worked.
          onUpdate(() => next);
          phone.setError(why);
          return;
        }
      }

      onUpdate(() => next);
    } catch (cause) {
      phone.setError(cause instanceof Error ? cause.message : t('That group could not be filed'));
    }
  };

  /**
   * A note dropped on an outline folder (addendum 28 §7): filed there. A note
   * from the phone is taken into the project first, into the folder in hand,
   * and then filed.
   */
  const fileUnder = async (what: { kind: 'item' | 'capture'; id: string }, place: NotePlace) => {
    setDragging(null);
    if (what.kind === 'item') {
      onUpdate((current) => fileNoteUnder(current, what.id as ResearchItemId, place));
      setSelectedItemId(what.id as ResearchItemId);
      return;
    }
    const capture = captures.find((one) => (one.id as string) === what.id);
    const categoryId = homeFolder();
    if (!capture || !categoryId) return;
    phone.setError(null);
    try {
      const result = approveCapture(file, capture, { kind: 'research', categoryId });
      const made = result.file.researchItems.find((one) => !file.researchItems.some((had) => had.id === one.id));
      const filed = made ? fileNoteUnder(result.file, made.id, place) : result.file;
      onUpdate(() => filed);
      if (made) setSelectedItemId(made.id);
      const why = await phone.resolve(result.capture);
      if (why) phone.setError(why);
    } catch (cause) {
      phone.setError(cause instanceof Error ? cause.message : t('That note could not be filed'));
    }
  };

  const discardCapture = async (capture: CaptureItem) => {
    const why = await phone.resolve(rejectCapture(capture));
    if (why) phone.setError(why);
  };

  /** The note being dragged, when one is. */
  const draggedCapture = (): CaptureItem | null =>
    dragging?.kind === 'capture'
      ? (captures.find((one) => (one.id as string) === dragging.id) ?? null)
      : null;

  /** A note or a folder dropped on a folder is filed there. */
  const dropOn = (categoryId: ResearchCategoryId) => {
    if (!dragging) return;
    if (dragging.kind === 'capture') {
      const capture = draggedCapture();
      setDragging(null);
      if (capture) void placeCapture(capture, { kind: 'research', categoryId });
      return;
    }
    if (dragging.kind === 'item') {
      // A note dragged out of the outline onto a folder goes back to the
      // notes, in that folder (from Ken, 11 November).
      onUpdate((current) =>
        unfileNote(
          moveResearchItem(current, { itemId: dragging.id as ResearchItemId, toCategoryId: categoryId, index: 0 }),
          dragging.id as ResearchItemId,
        ),
      );
    } else if (dragging.id !== categoryId) {
      onUpdate((current) => reparentResearchCategory(current, dragging.id as ResearchCategoryId, categoryId));
    }
    setDragging(null);
  };

  /**
   * **Back to the notes** (from Ken, 11 November: *if you have a note that
   * you've dropped into a category in the outline, you need to be able to
   * pull that back into the general notes screen so you can move it to
   * another section*). It leaves the outline and is a note on its shelf again,
   * shown and chosen, ready to be dragged onto another part.
   */
  const backToNotes = (itemId: ResearchItemId) => {
    setDragging(null);
    onUpdate((current) => unfileNote(current, itemId));
    setSelectedItemId(itemId);
  };
  /** A note being dragged that is filed in the outline, so the notes list can take it back. */
  const draggingFiled =
    dragging?.kind === 'item' &&
    (file.researchItems.find((one) => (one.id as string) === dragging.id)?.place ?? null) !== null;
  const [takingBack, setTakingBack] = useState(false);

  // `living` rather than a plain find: deleting somebody while their Creator
  // is open must close it, or the one screen in the room still showing them
  // would be the one the writer is looking at.
  const creator =
    selection.kind === 'creator'
      ? (file.characters.find((person) => person.id === selection.id && living(person)) ?? null)
      : null;

  /**
   * The notes screens, where the outline stands beside the notes (addendum 28
   * §7): every folder and view of notes, and what came in from the phone.
   */
  const sortingScreen =
    selection.kind === 'view' || selection.kind === 'folder' || (selection.kind === 'mobile' && mobileTab === 'inbox');
  const outlineBeside = sortingScreen && outlineShown;

  // …and the room goes back where they came from rather than staying pointed
  // at somebody who is not there: a selection with nobody behind it drew a
  // nameless folder in the middle and lit nothing in the menu.
  useEffect(() => {
    if (selection.kind !== 'creator') return;
    if (file.characters.some((person) => person.id === selection.id && living(person))) return;
    setSelection(cameFrom ?? { kind: 'view', view: 'all' });
    setCameFrom(null);
  }, [file, selection, cameFrom]);

  /**
   * Open somebody, remembering where the writer was. Called from the cast in
   * the side menu, from a cast row's right-click, from the map and from the
   * review — every one of them the same act, so every one of them comes here.
   */
  // The Character Creator tab goes back to whoever was last open there, else the first in the cast.
  const [lastPersonId, setLastPersonId] = useState<CharacterId | null>(null);
  useEffect(() => {
    if (selection.kind === 'creator') setLastPersonId(selection.id);
  }, [selection]);
  const firstPerson = groups.flatMap((group) => group.characters)[0] ?? null;
  const openCreator = (characterId: CharacterId) => {
    setSelection((current) => {
      if (current.kind !== 'creator') setCameFrom(current);
      return { kind: 'creator', id: characterId };
    });
  };

  // The system Characters folder: the one the cast is shown in.
  const isCastFolder =
    selection.kind === 'folder' &&
    file.researchCategories.some(
      (category) => category.id === selection.id && category.systemKey === 'characters',
    );
  // The Locations and Themes folders open with their records too (from Ken), as Characters does.
  const folderKey = selection.kind === 'folder' ? (file.researchCategories.find((category) => category.id === selection.id)?.systemKey ?? null) : null;
  const isPlacesFolder = folderKey === 'locations';
  const isThemesFolder = folderKey === 'themes';

  const title =
    selection.kind === 'creator'
      ? (creator?.name ?? t('Character'))
      : selection.kind === 'view'
      ? (views.find((entry) => entry.view === selection.view)?.label ?? t('Research'))
      : selection.kind === 'mobile'
      ? t('Mobile App')
      : selection.kind === 'graveyard'
      ? t('Archive')
      : selection.kind === 'contents'
      ? t('Table of contents')
      : selection.kind === 'references'
      ? t('References')
      : selection.kind === 'charmap'
        ? t('Character map')
        : selection.kind === 'review'
        ? t('Character review')
        : selection.kind === 'wiring'
        ? t('Links & threads')
        : selection.kind === 'plots'
        ? t('Plots')
        : selection.kind === 'graphics'
          ? t('Graphics')
        : selection.kind === 'importer'
          ? t('Import')
        : selection.kind === 'links'
          ? t('Links')
        : selection.kind === 'locations'
          ? t('Locations')
        : selection.kind === 'thematics'
          ? t('Themes & motifs')
        : selection.kind === 'setups'
          ? t('Setups & payoffs')
          : (folders.find((folder) => folder.category.id === selection.id)?.category.name ?? t('Research'));

  return (
    <>
      <header className="research-head">
        <span className="research-name">{t('Research')}</span>
        <RoomFormat format={file.project.format} />
        <input
          className="research-search"
          type="search"
          aria-label={t('Search research')}
          placeholder={t('Search titles, notes and tags')}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <button type="button" className="ghost" onClick={addNote}>
          {t('+ Note')}
        </button>
        <button type="button" className="ghost" onClick={addFolder}>
          {t('+ Folder')}
        </button>
        {/* **Import notes** (from Ken: *there needs to be an import button so
            you can import a group of notes or a single note, and it'll go
            into the imported folder until you sort it*). One file or many —
            text, Markdown, Word — each a note, a Word document split at its
            own headings, all into Imported and all not yet used. */}
        <button
          type="button"
          className="ghost"
          title={t('Bring in one note or a group of them — text, Markdown or Word files. They go into Imported until you sort them.')}
          onClick={() => importPicker.current?.click()}
        >
          {t('Import notes…')}
        </button>
        <input
          ref={importPicker}
          type="file"
          multiple
          hidden
          accept=".txt,.md,.markdown,.rtf,.docx,text/plain,text/markdown"
          aria-label={t('Choose notes to import')}
          onChange={(event) => {
            void importNotes(event.target.files);
            event.target.value = '';
          }}
        />
        {imported ? <span className="muted small research-imported">{imported}</span> : null}
        {onPopOut ? <PopOutButton what="research" onPopOut={onPopOut} /> : null}
        {onSaveAs ? <RoomSave file={file} onSaveAs={onSaveAs} /> : null}
        <button type="button" className="room-exit" aria-label={t('Close research')} title={t('Leave Research')} onClick={onClose}>
          {t('Exit')}
        </button>
      </header>

      {/* The Creator and the map both want the detail pane's room as well as
          their own: each has its own second column inside it. */}
      <div
        className={
          creator ||
          // The wiring diagram wants the whole width: it is a timeline.
          selection.kind === 'links' ||
          selection.kind === 'wiring' ||
          selection.kind === 'graphics' ||
          selection.kind === 'importer' ||
          selection.kind === 'charmap' ||
          selection.kind === 'contents' ||
          selection.kind === 'references' ||
          selection.kind === 'review' ||
          selection.kind === 'mobile'
            ? `research-body creating${outlineBeside ? ' with-outline' : ''}`
            : `research-body${outlineBeside ? ' with-outline' : ''}`
        }
      >
        {/* The side menu: what is not a place, then the folders. */}
        <nav className="research-side" aria-label={t('Research folders')}>
          {/* **The features first** (from Ken: *put the new color-coded
              features in the research at the top, then the section for
              whether the research was used or not, and then all the
              categories underneath that, and you can scroll down for
              those*). */}
          <div className="research-features-pane">
          <h4>{t('Features')}</h4>
          <ul className="research-views research-features">
            {/* **Every format's** (addendum 33). It was an instructional
                book's alone, which is a fair reading of who has a folder of
                lecture notes and a wrong one about who has research: a
                screenwriter with a drawer of clippings and a novelist with a
                folder of photographs both have exactly what this brings in,
                and on their formats the one screen built for it was not
                drawn. Nothing in `importFiles` asks the format. */}
            <li>
              <button
                data-feature="import"
                type="button"
                className={selection.kind === 'importer' ? 'folder-row selected' : 'folder-row'}
                title={t('Bring in notes, documents and pictures')}
                onClick={() => setSelection({ kind: 'importer' })}
              >
                <span className="folder-name">{t('Import')}</span>
              </button>
            </li>
            {/* **The Note Sorter, inside Research** (from Ken: *the note
                sorter is redundant, but some of the features look nice… we
                can incorporate it into the research section instead of being a
                separate section*). Reading a page and highlighting the pieces
                out of it is a way of sorting research, so it is reached from
                here rather than from a button of its own. */}
            {onOpenSorter ? (
              <li>
                <button
                data-feature="sorter"
                  type="button"
                  className="folder-row"
                  title={t('Read a page of notes, highlight, and drop the pieces into categories')}
                  onClick={onOpenSorter}
                >
                  <span className="folder-name">{t('Note Sorter')}</span>
                </button>
              </li>
            ) : null}
            {/* The graphics library is every book's (addendum 20 §9): a
                novel's plates and chapter art live here too, so the Layout
                room's *from the library* has somewhere a writer can find. */}
            {prose ? (
              <li>
                <button
                data-feature="graphics"
                  type="button"
                  className={selection.kind === 'graphics' ? 'folder-row selected' : 'folder-row'}
                  title={t('The book’s pictures: plates, chapter art and figures')}
                  onClick={() => setSelection({ kind: 'graphics' })}
                >
                  <span className="folder-name">{t('Graphics')}</span>
                  <span className="count muted">{(file.assets ?? []).length}</span>
                </button>
              </li>
            ) : null}
            {/* Absent rather than greyed on a book (addendum 16 §3): a plot
                track, a planted setup and a place read off a slugline are
                things a textbook does not have, and a disabled control says
                *not yet* about something that is never coming. Themes, Links
                and the phone stay: a work of nonfiction has all three. */}
            {!instructional ? (
              <>
                <li>
                  <button
                data-feature="plots"
                    type="button"
                    className={selection.kind === 'plots' ? 'folder-row selected' : 'folder-row'}
                    onClick={() => setSelection({ kind: 'plots' })}
                  >
                    <span className="folder-name">{t('Plots')}</span>
                    <span className="count muted">{file.tracks.length}</span>
                  </button>
                </li>
                <li>
                  <button
                data-feature="setups"
                    type="button"
                    className={selection.kind === 'setups' ? 'folder-row selected' : 'folder-row'}
                    onClick={() => setSelection({ kind: 'setups' })}
                  >
                    <span className="folder-name">{t('Setups & payoffs')}</span>
                    {/* The module's reading, for the Locations count's reason
                        (addendum 24 §5h, §5i). */}
                    <span className="count muted">{setupsBoard(file).length}</span>
                  </button>
                </li>
                {/* Places, as a first-class entry rather than a folder of notes:
                    a location is a project asset like a character (addendum 14). */}
                <li>
                  <button
                data-feature="locations"
                    type="button"
                    className={selection.kind === 'locations' ? 'folder-row selected' : 'folder-row'}
                    onClick={() => setSelection({ kind: 'locations' })}
                  >
                    <span className="folder-name">{t('Locations')}</span>
                    {/* The module's own reading, not the raw collection: a
                        deleted place keeps its place in `file.locations`
                        (addendum 24 §2), so counting them here counted the
                        buried — the §5d fault, one surface late. */}
                    <span className="count muted">{locationsInOrder(file).length}</span>
                  </button>
                </li>
              </>
            ) : null}
            {/* The story-relationship timeline (addendum 15). It sits with the
                modules it draws rather than under one of them, because it is
                the track engine for all four and belongs to none. */}
            <li>
              <button
                data-feature="links"
                type="button"
                className={selection.kind === 'links' ? 'folder-row selected' : 'folder-row'}
                title={t('How story elements travel through the script')}
                onClick={() => setSelection({ kind: 'links' })}
              >
                <span className="folder-name">{t('Links')}</span>
                <span className="count muted">{threadsInOrder(file).length}</span>
              </button>
            </li>
            {/* Named as one entry with two tabs behind it, rather than two
                entries: a theme and a motif are separate kinds, and the menu
                is where a writer looks for the pair. */}
            <li>
              <button
                data-feature="themes"
                type="button"
                className={selection.kind === 'thematics' ? 'folder-row selected' : 'folder-row'}
                onClick={() => setSelection({ kind: 'thematics' })}
              >
                <span className="folder-name">{t('Themes & motifs')}</span>
                <span className="count muted">{themesInOrder(file).length + motifsInOrder(file).length}</span>
              </button>
            </li>
            <li>
              <button
                data-feature="mobile"
                type="button"
                className={selection.kind === 'mobile' ? 'folder-row selected' : 'folder-row'}
                title={t('What the phone caught, waiting to be put somewhere')}
                onClick={() => setSelection({ kind: 'mobile' })}
              >
                <span className="folder-name">{t('Mobile App')}</span>
                {waiting > 0 ? <span className="count muted">{waiting}</span> : null}
              </button>
            </li>
          </ul>
          </div>

          {/* The table of contents, at the top and on a book alone (addendum
              28 §4, from Ken: *the research section on the top will have table
              of contents*). It stands first because on an instructional book
              it is the thing the room is organised around — where in the book
              a note goes is the question, and which shelf it is on is the
              filing. Absent rather than greyed elsewhere: a screenplay has no
              chapters to file against. */}
          {instructional || wordProcessor ? (
            <ul className="research-views">
              {/* **No Table of contents here any more** (from Ken: *there
                  should be nothing but the table of contents there. I don't
                  even know if that's necessary because you have it in the
                  outliner. So maybe we can just remove that*). The chapters
                  are the Outliner's, and the outline beside the notes is
                  where notes are sorted into them. */}
              {/* The Reference Library (addendum 43, spec §2: *References >
                  Manage Library*), beside the contents on a book, and on a
                  Document project, whose documents cite it too (§11). */}
              <li>
                <button
                  type="button"
                  className={selection.kind === 'references' ? 'folder-row selected' : 'folder-row'}
                  title={t('The sources the book cites: enter each once, cite it as often as you like')}
                  onClick={() => setSelection({ kind: 'references' })}
                >
                  <span className="folder-name">{t('References')}</span>
                  <span className="count muted">{file.references.filter((reference) => !reference.archivedAt).length}</span>
                </button>
              </li>
            </ul>
          ) : null}

          <ul className="research-views">
            <li>
              <button
                type="button"
                className={selection.kind === 'wiring' ? 'folder-row selected' : 'folder-row'}
                title={t('Links, threads, setups and payoffs, plots, themes and arcs — the story\'s wiring, in one place')}
                onClick={() => setSelection({ kind: 'wiring' })}
              >
                <span className="folder-name">{t('Links & threads')}</span>
                <span className="count muted">{threadsInOrder(file).length}</span>
              </button>
            </li>
          </ul>

          <h4>{t('Everything')}</h4>
          <ul className="research-views">
            {views.map((entry) => (
              <li key={entry.view}>
                <button
                  type="button"
                  className={selection.kind === 'view' && selection.view === entry.view ? 'folder-row selected' : 'folder-row'}
                  aria-current={selection.kind === 'view' && selection.view === entry.view ? 'true' : undefined}
                  onClick={() => setSelection({ kind: 'view', view: entry.view })}
                >
                  <span className="folder-name">{entry.label}</span>
                  <span className="count muted">{researchItemsIn(file, { view: entry.view }).length}</span>
                </button>
              </li>
            ))}
          </ul>

          {/* The Character Creator, by the people in it. It is named rather
              than called "Cast" because it is a thing the product *does* —
              build a character — and a menu that says what a feature is called
              is how somebody finds it after reading about it. The order is the
              order names are offered while a cue is being typed: main
              characters first. */}
          {/* **The section stands whether or not anybody is in it** (§8b,
              from Ken: *I accidentally deleted all the characters and I
              don't know how to get those back*). It used to be drawn only
              where the cast had somebody in it, so deleting the last person
              took the whole module off the menu — with no way to make
              another and nothing saying where the old ones had gone. A
              feature that vanishes when its list is empty is one a writer
              cannot get back into. */}
          {!instructional ? (
            <>
              <h4>{t('Character Creator')}</h4>
              {/* **Every character tool under the Character Creator** (from Ken:
                  *the character creator, character map, character review need to
                  be under that as sub-tabs. So characters are all in one tab*).
                  The whole-cast readings sit first beneath it; the people follow. */}
              <ul className="research-views research-subtabs">
                <li>
                  <button
                data-feature="charmap"
                    type="button"
                    className={selection.kind === 'charmap' ? 'folder-row selected' : 'folder-row'}
                    onClick={() => setSelection({ kind: 'charmap' })}
                  >
                    <span className="folder-name">{t('Character map')}</span>
                    <span className="count muted">{file.characterRelationships.length}</span>
                  </button>
                </li>
                <li>
                  <button
                data-feature="review"
                    type="button"
                    className={selection.kind === 'review' ? 'folder-row selected' : 'folder-row'}
                    onClick={() => {
                      // Off the menu it is the review's own opening reading,
                      // rather than whatever somebody last asked it for.
                      setReviewOn(null);
                      setSelection({ kind: 'review' });
                    }}
                  >
                    <span className="folder-name">{t('Character review')}</span>
                    <span className="count muted">
                      {file.characterizationItems.length + file.arcPoints.length}
                    </span>
                  </button>
                </li>
              </ul>
              {groups.map((group) => (
                <ul key={group.category?.id ?? 'unfiled'} className="research-views research-cast">
                  {/* The heading is the character **type** — the writer's own
                      word for who these people are to the story (§4c).

                      **It is drawn as soon as anybody has a type**, which is
                      the correction: it used to appear only where there was
                      more than one group, so a cast filed entirely as main
                      characters said nothing about being one — which is what
                      Ken asked the left-hand list to say.

                      And it is **all of the headings or none**. The first
                      draft drew one over every real type and none over *Not
                      filed*, since that names nothing; driving it showed what
                      that costs — a group with no heading takes the one above
                      it, so Victor Marsh, whom nobody had typed, sat under
                      BACKGROUND CHARACTERS reading as one. */}
                  {typed ? <li className="research-cast-head">{group.name}</li> : null}
                  {group.characters.map((person) => (
                    <CastMenuRow
                      key={person.id}
                      file={file}
                      person={person}
                      chosen={selection.kind === 'creator' && selection.id === person.id}
                      waiting={onDeck[person.id as string] ?? 0}
                      onOpen={() => openCreator(person.id)}
                      onDragOver={(event) => {
                        if (dragging?.kind === 'capture') event.preventDefault();
                      }}
                      onDrop={() => {
                        const capture = draggedCapture();
                        setDragging(null);
                        if (capture) {
                          void placeCapture(capture, { kind: 'about_character', characterId: person.id });
                        }
                      }}
                      onUpdate={onUpdate}
                    />
                  ))}
                </ul>
              ))}
              <ul className="research-views">
                <li>
                  {/* **A form, not `window.prompt`.**

                      It was a prompt, and **Electron does not implement one**
                      — it writes *prompt() is and will not be supported.* to a
                      console no writer sees and returns nothing — so on the
                      desktop build this button did nothing at all, silently.
                      That is Ken's report: *I added two new characters and
                      neither of them show up.* In the browser preview it
                      worked, which is why it survived.

                      The rule it breaks is the one the whole room follows
                      anyway: **an act asks for what it needs where it stands**,
                      the way a folder, a trait and a story are named. */}
                  <NewCharacter
                    onMake={(name) =>
                      onUpdate((current) => {
                        const made = addCharacter(current, { name });
                        const person = made.characters[made.characters.length - 1];
                        if (person) setSelection({ kind: 'creator', id: person.id });
                        return made;
                      })
                    }
                  />
                </li>
                {/* **The cast the script already names** (§4d). Whatever
                    happened at import — a document read as prose, a PDF with
                    no geometry to read, a cue style the reader did not know —
                    the script itself still says who speaks, and this files
                    them. It is a **reading**, so it is absent the moment there
                    is nobody left to add, and it says how many rather than
                    promising something it may not do. */}
                {unknownCues.length > 0 ? (
                  <li>
                    <button
                      type="button"
                      className="folder-row"
                      title={t('Every name that speaks in the script and has no record yet')}
                      onClick={() => onUpdate((current) => notedCast(current))}
                    >
                      <span className="folder-name">
                        + {unknownCues.length === 1 ? t('Add 1 name from the script') : t('Add {unknownCues} names from the script', { unknownCues: unknownCues.length })}
                      </span>
                    </button>
                  </li>
                ) : null}
                {/* Where the deleted ones went, said **here** rather than
                    only at the foot of the menu: somebody who has just lost
                    a cast is looking at where it used to be. */}
                {cast.length === 0 && buried > 0 ? (
                  <li>
                    <button type="button" className="folder-row" onClick={() => setSelection({ kind: 'graveyard' })}>
                      <span className="folder-name">
                        {buried === 1 ? t('1 removed record is in the Archive') : t('{buried} removed records are in the Archive', { buried })}
                      </span>
                    </button>
                  </li>
                ) : null}
              </ul>
            </>
          ) : null}

          {/* Last, because they are the least of it. The research a writer
              actually opens this window for has a name higher up the menu; the
              folders are where the rest goes. */}
          <h4>{t('Folders')}</h4>
          <ul className="research-tree">
            {tree.map((folder) => (
              <FolderNode
                key={folder.category.id}
                file={file}
                folder={folder}
                selection={selection}
                collapsed={collapsed}
                onToggle={(id) =>
                  setCollapsed((current) => {
                    const next = new Set(current);
                    if (next.has(id)) next.delete(id);
                    else next.add(id);
                    return next;
                  })
                }
                onSelect={(id) => setSelection({ kind: 'folder', id })}
                onUpdate={onUpdate}
                dragging={dragging}
                onDragStart={(id) => setDragging({ kind: 'folder', id })}
                onDragEnd={() => setDragging(null)}
                onDrop={dropOn}
              />
            ))}
          </ul>

          {/* Last of all, which is where Ken asked for it (addendum 24): it is
              not a place work is kept, it is where work waits after a
              mistake, so it sits under everything rather than among it. */}
          <ul className="research-tree research-graveyard">
            <li>
              <button
                type="button"
                className={selection.kind === 'graveyard' ? 'folder-row selected' : 'folder-row'}
                aria-pressed={selection.kind === 'graveyard'}
                title={t('What has been deleted, and how to put it back')}
                onClick={() => setSelection({ kind: 'graveyard' })}
              >
                {/* **Archive**, not Graveyard (from Ken, 15 November): where a
                    removed note, folder or character goes and waits to be
                    brought back. The code keeps its old name; the writer
                    sees this one. */}
                <span className="folder-name">{t('Archive')}</span>
                {buried > 0 ? <span className="count muted">{buried}</span> : null}
              </button>
            </li>
          </ul>
        </nav>

        {/* What is in it — or, when somebody is being built, them. */}
        <section
          className={`research-contents${draggingFiled && takingBack ? ' taking-back' : ''}`}
          aria-label={creator ? creator.name : title}
          onDragOver={(event) => {
            if (!draggingFiled) return;
            event.preventDefault();
            if (!takingBack) setTakingBack(true);
          }}
          onDragLeave={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setTakingBack(false);
          }}
          onDrop={(event) => {
            setTakingBack(false);
            if (!draggingFiled || !dragging) return;
            event.preventDefault();
            backToNotes(dragging.id as ResearchItemId);
          }}
        >
          {!instructional && (creator || selection.kind === 'charmap' || selection.kind === 'review') ? (
            <div className="character-tabs" role="tablist" aria-label={t('Character Creator')}>
              <button
                type="button"
                role="tab"
                aria-selected={Boolean(creator)}
                className={creator ? 'chip on' : 'chip'}
                disabled={!creator && !firstPerson}
                title={!creator && !firstPerson ? t('Add a character first') : undefined}
                onClick={() => {
                  if (creator) return;
                  const person = (lastPersonId && file.characters.find((one) => one.id === lastPersonId && !one.deletedAt)) || firstPerson;
                  if (person) openCreator(person.id);
                }}
              >
                {t('Character Creator')}
              </button>
              <button type="button" role="tab" aria-selected={selection.kind === 'charmap'} className={selection.kind === 'charmap' ? 'chip on' : 'chip'} onClick={() => setSelection({ kind: 'charmap' })}>
                {t('Character map')}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={selection.kind === 'review'}
                className={selection.kind === 'review' ? 'chip on' : 'chip'}
                onClick={() => {
                  setReviewOn(null);
                  setSelection({ kind: 'review' });
                }}
              >
                {t('Character review')}
              </button>
            </div>
          ) : null}
          {creator ? (
            <CharacterCreator
              // Keyed on the person so switching between two of them starts
              // clean: the open trait belongs to whoever was being read, and
              // carrying it across would show the next person an empty shelf.
              key={creator.id}
              file={file}
              characterId={creator.id}
              currentBeatId={currentBeatId}
              backLabel={
                cameFrom?.kind === 'charmap'
                  ? t('Map')
                  : cameFrom?.kind === 'review'
                    ? t('Review')
                    : t('Research')
              }
              tab={tabFor[creator.id as string] ?? 'overview'}
              onTab={(next) => setTabFor((current) => ({ ...current, [creator.id as string]: next }))}
              onUpdate={onUpdate}
              onReview={(mode) => {
                setReviewOn({ mode, characterId: creator.id });
                setCameFrom({ kind: 'creator', id: creator.id });
                setSelection({ kind: 'review' });
              }}
              // Into somebody else's arc (addendum 25 §5). The Creator is a
              // **selection** rather than a layer (addendum 08 §11), so this
              // is the same act as clicking them in the menu — which is why
              // coming back is clicking the first person again.
              // A button reading *Open their arc* that lands on their Overview
              // is a route that does not do what it says, so the tab goes with
              // the act — which is a change to where that person is *left*,
              // the same fact §11 remembers per person.
              onOpenCharacter={(id, tab) => {
                setCameFrom({ kind: 'creator', id: creator.id });
                // The tab goes with the act where the act names one: a button
                // reading *Open their arc* that lands on their Overview is a
                // route that does not do what it says. Where it names none —
                // a person pressed on the map — they open on whatever tab
                // they were last left on (addendum 08 §11).
                if (tab) setTabFor((current) => ({ ...current, [id as string]: tab }));
                setSelection({ kind: 'creator', id });
              }}
              onBack={() => setSelection(cameFrom ?? { kind: 'view', view: 'all' })}
            />
          ) : (
            <>
          <header className="research-contents-head">
            <h3>{title}</h3>
            {sortingScreen && !outlineShown ? (
              <button type="button" className="ghost small research-outline-show" onClick={() => showOutline(true)}>
                {t('‹ Outline')}
              </button>
            ) : null}
            {selection.kind === 'plots' ||
            selection.kind === 'wiring' ||
            selection.kind === 'setups' ||
            selection.kind === 'thematics' ||
            selection.kind === 'locations' ||
            selection.kind === 'links' ||
            selection.kind === 'graphics' ||
            selection.kind === 'importer' ||
            selection.kind === 'charmap' ||
            selection.kind === 'review' ||
            selection.kind === 'mobile' ||
            // The table of contents counts per chapter, on the boxes
            // themselves; the room's own figure is the *folder's*, so beside
            // boxes reading 1 note each it drew a contradictory 0.
            selection.kind === 'contents' ||
            selection.kind === 'references' ||
            // A count of *notes* means nothing on a screen that is not notes.
            selection.kind === 'graveyard' ? null : (
              <span className="muted">
                {query.length > 0
                  ? items.length === 1
                    ? t('1 note found')
                    : t('{count} notes found', { count: items.length })
                  : items.length === 1
                    ? t('1 note')
                    : t('{count} notes', { count: items.length })}
              </span>
            )}
          </header>

          {/* **The search finds character work too** (addendum 25 §7). The box
              said *Search titles, notes and tags* and meant it: a writer who
              typed *coal tongs* found nothing, though it is a moment under
              Silas's Miserly trait. The audit pays again — `reviewRows` with
              no `characterId` has searched across the whole cast since
              addendum 08 stage 10, matching the work, its trait's name and the
              person's — so this is a **second reader of one reading** rather
              than a second search, shown where the search already puts things
              and **absent rather than empty** where nothing matches. */}
          {found.length > 0 ? (
            <section className="research-found" aria-label={t('Character work found')}>
              <h4>
                {t('Character work · {count}', { count: `${found.length}${found.length === FOUND_LIMIT ? '+' : ''}` })}
              </h4>
              <ul>
                {found.map((row) => {
                  const who = file.characters.find((one) => one.id === row.work.characterId);
                  return (
                    <li key={`${row.work.kind}-${row.work.id}`}>
                      <button
                        type="button"
                        className="link-button"
                        onClick={() => {
                          setCameFrom(null);
                          setSelection({ kind: 'creator', id: row.work.characterId });
                          setTabFor((current) => ({
                            ...current,
                            [row.work.characterId as string]:
                              row.work.kind === 'arc_point' ? 'arc' : 'traits',
                          }));
                        }}
                      >
                        {row.work.text}
                      </button>
                      <span className="muted small">
                        {who?.name ?? t('Somebody')}
                        {row.unitTitle ? ` · ${row.unitTitle}` : ''} ·{' '}
                        {t(WORK_STANDING_WORDS[row.standing])}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}

          {/* The Characters folder opens with the cast itself — the people,
              under the headings they are filed under (addendum 02 §16) —
              and the notes about them below it. Two views of the same
              folder rather than two folders both called Characters. */}
          {isCastFolder ? (
            <div className="research-embedded with-places">
              <CastPanel file={file} onUpdate={onUpdate} onOpenCreator={openCreator} />
            </div>
          ) : null}
          {/* Character work and themes, to sort into scenes in the outline beside (from Ken). */}
          {isCastFolder || isThemesFolder ? (
            <>
              {placeSay ? <p className="tp-say" role="status">{placeSay}</p> : null}
              <ToPlace file={file} show={isCastFolder ? 'characters' : 'themes'} outlineShown={outlineShown} onPlacing={setPlacing} onShowOutline={() => showOutline(true)} />
            </>
          ) : null}
          {isPlacesFolder ? (
            <div className="research-embedded research-folder-records">
              <LocationsPanel file={file} onUpdate={onUpdate} />
            </div>
          ) : null}
          {isThemesFolder ? (
            <div className="research-embedded research-folder-records">
              <ThemesPanel file={file} onUpdate={onUpdate} {...(onGoToBeat ? { onGoTo: onGoToBeat } : {})} />
            </div>
          ) : null}

          {selection.kind === 'mobile' ? (
            // Three views of the phone's notes (addendum 27 §25): this
            // project's inbox, every other group still on the phone, and the
            // archive of what has been filed.
            <div className="mobile-section">
              <div className="mobile-tabs" role="tablist" aria-label={t('Phone notes')}>
                {(
                  [
                    ['inbox', t('This project')],
                    ['phone', t('On the phone')],
                    ['archive', t('Archive')],
                    ['deleted', t('Recently deleted')],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={mobileTab === key}
                    className={`ghost small${mobileTab === key ? ' on' : ''}`}
                    onClick={() => setMobileTab(key)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {mobileTab === 'phone' ? (
                <PhoneGroups
                  file={file}
                  onUpdate={onUpdate}
                  onTransferred={() => {
                    void phone.reload();
                    setArchiveRead((n) => n + 1);
                  }}
                />
              ) : mobileTab === 'archive' ? (
                <NoteArchive file={file} refresh={archiveRead} />
              ) : mobileTab === 'deleted' ? (
                <RecentlyDeletedNotes refresh={archiveRead} />
              ) : (
            <MobileInbox
              file={file}
              captures={captures}
              loading={phone.loading}
              error={phone.error}
              draggingId={dragging?.kind === 'capture' ? dragging.id : null}
              onDragStart={(capture) => setDragging({ kind: 'capture', id: capture.id as string })}
              onDragEnd={() => setDragging(null)}
              onAcceptSuggestion={(capture) => {
                const decision = suggestRouting(file, capture).decision;
                if (decision) void placeCapture(capture, decision);
              }}
              onReject={(capture) => void discardCapture(capture)}
              onPlace={(capture, decision) => void placeCapture(capture, decision)}
              onRefresh={() => void phone.reload()}
              onFileGroup={(category, group) => void placeGroup(category, group)}
            />
              )}
            </div>
          ) : selection.kind === 'review' ? (
            <CharacterReview file={file} onOpenCreator={openCreator} openOn={reviewOn} />
          ) : selection.kind === 'charmap' ? (
            <CharacterMap
              file={file}
              onUpdate={onUpdate}
              // Back from here returns to the map, because that is where
              // they came from — openCreator remembers it.
              onOpenCreator={openCreator}
            />
          ) : selection.kind === 'wiring' ? (
            <div className="research-embedded wiring">
              <div className="wiring-tabs" role="tablist" aria-label={t('Links and threads')}>
                {(
                  [
                    ['links', N_('Links & threads')],
                    ['setups', N_('Setups & payoffs')],
                    ['plots', N_('Plots')],
                    ['themes', N_('Themes & motifs')],
                    ['arcs', N_('Arcs')],
                  ] as const
                ).map(([tab, label]) => (
                  <button
                    key={tab}
                    type="button"
                    role="tab"
                    aria-selected={wiringTab === tab}
                    className={wiringTab === tab ? 'chip on' : 'chip'}
                    onClick={() => setWiringTab(tab)}
                  >
                    {t(label)}
                  </button>
                ))}
              </div>
              {wiringTab === 'links' ? (
                <>
                  <p className="muted small wiring-hint">
                    {t('A link is a thread through the story — a clue, an object, a promise, a relationship. Name one in the box below and press Add. Then mark where it turns up: right-click a line in the writing and choose Add to Research ▸ Links. Each moment appears on its thread here.')}
                  </p>
                  <LinksTimeline file={file} onUpdate={onUpdate} {...(onGoToBeat ? { onGoToBeat } : {})} />
                </>
              ) : wiringTab === 'setups' ? (
                <SetupsPanel file={file} currentBeatId={currentBeatId} onUpdate={onUpdate} {...(onGoToBeat ? { onGoTo: onGoToBeat } : {})} />
              ) : wiringTab === 'plots' ? (
                <Plots file={file} onUpdate={onUpdate} />
              ) : wiringTab === 'themes' ? (
                <ThemesPanel file={file} onUpdate={onUpdate} {...(onGoToBeat ? { onGoTo: onGoToBeat } : {})} />
              ) : (
                <div className="wiring-arcs">
                  <p className="muted small wiring-hint">
                    {t('Each person\'s arc is built in the Character Creator: where they start, the turns, where they end.')}
                  </p>
                  {cast.length === 0 ? (
                    <p className="muted">{t('No characters yet. Add them in Research ▸ Character Creator.')}</p>
                  ) : (
                    <ul className="wiring-arc-list">
                      {cast.map((person) => (
                        <li key={person.id}>
                          <button
                            type="button"
                            className="folder-row"
                            onClick={() => {
                              setTabFor((current) => ({ ...current, [person.id as string]: 'arc' }));
                              openCreator(person.id);
                            }}
                          >
                            <span className="folder-name">{person.name}</span>
                            <span className="muted small">{t('Open their arc →')}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          ) : selection.kind === 'plots' ? (
            <Plots file={file} onUpdate={onUpdate} />
          ) : selection.kind === 'references' ? (
            <div className="research-embedded">
              <ReferencesPanel file={file} onUpdate={onUpdate} documentId={wordProcessor ? (file.documents[0]?.id ?? null) : null} />
            </div>
          ) : selection.kind === 'contents' ? (
            <div className="research-embedded">
              <ContentsPanel
                file={file}
                onUpdate={onUpdate}
                dragging={dragging}
                onDragEnd={() => setDragging(null)}
                // **What is in the air has one answer.** The shelf of unplaced
                // notes lives inside the panel (addendum 28 §4c), so it has to
                // say what it has picked up — and it says it here rather than
                // keeping a second piece of drag state the boxes would then
                // have to read beside this one.
                onDragNote={(id) => setDragging(id ? { kind: 'item', id: id as string } : null)}
                // A note opens where it lives, which is still its folder: the
                // table of contents says where in the book it goes and never
                // where it is kept.
                onOpenNote={(item) => setSelection({ kind: 'folder', id: item.categoryId })}
                // The chapter's title and what it is about are set on the
                // chapter page's own screen. A route, never a second copy.
                onOpenChapter={(markerId) => setChapterPageFor(markerId)}
              />
            </div>
          ) : selection.kind === 'graveyard' ? (
            <div className="research-embedded">
              <GraveyardPanel file={file} onUpdate={onUpdate} />
            </div>
          ) : selection.kind === 'graphics' ? (
            <div className="research-embedded">
              <GraphicsPanel
                file={file}
                onUpdate={onUpdate}
                {...(onGoToBeat ? { onGoToBeat } : {})}
              />
            </div>
          ) : selection.kind === 'importer' ? (
            <div className="research-embedded">
              <ImportNotesPanel file={file} onUpdate={onUpdate} />
            </div>
          ) : selection.kind === 'links' ? (
            <div className="research-embedded research-links-page">
              {/* The links between scenes, the one clicked on a timeline lit (from Ken). */}
              <StoryLinksList file={file} onUpdate={onUpdate} {...(onGoToBeat ? { onGoToBeat } : {})} focus={focusLink ?? null} />
              <LinksTimeline
                file={file}
                onUpdate={onUpdate}
                {...(onGoToBeat ? { onGoToBeat } : {})}
              />
            </div>
          ) : selection.kind === 'locations' ? (
            <div className="research-embedded">
              <LocationsPanel file={file} onUpdate={onUpdate} />
            </div>
          ) : selection.kind === 'thematics' ? (
            <div className="research-embedded">
              <ThemesPanel
                file={file}
                onUpdate={onUpdate}
                {...(onGoToBeat ? { onGoTo: onGoToBeat } : {})}
              />
            </div>
          ) : selection.kind === 'setups' ? (
            <div className="research-embedded">
              <SetupsPanel
                file={file}
                currentBeatId={currentBeatId}
                onUpdate={onUpdate}
                {...(onGoToBeat ? { onGoTo: onGoToBeat } : {})}
              />
            </div>
          ) : selection.kind === 'view' && selection.view === 'all' && !everyNote && query.length === 0 ? (
            <FolderGrid
              file={file}
              folders={tree}
              onChoose={(id) => setSelection({ kind: 'folder', id })}
              onOpen={openFolder}
              onEveryNote={() => setEveryNote(true)}
            />
          ) : items.length === 0 ? (
            <p className="muted empty-state">
              {query.length > 0
                ? t('Nothing here matches that.')
                : isCastFolder
                  ? t('No notes on anyone yet. + Note writes one up; the cast above is who is in it.')
                  : t('Nothing filed here yet. + Note puts something in it.')}
            </p>
          ) : (
            <>
            {selection.kind === 'view' && selection.view === 'all' && everyNote ? (
              <button type="button" className="ghost small research-back-to-folders" onClick={() => setEveryNote(false)}>
                {t('‹ Show the folders')}
              </button>
            ) : selection.kind === 'folder' ? (
              <button type="button" className="ghost small research-back-to-folders" onClick={() => openFolder(selection.id)}>
                {t('⧉ Open this folder in its own window')}
              </button>
            ) : null}
            <ul className="research-cards" aria-label={t('Notes')}>
              {items.map((item) => (
                <NoteCard
                  key={item.id}
                  file={file}
                  item={item}
                  colour={folderOf(item)?.color ?? undefined}
                  folderName={folderOf(item)?.name ?? ''}
                  chosen={item.id === selectedItemId}
                  onChoose={() => setSelectedItemId(item.id)}
                  // The gesture this program already uses for *open the thing*
                  // — the beat, the part, the chapter page, a contents box. The
                  // writing takes the cursor, the note being named already.
                  onOpen={() => {
                    setSelectedItemId(item.id);
                    setWriting({ id: item.id, on: 'body' });
                  }}
                  onDragStart={() => setDragging({ kind: 'item', id: item.id })}
                  onDragEnd={() => setDragging(null)}
                  onUpdate={onUpdate}
                  {...(sortingScreen && filedInOutline.has(item.id as string) ? { onFind: () => findInOutline(item) } : {})}
                />
              ))}
            </ul>
            </>
          )}
            </>
          )}
        </section>

        {outlineBeside && !creator ? (
          <OutlineSidebar
            file={file}
            dragging={dragging}
            placing={placing !== null}
            onPlace={(place) => {
              const what = placing;
              setPlacing(null);
              if (!what) return;
              if (!beatForPlace(file, place)) {
                setPlaceSay(t('That row is not in the writing yet, so nothing can be placed in it. Send it to the track first.'));
                return;
              }
              setPlaceSay(null);
              onUpdate((current) => (what.kind === 'trait' ? placeTraitInScene(current, what.id as CharacterTraitId, place).file : placeInScene(current, what, place).file));
            }}
            placedCount={(place) => placedAt(file, place).length}
            selectedId={selectedItemId}
            onFile={(what, place) => void fileUnder(what, place)}
            onDragNote={(id) => setDragging(id ? { kind: 'item', id: id as string } : null)}
            onSelect={(item) => setSelectedItemId(item.id)}
            onRewrite={(item) => {
              setSelectedItemId(item.id);
              setRewriteInto(null);
              setRewriting(item.id);
            }}
            onHide={() => showOutline(false)}
            openKey={openFolderKey}
            onOpenFolder={(folder) => {
              setOpenFolderKey(folder.key);
              setSelectedItemId(null);
            }}
            onFold={(folders, collapsed) => onUpdate((current) => foldFolders(current, folders, collapsed))}
            onBackToNotes={(item) => backToNotes(item.id)}
            reveal={revealNote}
          />
        ) : null}

        {/* The thing itself. The Creator has the whole pane, so there is no
            second selection to show beside it. */}
        <aside
          className="research-detail"
          aria-label={t('Detail')}
          hidden={creator !== null || selection.kind === 'charmap' || selection.kind === 'review'}
        >
          {filedHere && (!selectedItem || filedHere.notes.some((note) => note.id === selectedItem.id)) ? (
            <FolderNotes
              file={file}
              folder={filedHere}
              selectedId={selectedItem?.id ?? null}
              sub={folderNouns.sub}
              onSelect={(note) => setSelectedItemId(note.id)}
              onRewrite={(note) => {
                setSelectedItemId(note.id);
                setRewriteInto(folderLabel(filedHere));
                setRewriting(note.id);
              }}
              onClose={() => setOpenFolderKey(null)}
              onBackToNotes={(note) => backToNotes(note.id)}
            />
          ) : selectedItem ? (
            <Detail
              file={file}
              item={selectedItem}
              currentBeatId={currentBeatId}
              onUpdate={onUpdate}
              onGoToFolder={(id) => setSelection({ kind: 'folder', id })}
              onRewrite={() => setRewriting(selectedItem.id)}
            />
          ) : (
            <p className="muted empty-state">{t('Pick something to see it here.')}</p>
          )}
        </aside>
      </div>

      {/* The chapter's own page, opened from a box in the table of contents
          (§4a). The room owns the dialog rather than asking the workspace to
          open it, because a room in a window of its own has no workspace in
          front of it — addendum 02 §8's rule that a room on the other monitor
          must not be able to do less. There is no spread here, so no box is
          drawn and no pages are laid. */}
      {/* The note's own screen (§6). The room owns it for `ChapterPageDialog`'s
          reason: a room in a window of its own has no workspace in front of it,
          and addendum 02 §8's rule is that it must not be able to do less. */}
      <NoteDialog
        file={file}
        item={writing ? file.researchItems.find((one) => one.id === writing.id) ?? null : null}
        startOn={writing?.on ?? 'title'}
        onClose={() => setWriting(null)}
      >
        {({ titleRef, bodyRef }) => {
          const open = writing ? file.researchItems.find((one) => one.id === writing.id) : null;
          if (!open) return null;
          return (
            <NoteFields
              file={file}
              item={open}
              rows={16}
              titleRef={titleRef}
              bodyRef={bodyRef}
              onUpdate={onUpdate}
              onGoToFolder={(id) => setSelection({ kind: 'folder', id })}
            />
          );
        }}
      </NoteDialog>

      <FolderBox
        file={file}
        categoryId={folderBox}
        currentBeatId={currentBeatId}
        onClose={() => setFolderBox(null)}
        onUpdate={onUpdate}
        {...(onGoToBeat ? { onGoToBeat } : {})}
      />

      <NoteRewrite
        file={file}
        item={rewriting ? (file.researchItems.find((one) => one.id === rewriting) ?? null) : null}
        currentBeatId={currentBeatId}
        onClose={() => {
          setRewriting(null);
          setRewriteInto(null);
        }}
        onUpdate={onUpdate}
        onPlacedOnPage={onClose}
        {...(rewriteInto ? { placeLabel: t('Add as {sub} in {rewriteInto}', { sub: folderNouns.sub.toLowerCase(), rewriteInto }) } : {})}
        {...(onGoToBeat ? { onGoToBeat } : {})}
      />

      <ChapterPageDialog
        file={file}
        open={chapterPageFor !== null}
        initialMarkerId={chapterPageFor}
        onClose={() => setChapterPageFor(null)}
        onUpdate={onUpdate}
      />
    </>
  );
}

/**
 * *All research*, as folders (addendum 28 §8, from Ken: *it has all your just
 * rough notes on the screen, but that research area should be folders with
 * categories. So you can open that and it'll bring a pop-up box that you can
 * take to another monitor*).
 *
 * Each folder a tile: its name, how much is in it and how much of that is on
 * the track, and the first few notes. A press shows it here; ⧉ or a
 * double-click opens it on its own, in a window of its own in the desktop app.
 */
function FolderGrid({
  file,
  folders,
  onChoose,
  onOpen,
  onEveryNote,
}: {
  file: ProjectFile;
  folders: ResearchFolder[];
  onChoose(id: ResearchCategoryId): void;
  onOpen(id: ResearchCategoryId): void;
  onEveryNote(): void;
}) {
  return (
    <div className="research-folder-grid-wrap">
      <p className="muted small research-folder-grid-hint">
        {t('Click a folder to see its notes here. ⧉ or a double-click opens it in its own window, to put on another monitor.')}{' '}
        <button type="button" className="ghost small" onClick={onEveryNote}>
          {t('Show every note instead')}
        </button>
      </p>
      <ul className="research-folder-grid" aria-label={t('Research folders by category')}>
        {folders.map((folder) => {
          const notes = researchItemsIn(file, { categoryId: folder.category.id });
          const used = notes.filter((one) => noteUsed(file, one)).length;
          return (
            <li key={folder.category.id} className="research-folder-tile" style={{ borderTopColor: folder.category.color ?? undefined }}>
              <button
                type="button"
                className="research-folder-tile-main"
                aria-label={`${folder.category.name}, ${notes.length === 1 ? t('1 note') : t('{count} notes', { count: notes.length })}`}
                onClick={() => onChoose(folder.category.id)}
                onDoubleClick={() => onOpen(folder.category.id)}
              >
                <span className="research-folder-tile-icon" aria-hidden="true">
                  🗀
                </span>
                <span className="research-folder-tile-name">{folder.category.name}</span>
                <span className="muted small">
                  {notes.length === 1 ? t('1 note') : t('{count} notes', { count: notes.length })}
                  {used > 0 ? ` · ${t('{count} used', { count: used })}` : ''}
                  {folder.children.length > 0 ? ` · ${folder.children.length === 1 ? t('1 folder') : t('{count} folders', { count: folder.children.length })}` : ''}
                </span>
                {notes.length > 0 ? (
                  <span className="research-folder-tile-peek muted small">
                    {notes.slice(0, 3).map((one) => (
                      <span key={one.id}>{one.title}</span>
                    ))}
                  </span>
                ) : null}
              </button>
              <button
                type="button"
                className="ghost small research-folder-tile-open"
                aria-label={t('Open {category} in its own window', { category: folder.category.name })}
                title={t('Open in its own window — put it on another monitor')}
                onClick={() => onOpen(folder.category.id)}
              >
                ⧉
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** A folder in a movable box, where the program cannot open a window. */
function FolderBox({
  file,
  categoryId,
  currentBeatId,
  onClose,
  onUpdate,
  onGoToBeat,
}: {
  file: ProjectFile;
  categoryId: ResearchCategoryId | null;
  currentBeatId: BeatId | null;
  onClose(): void;
  onUpdate: ResearchWindowProps['onUpdate'];
  onGoToBeat?(beatId: BeatId): void;
}) {
  const dialog = useModal(categoryId !== null);
  const { placed, grab } = useMovedDialog(dialog, categoryId);
  if (!categoryId) return null;
  return (
    <dialog ref={dialog} className="research-folder-box" aria-label={t('Research folder')} style={placed} onClose={onClose} onCancel={onClose}>
      <header className="bar-grab" onPointerDown={grab}>
        <span className="muted small">{t('Research folder · drag this bar to move it')}</span>
        <button type="button" className="ghost" aria-label={t('Close the folder')} onClick={onClose}>
          ×
        </button>
      </header>
      <ResearchFolderView
        file={file}
        categoryId={categoryId}
        currentBeatId={currentBeatId}
        onUpdate={onUpdate}
        {...(onGoToBeat ? { onGoToBeat } : {})}
      />
    </dialog>
  );
}

const flatten = (folders: ResearchFolder[]): ResearchFolder[] =>
  folders.flatMap((folder) => [folder, ...flatten(folder.children)]);

/**
 * Somebody in the cast, in the side menu.
 *
 * The row carries the delete because **this is where a writer meets the cast**
 * — the panel inside the Characters folder has had one all along, and a person
 * added by accident is added from here. It is the folders' own shape: the name
 * opens them, the × waits until the row is pointed at, and it asks in the
 * graveyard's words rather than this menu's.
 */
/**
 * Making a character, from the menu (§4d).
 *
 * A form of its own rather than a `window.prompt`, which Electron does not
 * implement — see the call site. It is **its own component** because a
 * component declared inside another is a new type on every render, and the
 * `<input>` a writer is typing into is thrown away with the caret in it
 * (addendum 20 §16e).
 *
 * The row **is** the act until it is pressed, so the menu does not carry a box
 * nobody is using: pressing *+ New character* opens the field, Escape and an
 * empty blur put it away, and Enter makes them and opens them in the Creator.
 */
function NewCharacter({ onMake }: { onMake(name: string): void }) {
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState('');

  const done = () => {
    const wanted = name.trim();
    setName('');
    setNaming(false);
    if (wanted.length > 0) onMake(wanted);
  };

  if (!naming) {
    return (
      <button
        type="button"
        className="folder-row"
        title={t('Make a character and open them in the Creator')}
        onClick={() => setNaming(true)}
      >
        <span className="folder-name">{t('+ New character')}</span>
      </button>
    );
  }

  return (
    <form
      className="research-new-cast"
      onSubmit={(event) => {
        event.preventDefault();
        done();
      }}
    >
      <input
        aria-label={t('Who?')}
        placeholder={t('Who?')}
        autoFocus
        value={name}
        onChange={(event) => setName(event.target.value)}
        onBlur={done}
        onKeyDown={(event) => {
          if (event.key !== 'Escape') return;
          setName('');
          setNaming(false);
        }}
      />
    </form>
  );
}

function CastMenuRow({
  file,
  person,
  chosen,
  waiting,
  onOpen,
  onDragOver,
  onDrop,
  onUpdate,
}: {
  file: ProjectFile;
  person: Character;
  chosen: boolean;
  waiting: number;
  onOpen(): void;
  onDragOver(event: DragEvent<HTMLElement>): void;
  onDrop(): void;
  onUpdate: ResearchWindowProps['onUpdate'];
}) {
  const [asking, setAsking] = useState(false);
  return (
    <li>
      <div
        className={chosen ? 'folder-row selected' : 'folder-row'}
        aria-current={chosen ? 'true' : undefined}
        // A note from the phone dropped here is filed *about* them — never as
        // a second person of the same name.
        onDragOver={onDragOver}
        onDrop={onDrop}
      >
        <button
          type="button"
          className="folder-open folder-name"
          title={t('Build {person}: traits, how they show, and what is still on deck', { person: person.name })}
          onClick={onOpen}
        >
          {person.name}
        </button>
        {/* Nothing waiting is not worth a nought beside every name; something
            waiting is worth saying. */}
        {waiting > 0 ? (
          <span className="count muted" title={t('Waiting to be shown')}>
            {waiting}
          </span>
        ) : null}
        <button
          type="button"
          className="ghost danger"
          aria-label={t('Delete {name}', { name: person.name })}
          title={t('Delete {name}', { name: person.name })}
          onClick={() => setAsking(true)}
        >
          ×
        </button>
      </div>
      {asking ? (
        <div className="row-ask">
          <span className="muted small">{describeDeleting(file, { kind: 'character', id: person.id as string })}</span>
          <span className="row-ask-buttons">
            <button
              type="button"
              className="ghost small danger"
              onClick={() => {
                onUpdate((current) => removeCharacter(current, person.id));
                setAsking(false);
              }}
            >
              {t('Delete')}
            </button>
            <button type="button" className="ghost small" onClick={() => setAsking(false)}>
              {t('Keep')}
            </button>
          </span>
        </div>
      ) : null}
    </li>
  );
}

/**
 * **The records a system folder holds** (from Ken: *you add characters, ideas,
 * plot points, locations, etc. They need to be listed in the folders*). The
 * Characters folder holds the cast, Locations the places, Themes the themes
 * and motifs; Ideas, Plot Points and Props are notes folders and hold notes.
 */
const recordsIn = (file: ProjectFile, key: string | null): number =>
  key === 'characters'
    ? file.characters.filter((one) => !one.deletedAt).length
    : key === 'locations'
      ? locationsInOrder(file).length
      : key === 'themes'
        ? themesInOrder(file).length + motifsInOrder(file).length
        : 0;

function FolderNode({
  file,
  folder,
  selection,
  collapsed,
  onToggle,
  onSelect,
  onUpdate,
  dragging,
  onDragStart,
  onDragEnd,
  onDrop,
}: {
  file: ProjectFile;
  folder: ResearchFolder;
  selection: Selection;
  collapsed: ReadonlySet<string>;
  onToggle(id: string): void;
  onSelect(id: ResearchCategoryId): void;
  onUpdate: ResearchWindowProps['onUpdate'];
  dragging: { kind: 'item' | 'folder' | 'capture'; id: string } | null;
  onDragStart(id: string): void;
  onDragEnd(): void;
  onDrop(id: ResearchCategoryId): void;
}) {
  const { category, children } = folder;
  // A system folder counts what it holds as records too: the cast, the places, the themes (from Ken).
  const total = folder.total + recordsIn(file, category.systemKey);
  const seeded = category.systemKey !== null;
  const shut = collapsed.has(category.id);
  const [asking, setAsking] = useState(false);
  const removal = folderRemoval(file, category.id);
  const chosen = selection.kind === 'folder' && selection.id === category.id;

  return (
    <li>
      <div
        className={chosen ? 'folder-row selected' : 'folder-row'}
        style={{ paddingLeft: `${8 + folder.depth * 14}px` }}
        // A seeded folder stays where it is; anything else can be filed.
        draggable={!seeded}
        onDragStart={() => onDragStart(category.id)}
        onDragEnd={onDragEnd}
        onDragOver={(event) => {
          if (dragging) event.preventDefault();
        }}
        onDrop={(event) => {
          event.preventDefault();
          onDrop(category.id);
        }}
      >
        <button
          type="button"
          className="ghost twisty"
          aria-expanded={!shut}
          aria-label={shut ? t('Expand {name}', { name: category.name }) : t('Collapse {name}', { name: category.name })}
          style={{ visibility: children.length > 0 ? 'visible' : 'hidden' }}
          onClick={() => onToggle(category.id)}
        >
          {shut ? '▸' : '▾'}
        </button>
        <span className="folder-dot" style={{ background: category.color ?? 'transparent' }} aria-hidden="true" />
        {/* One click opens the folder, two rename it. The name is text rather
            than a control of its own: a button inside a button is neither
            valid nor navigable. */}
        <button type="button" className="folder-open" onClick={() => onSelect(category.id)}>
          <InlineText
            value={category.name}
            begin="doubleClick"
            ariaLabel="Folder name"
            className="folder-name"
            onCommit={(name) => onUpdate((current) => updateResearchCategory(current, category.id, { name: name || t('Folder') }))}
          />
        </button>
        <span className="count muted">{total}</span>
        <input
          type="color"
          className="folder-colour"
          aria-label={t('Colour of {category}', { category: category.name })}
          value={category.color ?? '#c9a45c'}
          onChange={(event) => onUpdate((current) => updateResearchCategory(current, category.id, { color: event.target.value }))}
        />
        <button
          type="button"
          className="ghost"
          title={t('New folder in this one')}
          aria-label={t('New folder in {category}', { category: category.name })}
          onClick={() => onUpdate((current) => addResearchCategory(current, { name: t('New folder'), parentId: category.id }).file)}
        >
          +
        </button>
        {/* It asks now (addendum 24 §5g). It used to remove the folder on one
            click with the whole explanation in a `title`, which is the answer
            to *what happened to my notes* given where nobody reads it. */}
        {seeded && !removal.allowed ? null : (
          <button
            type="button"
            className="ghost danger"
            title={t('Delete {name}', { name: category.name })}
            aria-label={`Remove ${category.name}`}
            onClick={() => setAsking(true)}
          >
            ×
          </button>
        )}
      </div>
      {asking ? (
        <div className="row-ask">
          <span className="muted small">{removal.sentence}</span>
          <span className="row-ask-buttons">
            {removal.allowed ? (
              <button
                type="button"
                className="ghost small danger"
                onClick={() => {
                  onUpdate((current) => removeResearchCategory(current, category.id));
                  setAsking(false);
                }}
              >
                {t('Delete')}
              </button>
            ) : null}
            <button type="button" className="ghost small" onClick={() => setAsking(false)}>
              {removal.allowed ? t('Keep') : t('Close')}
            </button>
          </span>
        </div>
      ) : null}
      {shut || children.length === 0 ? null : (
        <ul>
          {children.map((child) => (
            <FolderNode
              key={child.category.id}
              file={file}
              folder={child}
              selection={selection}
              collapsed={collapsed}
              onToggle={onToggle}
              onSelect={onSelect}
              onUpdate={onUpdate}
              dragging={dragging}
              onDragStart={onDragStart}
              onDragEnd={onDragEnd}
              onDrop={onDrop}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

/**
 * What a note **is** — its name, its words, its tags and which shelf it is on
 * (addendum 28 §6).
 *
 * **One component, two places**: the dialog a writer types into and the aside
 * that describes the selection. They write the same fields through the same
 * calls, so this is *a second control onto one field* (addendum 20 §16d) and
 * never a second answer — `ChapterStyleFields`' own shape (§9m), which is the
 * only arrangement where the two cannot come to disagree about what a note is.
 *
 * `rows` is the caller's because that is the whole of what differs: the aside
 * has 287px of column and the dialog has the middle of the screen.
 */
function NoteFields({
  file,
  item,
  rows,
  titleRef,
  bodyRef,
  onUpdate,
  onGoToFolder,
}: {
  file: ProjectFile;
  item: ResearchItem;
  rows: number;
  titleRef?: React.RefObject<HTMLInputElement>;
  bodyRef?: React.RefObject<HTMLTextAreaElement>;
  onUpdate: ResearchWindowProps['onUpdate'];
  onGoToFolder(id: ResearchCategoryId): void;
}) {
  const folders = useMemo(() => flatten(researchTree(file)), [file]);
  return (
    <>
      <label className="field">
        {t('Title')}
        <input
          {...(titleRef ? { ref: titleRef } : {})}
          value={item.title}
          onChange={(event) => onUpdate((current) => updateResearchItem(current, item.id, { title: event.target.value }))}
        />
      </label>
      <label className="field">
        {t('Note')}
        <textarea
          {...(bodyRef ? { ref: bodyRef } : {})}
          rows={rows}
          value={item.body}
          onChange={(event) => onUpdate((current) => updateResearchItem(current, item.id, { body: event.target.value }))}
        />
      </label>
      <label className="field">
        {t('Tags')}
        <input
          value={item.tags.join(', ')}
          placeholder={t('comma, separated')}
          onChange={(event) =>
            onUpdate((current) =>
              updateResearchItem(current, item.id, {
                tags: event.target.value.split(',').map((tag) => tag.trim()).filter((tag) => tag.length > 0),
              }),
            )
          }
        />
      </label>
      <label className="field">
        {t('Folder')}
        <select
          aria-label={t('Folder')}
          value={item.categoryId}
          onChange={(event) => {
            const toCategoryId = event.target.value as ResearchCategoryId;
            onUpdate((current) => moveResearchItem(current, { itemId: item.id, toCategoryId, index: 0 }));
            onGoToFolder(toCategoryId);
          }}
        >
          {folders.map((folder) => (
            <option key={folder.category.id} value={folder.category.id}>
              {`${'— '.repeat(folder.depth)}${folder.category.name}`}
            </option>
          ))}
        </select>
      </label>
    </>
  );
}

function Detail({
  file,
  item,
  currentBeatId,
  onUpdate,
  onGoToFolder,
  onRewrite,
}: {
  file: ProjectFile;
  item: ResearchItem;
  currentBeatId: BeatId | null;
  onUpdate: ResearchWindowProps['onUpdate'];
  onGoToFolder(id: ResearchCategoryId): void;
  /** Open the rewrite screen (addendum 28 §7). */
  onRewrite?(): void;
}) {
  const where = file.beats.filter((beat) => item.usedInBeatIds.includes(beat.id));
  // Used means on the track (addendum 28 §7), read off the beats.
  const used = noteUsed(file, item);

  return (
    <>
      <NoteFields file={file} item={item} rows={10} onUpdate={onUpdate} onGoToFolder={onGoToFolder} />

      <div className="research-actions">
        {onRewrite ? (
          <button type="button" onClick={onRewrite}>
            {t('Rewrite and place…')}
          </button>
        ) : null}
        {used ? (
          <button type="button" className="ghost" onClick={() => onUpdate((current) => restoreResearchItem(current, item.id))}>
            {t('Back to not used')}
          </button>
        ) : currentBeatId ? (
          <button
            type="button"
            onClick={() =>
              onUpdate((current) =>
                markResearchUsed(current, {
                  itemId: item.id,
                  confirmed: true,
                  ...(currentBeatId ? { beatId: currentBeatId } : {}),
                }),
              )
            }
          >
            {t('Used in the {sub} I am writing', { sub: subWords(file.project.format).sub })}
          </button>
        ) : null}
        <button
          type="button"
          className="ghost"
          onClick={() => onUpdate((current) => setResearchArchived(current, item.id, !item.archived))}
        >
          {item.archived ? t('Take back out') : t('Put away')}
        </button>
        {/* Delete stands beside *Put away* rather than replacing it, because
            they are two different things a writer means (addendum 24 §1) —
            and it can exist at all because there is now somewhere for a
            mistake to land. It asks, and says where it goes. */}
      </div>

      {where.length > 0 ? (
        <dl className="inspector-facts">
          <dt>{t('Used in')}</dt>
          <dd>{where.map((beat) => beat.title || t('Untitled {sub}', { sub: subWords(file.project.format).sub })).join(', ')}</dd>
        </dl>
      ) : null}

      <RelatedPanel file={file} target={ref('research_item', item.id)} onUpdate={onUpdate} />
    </>
  );
}

/** The plot tracks as records, which is what the Research tab used to show. */
function Plots({ file, onUpdate }: { file: ProjectFile; onUpdate: ResearchWindowProps['onUpdate'] }) {
  return (
    <ul className="research-plots">
      {tracksInOrder(file).map((track) => (
        <PlotRow key={track.id} file={file} track={track} onUpdate={onUpdate} />
      ))}
    </ul>
  );
}

/**
 * One plot, with the × on its row (addendum 24 §5e).
 *
 * A track is **not** a graveyard record — burying one would have to bury its
 * scenes — so the promise the rest of the room keeps is kept here another way:
 * the safe answer comes first and says where the scenes go, and cutting the
 * writing is the second offer rather than what a bare × does.
 */
function PlotRow({
  file,
  track,
  onUpdate,
}: {
  file: ProjectFile;
  track: Track;
  onUpdate: ResearchWindowProps['onUpdate'];
}) {
  const [asking, setAsking] = useState(false);
  const removal = trackRemoval(file, track.id);
  return (
    <li>
          <div className="research-plot-head">
            <input
              type="color"
              className="swatch"
              aria-label={t('Colour of {track}', { track: track.name })}
              value={track.color}
              onChange={(event) => onUpdate((current) => updateTrack(current, track.id, { color: event.target.value }))}
            />
            <InlineText
              value={track.name}
              ariaLabel="Plot name"
              className="research-plot-name"
              onCommit={(name) => onUpdate((current) => updateTrack(current, track.id, { name: name || t('Track') }))}
            />
            <select
              aria-label={t('Kind of {track}', { track: track.name })}
              value={track.kind}
              onChange={(event) => onUpdate((current) => updateTrack(current, track.id, { kind: event.target.value as typeof track.kind }))}
            >
              {trackKindSchema.options.map((kind) => (
                <option key={kind} value={kind}>
                  {kind.replace(/_/g, ' ')}
                </option>
              ))}
            </select>
            <span className="count muted">{removal.sceneCount}</span>
            {/* The last plot keeps no ×: it cannot go, and a control that
                refuses every time is one that lies about what it does. */}
            {removal.allowed ? (
              <button
                type="button"
                className="ghost small danger item-x"
                aria-label={t('Delete {name}', { name: track.name })}
                title={t('Delete {name}', { name: track.name })}
                onClick={() => setAsking(true)}
              >
                ×
              </button>
            ) : null}
          </div>
          {asking ? (
            <div className="row-ask">
              <span className="muted small">{removal.sentence}</span>
              <span className="row-ask-buttons">
                {removal.sceneCount > 0 && removal.moveTo ? (
                  <>
                    <button
                      type="button"
                      className="small"
                      onClick={() => {
                        onUpdate((current) => dissolveTrack(current, track.id));
                        setAsking(false);
                      }}
                    >
                      {t('Move them and delete the plot')}
                    </button>
                    <button
                      type="button"
                      className="ghost small danger"
                      onClick={() => {
                        // Its writing is kept in the Archive, to be put back (from Ken).
                        onUpdate((current) => archiveTrack(current, track.id));
                        setAsking(false);
                      }}
                    >
                      {t('Delete the writing too')}
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className="ghost small danger"
                    onClick={() => {
                      onUpdate((current) => dissolveTrack(current, track.id));
                      setAsking(false);
                    }}
                  >
                    {t('Delete')}
                  </button>
                )}
                <button type="button" className="ghost small" onClick={() => setAsking(false)}>
                  {t('Keep')}
                </button>
              </span>
            </div>
          ) : null}
          <textarea
            rows={2}
            aria-label={t('What {track} is about', { track: track.name })}
            placeholder={t('What this thread of the story is about')}
            value={track.description}
            onChange={(event) => onUpdate((current) => updateTrack(current, track.id, { description: event.target.value }))}
          />
        </li>
  );
}

/**
 * A note, on the shelf (addendum 24 §5g).
 *
 * The delete was §5a's, in the detail beside *Put away*, which is the
 * placement §5d moved every other list away from — a writer looking at the
 * note they want rid of is looking at the **card**. So the × is on the card,
 * waiting until it is pointed at, and *Put away* stays in the detail for the
 * setups' reason: archiving is a decision about the work.
 */
function NoteCard({
  file,
  item,
  colour,
  folderName,
  chosen,
  onChoose,
  onOpen,
  onDragStart,
  onDragEnd,
  onUpdate,
  onFind,
}: {
  file: ProjectFile;
  item: ResearchItem & { usage?: string };
  colour: string | undefined;
  folderName: string;
  chosen: boolean;
  onChoose(): void;
  onOpen(): void;
  onDragStart(): void;
  onDragEnd(): void;
  onUpdate(mutate: (current: ProjectFile) => ProjectFile): void;
  /** **Find in the outline**, on a right-click, for a note sorted into it (from Ken, 6 December). */
  onFind?(): void;
}) {
  const [asking, setAsking] = useState(false);
  const [menuAt, setMenuAt] = useState<{ x: number; y: number } | null>(null);
  const phoneNote = item.origin === 'mobile_capture';
  return (
    <li>
      <div className={phoneNote ? 'research-card-wrap phone' : 'research-card-wrap'}>
        <button
          type="button"
          className={chosen ? 'research-card selected' : 'research-card'}
          style={{ borderLeftColor: colour }}
          aria-current={chosen ? 'true' : undefined}
          draggable
          onDragStart={onDragStart}
          onDragEnd={onDragEnd}
          onClick={onChoose}
          onDoubleClick={onOpen}
          onContextMenu={(event) => {
            if (!onFind) return;
            event.preventDefault();
            onChoose();
            setMenuAt({ x: event.clientX, y: event.clientY });
          }}
        >
          {phoneNote ? (
            /* A note from VC Writer Notes looks as it did on the phone (from
               Ken: *in a little box that looks just like it… if it's too long,
               then you can scroll down within the box*): its category and title
               on one gold line, the day it was caught, and every word of it. */
            <span className="research-card-head phone">
              <span className="phone-note-label">
                {captureKeyName(item.captureCategory ?? 'idea', file.project.format as ProjectFormat)}
                {item.title ? ` · ${item.title}` : ''}
              </span>
              {item.capturedAt ? <span className="phone-note-date muted">{caughtOn(item.capturedAt)}</span> : null}
            </span>
          ) : (
            <span className="research-card-head">
              <span className="research-card-title">{item.title}</span>
            </span>
          )}
          {/* Used means on the track (addendum 28 §7, from Ken: *when used a
              red X will be placed in the corner*). */}
          {noteUsed(file, item) ? (
            <span className="used-x research-card-used" title={t('Used in the book')} aria-label={t('Used in the book')}>
              ✕
            </span>
          ) : null}
          {item.body.trim().length > 0 ? (
            <span className={phoneNote ? 'research-card-body phone' : 'research-card-body'}>{item.body}</span>
          ) : null}
          <span className="research-card-foot muted">
            {folderName}
            {item.tags.length > 0 ? ` · ${item.tags.join(', ')}` : ''}
            {item.archived ? ` · ${t('put away')}` : ''}
          </span>
        </button>
        {/* **× moves the note to the Archive, and asks first, on the card**
            (from Ken, 15 November: *it should say move to archive, and then
            you confirm it* — and then: *I don't see an archive location, but
            that should be what's called graveyard now… when things get
            deleted, they get moved there*). The Archive is the old Graveyard,
            at the foot of the side menu, where Restore brings it back. */}
        <button
          type="button"
          className="ghost small danger card-x"
          aria-label={`Move ${item.title || 'this note'} to the archive`}
          title={t('Move to archive')}
          onClick={() => setAsking(true)}
        >
          ×
        </button>
        {menuAt && onFind ? (
          <ContextMenu
            x={menuAt.x}
            y={menuAt.y}
            label={t('Note')}
            entries={[
              { label: t('Find in the outline'), note: t('Opens the outline beside and shows where this note is sorted.'), onPick: onFind },
              { label: t('Open to write'), onPick: onOpen },
            ]}
            onClose={() => setMenuAt(null)}
          />
        ) : null}
        {asking ? (
          <div className="card-ask" role="alertdialog" aria-label={t('Move this note to the archive?')}>
            <p>
              <strong>{t('Move this note to the archive?')}</strong>
            </p>
            <p className="muted small">{describeDeleting(file, { kind: 'researchItem', id: item.id as string })}</p>
            <span className="card-ask-buttons">
              <button
                type="button"
                className="small danger"
                autoFocus
                onClick={() => {
                  onUpdate((current) => deleteResearchItem(current, item.id));
                  setAsking(false);
                }}
              >
                {t('Move to archive')}
              </button>
              <button type="button" className="ghost small" onClick={() => setAsking(false)}>
                {t('Cancel')}
              </button>
            </span>
          </div>
        ) : null}
      </div>
    </li>
  );
}

/** The day a phone note was caught, as the phone says it: *Nov 5, 2026*. */
const caughtOn = (iso: string): string => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
};

/** A folder's name as the outline column shows it: its number, then its title. */
const folderLabel = (folder: OutlineFolder): string =>
  `${folder.number ? `${folder.number} ` : ''}${folder.title || t('this part')}`;

/**
 * The notes filed under one part of the outline, in the pane beside it (from
 * Ken: *you open that chapter, section, scene, and it has another right-hand
 * menu list of those notes that were dropped in. And you double-click those,
 * and that's where you can rewrite it, and then you can add it as a beat.*)
 *
 * A click shows which one is chosen; a double-click opens the rewrite screen,
 * whose button adds the rewrite as a beat (in the format's own word) in this
 * part. Each note says whether it is already on the track.
 */
function FolderNotes({
  file,
  folder,
  selectedId,
  sub,
  onSelect,
  onRewrite,
  onClose,
  onBackToNotes,
}: {
  file: ProjectFile;
  folder: OutlineFolder;
  selectedId: ResearchItemId | null;
  sub: string;
  onSelect(note: ResearchItem): void;
  onRewrite(note: ResearchItem): void;
  onClose(): void;
  /** Take a note out of this part, back to the notes, to be sorted elsewhere. */
  onBackToNotes(note: ResearchItem): void;
}) {
  return (
    <section className="folder-notes" aria-label={t('Notes filed under {folder}', { folder: folderLabel(folder) })}>
      <header className="folder-notes-head">
        <div>
          <p className="muted small">{t('Filed here')}</p>
          <h4>{folderLabel(folder)}</h4>
        </div>
        <button type="button" className="ghost small" aria-label={t('Close the list')} onClick={onClose}>
          ×
        </button>
      </header>
      {folder.notes.length === 0 ? (
        <p className="muted small">{folder.kind === 'chapter' ? t('Nothing filed here yet. Drag a note onto this chapter in the outline.') : t('Nothing filed here yet. Drag a note onto this part in the outline.')}</p>
      ) : (
        <>
          <p className="muted small">{tr('Double-click a note to rewrite it and add it as a {sub} here.', { sub: sub.toLowerCase() })}</p>
          <ul className="folder-notes-list">
            {folder.notes.map((note) => {
              const used = noteUsed(file, note);
              return (
                <li key={note.id}>
                  <button
                    type="button"
                    className={`folder-note${selectedId === note.id ? ' selected' : ''}${used ? ' used' : ''}`}
                    aria-pressed={selectedId === note.id}
                    onClick={() => onSelect(note)}
                    onDoubleClick={() => onRewrite(note)}
                  >
                    <strong>{note.title || t('Untitled note')}</strong>
                    {note.body.trim() ? <span className="folder-note-body">{note.body.trim()}</span> : null}
                    <span className="folder-note-state muted small">{used ? t('✕ Already used ({thing})', { thing: t(sub).toLowerCase() }) : t('Not used yet')}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          {selectedId && folder.notes.some((note) => note.id === selectedId) ? (
            <button
              type="button"
              className="folder-notes-rewrite"
              onClick={() => {
                const note = folder.notes.find((one) => one.id === selectedId);
                if (note) onRewrite(note);
              }}
            >
              {tr('Rewrite and add as a {sub}…', { sub: sub.toLowerCase() })}
            </button>
          ) : null}
          {selectedId && folder.notes.some((note) => note.id === selectedId) ? (
            <button
              type="button"
              className="ghost small folder-notes-back"
              title={t('Take it out of this part and back to the notes, to drag onto another part')}
              onClick={() => {
                const note = folder.notes.find((one) => one.id === selectedId);
                if (note) onBackToNotes(note);
              }}
            >
              {t('↩ Back to notes')}
            </button>
          ) : null}
        </>
      )}
    </section>
  );
}
