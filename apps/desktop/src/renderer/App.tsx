import { loadSample } from './samples';
import { tell } from './ask';
import { SampleDialog } from './components/SampleDialog';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  addTrack,
  addMarker,
  beginStory,
  isCollection,
  landsInLayout,
  defaultMarkerKind,
  beatsForUnit,
  beatsInStoryOrder,
  projectStats,
  setActBreaks,
  isInstructional,
  describeSavedTo,
  isProseFormat,
  isWordProcessor,
  mainDocument,
  withMainDocument,
  LANE_DEFAULT,
  TRACK_ZOOM_DEFAULT,
  VIEWER_ZOOM_DEFAULT,
  BEAT_CHIP_MAX,
  isInteractive,
  setParagraphStyle,
  setScriptFormat,
  setSectionNumbering,
  storyLayout,
  threadLayout,
  timelineArcs,
  removeDivision,
  startDivision,
  type BeatId,
  type TrackId,
  type ProjectFile,
  type Episode,
  type ProjectFormat,
  type SaveKind,
  type ImportKind,
  type ResearchView,
  type StoryMarkerId,
  type StructuralUnitId,
  type SyncConflict,
  nounsFor,
  outlineRowForBeat,
  sculptorNodeForBeat,
  editReviewOf,
  tallyReview,
  writingLanguageOf,
} from '@vcwriter/domain';
import { DocumentWorkspace } from './document/DocumentWorkspace';
import { documentCommands } from './document/document-commands';
import { guideFor, openCredits, openEditCredits, openGuide } from './help-links';
import { useProject } from './use-project';
import { useBuildStanding } from './use-build-standing';
import { useWritingAccess } from './use-writing-access';
import { ElsewhereNotice } from './components/ElsewhereNotice';
import { useRoom } from './room';
import { usePreference, useSplit } from './use-split';
import { createHub, createTransport, everyFew, type DocumentHub, type GoTarget } from './link';
import { addBeatAfter, addSceneAfter } from './structure';
import {
  DEFAULT_ARRANGEMENT,
  movePane,
  normaliseArrangement,
  paneNamesFor,
  slotOf,
  type Arrangement,
  type PaneId,
  type SlotId,
} from './panes';
import { PaneFrame } from './components/PaneFrame';
import { TitleBar } from './components/TitleBar';
import { StaleBuildNotice } from './components/StaleBuildNotice';
import { UpdateDialog, UpdateNotice, updates, useUpdater, useUpdates } from './updates';
import { FeedbackDialog } from './components/FeedbackDialog';
import { localeTag, t, useLanguage, writingDefault } from './i18n';
import { setSpellingLanguage } from './spelling';
import { WritingNotice } from './components/WritingNotice';
import { Welcome } from './components/Welcome';
import { MasterTimeline } from './components/MasterTimeline';
import { MasterPanel } from './components/MasterPanel';
import { Inspector } from './components/Inspector';
import { SegmentDialog, ShotDialog } from './components/ShotFields';
import { TimelineViewer } from './components/TimelineViewer';
import { DEFAULT_SCRIPT_DISPLAY, type ScriptDisplay, type ScriptLayout } from './components/StoryView';
import { TrackDialog } from './components/TrackDialog';
import { SceneDialog } from './components/SceneDialog';
import { ResearchWindow, type ResearchAt } from './components/ResearchWindow';
import { ProjectHomePanel } from './components/ProjectHomePanel';
import { SculptorWindow } from './components/SculptorWindow';
import { TextMenu } from './components/TextMenu';
import { VerbDictionary } from './components/VerbDictionary';
import { LayoutWindow } from './components/LayoutWindow';
import { AdaptationWindow } from './components/AdaptationWindow';
import { FinalCheckDialog, InnerLifeProvider, finalCheckOwed, innerLifeCount, usesInnerLife } from './components/InnerLife';
import { NoteSorterWindow } from './components/NoteSorterWindow';
import { NarrativeMapWindow } from './components/NarrativeMapWindow';
import { OutlinerWindow } from './components/OutlinerWindow';
import { BeatDialog } from './components/BeatDialog';
import { ChapterPageDialog } from './components/ChapterPageDialog';
import { MarkerDialog } from './components/MarkerDialog';
import { PageBar, type BarRoom, type View } from './components/PageBar';
import { PagePreview } from './components/PagePreview';
import { SheetPreview } from './components/SheetPreview';
import { DEFAULT_PAGE_STYLE, type PageStyle } from './components/ScriptOptions';
import { DEFAULT_PRINT_SETUP, PageSetup, type PrintSetup } from './components/PageSetup';
import { TitlePageDialog } from './components/TitlePageDialog';
import { CastPageDialog } from './components/CastPageDialog';
import { FormatInspector } from './components/FormatInspector';
import { Reports, type ReportTab } from './components/Reports';
import { EpisodeRail } from './components/EpisodeRail';
import { StoryRail } from './components/StoryRail';
import { ImportDialog } from './components/ImportDialog';
import { ImportChooser } from './components/ImportChooser';
import { ProjectsDialog } from './components/ProjectsDialog';
import { NewEpisodeDialog } from './components/NewEpisodeDialog';
import { useWritingClock } from './use-writing-clock';
import { FindPanel } from './components/FindPanel';
import { MenuBar } from './components/MenuBar';
import { BeatPeekLayer } from './components/BeatPeekLayer';
import { RoomBar } from './components/RoomBar';
import { menusFor, type CommandId } from './menus';
import { AccountPanel } from './components/AccountPanel';
import { ActivationDialog } from './components/ActivationDialog';
import { EditorPanel } from './components/EditorPanel';
import { ReadBackPanel } from './components/ReadBackPanel';
import { ReadBackDialog } from './components/ReadBackDialog';
import { RecoveryPanel } from './components/RecoveryPanel';
import { Preferences } from './components/Preferences';
import { applyScheme, DEFAULT_SCHEME, type SchemeId } from './themes';
import { printOptionsFrom, usePrinting } from './printing';
import type { AccountStatus } from '../preload/index';

/**
 * What this machine does with a deleted project, in its own words (spec §4).
 *
 * A writer told their work went to the Trash knows exactly where to look; one
 * told it was "removed" does not. A browser has no bin at all, and saying so
 * before the question is asked is the honest version of a confirmation.
 */
const binFor = (platform: string): { name: string; recoverable: boolean } =>
  platform === 'browser'
    ? { name: 'browser', recoverable: false }
    : { name: platform === 'win32' ? t('Recycle Bin') : 'Trash', recoverable: true };

export default function App() {
  /**
   * Whether this copy may be written in (addendum 32 §8). Asked once here and
   * handed to the document: every change goes through `project.update`, so
   * there is one place to refuse and no call site that has to know.
   */
  const access = useWritingAccess();
  const buildMovedOn = useBuildStanding();
  const project = useProject(access.writable);
  const [view, setView] = useState<View>('write');
  const [selectedBeatId, setSelectedBeatId] = useState<BeatId | null>(null);
  /**
   * What was last clicked into on the tracks: the scene a new beat goes in,
   * and the track a new scene lands in. Held separately from the selected beat
   * because a scene with nothing in it is exactly the one you click before
   * adding the first beat, and it has no beat to be remembered by.
   */
  const [selectedUnitId, setSelectedUnitId] = useState<StructuralUnitId | null>(null);
  const [selectedTrackId, setSelectedTrackId] = useState<TrackId | null>(null);
  const [focusTitleBeatId, setFocusTitleBeatId] = useState<BeatId | null>(null);
  const [focusMode, setFocusMode] = useState(false);
  // What a printing carries, in one place, read by the Preview, the print
  // and the export alike (§13).
  const [printSetup, setPrintSetup] = usePreference<PrintSetup>('printSetup', DEFAULT_PRINT_SETUP);
  const [pageSetupOpen, setPageSetupOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState<ReportTab | null>(null);
  const [episodeRailOpen, setEpisodeRailOpen] = useState(false);
  const [newEpisodeOpen, setNewEpisodeOpen] = useState(false);
  // **What are you importing?** (addendum 33.) The chooser asks, and the kind
  // it answers with is what the import dialog opens knowing — so there is one
  // menu item where there were two, and no screen titled for the wrong thing.
  const [chooserOpen, setChooserOpen] = useState(false);
  const [importKind, setImportKind] = useState<ImportKind | null>(null);
  /**
   * **What this import run has brought in so far** (addendum 33 §10). It is
   * held here rather than in the dialog because the first landing turns a
   * window with no project into one with a project, which is a different tree:
   * the dialog is built again between the rounds, and state kept there is lost
   * exactly where *Import another* is pressed.
   */
  const [imported, setImported] = useState<{ file: ProjectFile; names: string[] } | null>(null);
  const [editorTab, setEditorTab] = useState<'daily' | 'final' | 'grid' | 'index' | 'polarity'>('daily');
  /** Asked once per project per visit: *Resume review*, or start writing. */
  const [resumeDismissed, setResumeDismissed] = useState(false);
  const [account, setAccount] = useState<AccountStatus>({ configured: false, signedIn: false, email: null });
  /**
   * Activating this computer (addendum 41 §10). It opens by itself once, the
   * first time this copy is found unactivated, and again from the notice.
   */
  const [activationOpen, setActivationOpen] = useState(false);
  const offeredActivation = useRef(false);
  useEffect(() => {
    if (!access.needsActivation || offeredActivation.current) return;
    offeredActivation.current = true;
    setActivationOpen(true);
  }, [access.needsActivation]);
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  /**
   * Where a save-as or a copy went (addendum 29 §1). Its own state rather than
   * the sync banner's, because the two say different things and one of them
   * replacing the other would lose a sentence the writer needs.
   */
  const [savedWhere, setSavedWhere] = useState<string | null>(null);
  const [dictationShortcut, setDictationShortcut] = useState<string | null>(null);
  // Conflicts persist until the writer has dealt with them. A sync that
  // overwrote a scene is not resolved by the writer clicking past a status
  // line, and the losing versions live here until they say otherwise.
  const [conflicts, setConflicts] = useState<SyncConflict[]>([]);

  // Per-machine layout preferences (addendum 02 §3), not project data.
  const [inspectorOpen, setInspectorOpen] = usePreference('inspector', true);
  const [scheme, setScheme] = usePreference<SchemeId>('scheme', DEFAULT_SCHEME);
  const [paper, setPaper] = usePreference('paper', true);
  const [preferencesOpen, setPreferencesOpen] = useState(false);
  useEffect(() => applyScheme(scheme), [scheme]);
  const [timelineOpen, setTimelineOpen] = usePreference('timeline', true);
  const [pixelsPerPage, setPixelsPerPage] = usePreference('zoom', TRACK_ZOOM_DEFAULT);
  // How many beats stack in a scene before the next column starts (§4).
  /**
   * **The vertical zoom** (addendum 02 §4e). It replaces `beatsPerColumn`,
   * which said how many beats to stack before wrapping into a second column —
   * a count that was paid for in width. A new key for `panes2`' reason: the
   * old one holds a number that meant something else.
   */
  const [laneHeight, setLaneHeight] = usePreference('laneHeight', LANE_DEFAULT);
  // How wide the beats are drawn in a scene (addendum 02 §4f), kept like the lane.
  const [beatWidth, setBeatWidth] = usePreference('beatWidth', BEAT_CHIP_MAX);
  // The Timeline & Viewer screen: its own zoom, and whose thread is isolated.
  const [viewerZoom, setViewerZoom] = usePreference('viewerZoom', VIEWER_ZOOM_DEFAULT);
  /** Read back, floating over the main screen (from Ken). */
  const [readBackOpen, setReadBackOpen] = useState(false);
  /** Bumped by Read back on a book: the Write page starts reading aloud. */
  const [readAloudAsk, setReadAloudAsk] = useState(0);
  /** Help → Comments and suggestions (addendum 50). */
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  /** The sample projects, from File and Help (from Ken, December 2026). */
  const [sampleOpen, setSampleOpen] = useState(false);
  /** One dialog for the home screen and the workspace alike. */
  const sampleDialogFor = (): React.ReactNode => (
    <SampleDialog
            open={sampleOpen}
            format={project.file?.project.format ?? null}
            onClose={() => setSampleOpen(false)}
            onPick={(sample) => {
              setSampleOpen(false);
              void loadSample(sample)
                .then((made) => project.createFrom(made))
                .catch((cause: unknown) => void tell(cause instanceof Error ? cause.message : t('That sample could not be opened.')));
            }}
          />
  );
  const [isolatedCharacter, setIsolatedCharacter] = useState('');
  // What the Script shows besides the manuscript (addendum 02 §6).
  const [scriptDisplay, setScriptDisplay] = usePreference<ScriptDisplay>('scriptDisplay', DEFAULT_SCRIPT_DISPLAY);
  // One continuous page, or the script dealt out onto sheets (§6.1).
  const [scriptLayout, setScriptLayout] = usePreference<ScriptLayout>('scriptLayout', 'flow');
  // Zero is 'fit the width there is' — a page is 8½ inches and the
  // Script's column is not (§6.1).
  const [scriptZoom, setScriptZoom] = usePreference('scriptZoom', 0);
  // Paper, ink and face: the writer's, per machine, never project data (§6.3).
  const [pageStyle, setPageStyle] = usePreference<PageStyle>('pageStyle', DEFAULT_PAGE_STYLE);
  const [openTrackId, setOpenTrackId] = useState<TrackId | null>(null);
  const [openUnitId, setOpenUnitId] = useState<StructuralUnitId | null>(null);
  const [openBeatId, setOpenBeatId] = useState<BeatId | null>(null);
  const [openMarkerId, setOpenMarkerId] = useState<StoryMarkerId | null>(null);
  const [researchOpen, setResearchOpen] = useState(false);
  /** The Story Sculptor's canvas, over the workspace (addendum 03). */
  const [sculptorOpen, setSculptorOpen] = useState(false);
  const [narrativeOpen, setNarrativeOpen] = useState(false);
  const [outlinerOpen, setOutlinerOpen] = useState(false);
  /** The row the Outliner is asked to show, from a writing screen's Go (from Ken, 13 November). */
  const [outlineFocus, setOutlineFocus] = useState<{ outlineId: string; itemId: string; token: number } | null>(null);
  /** The card the Sculptor is asked to show, from a writing screen or the track. */
  const [sculptorFocus, setSculptorFocus] = useState<{ boardId: string; nodeId: string; token: number } | null>(null);
  /** The Layout room, over the workspace (addendum 20). */
  const [layoutOpen, setLayoutOpen] = useState(false);
  /** Novel to screenplay (the adaptation spec): the Adaptation page, a room over the novel. */
  const [adaptOpen, setAdaptOpen] = useState(false);
  /** A screenplay's Inner life panel (the adaptation spec, Phase 2). */
  const [innerLifeOpen, setInnerLifeOpen] = useState(false);
  /** The final check, waiting to let a print or export go ahead. */
  const [finalCheck, setFinalCheck] = useState<null | (() => void)>(null);
  const [sorterOpen, setSorterOpen] = useState(false);
  /** The Note Sorter was opened from Research: Exit goes back there (from Ken). */
  const [sorterFromResearch, setSorterFromResearch] = useState(false);
  /**
   * File → New project shows the project screen even with one already open:
   * the format is chosen there, beside the title and a word on what each one
   * does, rather than guessed from a menu item's noun.
   */
  const [startingNew, setStartingNew] = useState(false);
  /** The title page's own screen: a page of the document, off the File menu. */
  const [titlePageOpen, setTitlePageOpen] = useState(false);
  const [castPageOpen, setCastPageOpen] = useState(false);
  const [formatInspectorOpen, setFormatInspectorOpen] = useState(false);
  /** A part the Layout room should open on when it is opened (§16b). */
  const [layoutOpenOn, setLayoutOpenOn] = useState<'title_page' | 'copyright' | null>(null);
  const [chapterPageOpen, setChapterPageOpen] = useState(false);
  /** The chapter the page dialog opens on, when a caller has one in hand; null is the first. */
  const [chapterPageMarkerId, setChapterPageMarkerId] = useState<string | null>(null);
  const openChapterPage = useCallback((markerId?: string) => {
    setChapterPageMarkerId(markerId ?? null);
    setChapterPageOpen(true);
  }, []);
  /** Whose page it is: an episode's, or — null — the project's own. */
  const [titlePageEpisode, setTitlePageEpisode] = useState<Episode | null>(null);
  /** Set when something sent the writer to research to look at one thing. */
  const [researchView, setResearchView] = useState<ResearchView | undefined>(undefined);
  /** Which of Research's own screens to land on, where something sent us there. */
  const [researchAt, setResearchAt] = useState<ResearchAt | undefined>(undefined);
  // A link's arc clicked on a timeline opens Research ▸ Links with that link lit.
  const [focusLink, setFocusLink] = useState<{ id: string; nonce: number } | null>(null);
  // Where the four sections sit, and which of them are in windows of their
  // own right now (addendum 02 §8).
  /**
   * **A new key, because the old one holds the old default** (addendum 02
   * §8a). The arrangement is remembered per machine, so every machine that
   * has ever opened the workspace has `panes` written with the viewer on top
   * — and for nearly all of them that was not somebody choosing an
   * arrangement, it was the one they were handed. Changing
   * `DEFAULT_ARRANGEMENT` alone would have reached nobody who had already
   * opened the program, which is the shape of fault this project has spent
   * the week finding. `layout.pageZoom` replaced `layout.zoom` for the same
   * reason (addendum 20 §9e). Anybody who really had dragged the two apart
   * puts them back with the one drag that is already there.
   */
  const [storedArrangement, setArrangement] = usePreference<Arrangement>('panes2', DEFAULT_ARRANGEMENT);
  const chosenArrangement = useMemo(() => normaliseArrangement(storedArrangement), [storedArrangement]);
  const [detached, setDetached] = useState<string[]>([]);
  const [dragging, setDragging] = useState<PaneId | null>(null);
  // Find and replace, opened from the Editor menu (§13).
  const [finding, setFinding] = useState<'off' | 'find' | 'replace'>('off');
  const [findStep, setFindStep] = useState(0);
  const [platform, setPlatform] = useState('');
  /** The list of projects on this machine, while it is open (spec §4). */
  const [projectsOpen, setProjectsOpen] = useState(false);
  /** Bumped when a project is deleted, so the recents are read again. */
  const [projectsChanged, setProjectsChanged] = useState(0);
  // The Edit-page proportions (addendum 02 §3): a quarter for the script,
  // and of the rest, just under half for the viewport above the tracks.
  // The script column starts wide enough to read its page (from Ken: the
  // manuscript is a sheet of 8½ by 11 paper, scaled to the column). A new key,
  // so the wider start reaches everyone once; the divider still moves it.
  const columns = useSplit({ key: 'scriptColumnWidth', initial: 0.4, min: 300, reserve: 640, axis: 'x' });
  /**
   * Short form is written on the sheet, so the sheet opens at full size and
   * the timeline is the strip docked under it (addendum 05 §3e). Its own key,
   * because a board's proportions are not a script's.
   */
  const shortForm = project.file?.project.format === 'short_form';
  /**
   * The stage's divider sizes whatever is **on top**, which since §8a is the
   * plot tracks — so this is Ken's *I want to be able to adjust the height of
   * it too*, and it needed no new gesture, only the right numbers under it.
   *
   * Its **key is new** for the arrangement's own reason: `viewportHeight`
   * holds a height somebody chose for the *viewer*, and handing that to the
   * tracks would open the screen at a size nobody picked for what is now
   * there. The minimum and the reserve swap sides with the panes — the floor
   * is the tracks' (a ruler, the acts row and a track or two) and what is
   * kept back is the viewer's — so the tracks can be dragged tall enough to
   * work in, which is the point of the whole change.
   */
  const rows = useSplit({
    /**
     * **A new key, for §8a's own reason.** The split is per machine, so every
     * machine that has opened the workspace has `tracksHeight` written with
     * 0.58 in it — and for nearly all of them that was not a choice but what
     * they were handed, which is exactly the argument §8a made when it minted
     * `tracksHeight` over `viewportHeight` and `panes2` over `panes`. Changing
     * the default alone would have reached nobody who had already opened the
     * program, which is the fault this project keeps finding in itself.
     */
    key: shortForm ? 'sheetHeight' : 'stageSplit',
    // Enough for the board and the segments under it without a scrollbar,
    // and every pixel above that to the sheet. On a script the tracks open
    // **It opens on the middle** (§4e, from Ken: *I would like by default it
    // to start in the center, not pushed up towards the top, just to give it
    // room to make it look a little bit more appealing and easy on the eyes
    // when you open it up*). §8a put it at 0.58 to say the tracks are the
    // surface and the viewer the summary, which is true and is not worth a
    // screen that opens lopsided — and on a book there is no viewer under it
    // at all now, so the number only ever spoke about a script.
    initial: shortForm ? 0.68 : 0.5,
    min: shortForm ? 240 : 200,
    // The strip under the sheet has two tracks to show — the board and the
    // segments — so it is never squeezed below the height of both.
    reserve: shortForm ? 270 : 160,
    axis: 'y',
  });

  /** Where the board's playhead is while it plays, shared by sheet and timeline. */
  const [boardSeconds, setBoardSeconds] = useState<number | null>(null);

  /**
   * Where the sections sit. Short form does not get a say: the sheet is the
   * document and it takes the stage, with the timeline under it (addendum 05
   * §3e). The viewer is parked in the side column, which short form does not
   * draw — a commercial has nothing to view that the board does not show.
   */
  const arrangement: Arrangement = shortForm
    ? { left: 'viewer', top: 'script', bottom: 'tracks', right: 'inspector' }
    : chosenArrangement;

  const file = project.file;
  // The room this window is in, where it is in one (addendum 07 §6).
  const room = useRoom();
  const beats = useMemo(() => (file ? beatsInStoryOrder(file) : []), [file]);
  const selectedBeat = beats.find((beat) => beat.id === selectedBeatId) ?? beats[0] ?? null;
  /**
   * What the last Edit Check left open, read **as the project opens** — the
   * next session's reminder (editor spec §6.3), not a count that follows the
   * writer around while they work through it.
   */
  const [resumeReview, setResumeReview] = useState(0);
  /** Bumped by Editor → AI check…, so the Edit Check opens its AI check panel. */
  const [aiCheckAsked, setAiCheckAsked] = useState(0);
  const openedProjectId = file?.project.id ?? null;
  useEffect(() => {
    setResumeDismissed(false);
    setResumeReview(file ? tallyReview(editReviewOf(file)).open : 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openedProjectId]);

  // Opened from a task in the Writers Room (addendum 07 §31): the beat it is
  // about opens straight away, once. `?beat=` names it, or `?scene=` its scene
  // (the first beat in it). Anything not in this draft is left alone.
  const taskLinked = useRef(false);
  useEffect(() => {
    if (taskLinked.current || !file || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (!params.get('room')) return;
    taskLinked.current = true;
    const beatParam = params.get('beat');
    const sceneParam = params.get('scene');
    const target = beatParam
      ? beats.find((beat) => (beat.id as string) === beatParam)
      : sceneParam
        ? beats.find((beat) => (beat.unitId as string) === sceneParam)
        : undefined;
    if (target) {
      setSelectedBeatId(target.id);
      setOpenBeatId(target.id);
    }
  }, [file, beats]);
  const stats = file ? projectStats(file) : null;
  // The story's geometry, paginated once per document rather than once per
  // pane: the timeline, the viewport and the script all draw from these.
  const layout = useMemo(() => (file ? storyLayout(file) : null), [file]);
  const arcs = useMemo(() => (file ? timelineArcs(file) : null), [file]);
  const threads = useMemo(
    () => (file && layout && arcs ? threadLayout(file, { layout, arcs }) : null),
    [file, layout, arcs],
  );
  const pages = layout ? Math.ceil(layout.totalPages) : 0;

  // A preference stored before an option existed has no answer for it, so
  // the defaults fill in underneath rather than leaving it undefined.
  const setup = useMemo(() => ({ ...DEFAULT_PRINT_SETUP, ...printSetup }), [printSetup]);


  const clearTitleFocus = useCallback(() => setFocusTitleBeatId(null), []);

  // ------------------------------------------------ the same project, elsewhere

  /**
   * The workspace is the one window that holds the document (addendum 02 §8).
   * Every section that has been moved to a window of its own edits it from
   * there over the link: it proposes, this window decides and publishes, and
   * the autosave below stays the only thing that writes to disk.
   */
  const hub = useRef<DocumentHub | null>(null);
  const latest = useRef<{ file: ProjectFile | null; path: string | null }>({ file: null, path: null });
  latest.current = { file: project.file, path: project.path };
  /**
   * What a room asked the workspace to do (addendum 29 §1). A ref for
   * `latest`'s own reason — the hub must outlive every document, so it cannot
   * close over a callback that is rebuilt as the project changes.
   */
  const fromRoom = useRef<(name: 'saveAs' | 'saveCopy') => void>(() => undefined);
  /** A Go pressed in a window of its own (from Ken, 15 November), kept current as `fromRoom` is. */
  const goFromRoom = useRef<(to: GoTarget, beatId: string) => void>(() => undefined);

  useEffect(() => {
    const made = createHub({
      transport: createTransport(),
      // A held-down key in another window is one document a few times a
      // second, not one per character.
      schedule: everyFew(60),
      onProposal: (next) => project.replace(next),
      current: () => latest.current,
      onCommand: (name) => fromRoom.current(name),
      onGo: (to, beatId) => goFromRoom.current(to, beatId),
    });
    hub.current = made;
    return () => {
      hub.current = null;
      made.stop();
    };
    // The project's `replace` is stable; the hub must outlive every document.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (project.file) hub.current?.publish(project.file, project.path);
  }, [project.file, project.path]);

  // Which sections are out of the workspace, so it can hold their places.
  useEffect(() => {
    const panes = window.vcwriter?.panes;
    if (!panes) return;
    void panes.list().then((result) => {
      if (result.ok && result.data) setDetached(result.data);
    });
    return panes.onChanged(setDetached);
  }, []);

  const openPane = useCallback((pane: string) => {
    void window.vcwriter?.panes?.open(pane);
  }, []);
  // A link's arc clicked on either timeline opens Research ▸ Links at it (from Ken).
  const openStoryLink = (linkId: string) => {
    setFocusLink({ id: linkId, nonce: Date.now() });
    if (detached.includes('research')) openPane('research');
    else setResearchOpen(true);
  };
  const closePane = useCallback((pane: string) => {
    void window.vcwriter?.panes?.close(pane);
  }, []);

  // Focus mode is the Write page and nothing else, so going anywhere else
  // leaves it (addendum 02 §11): another page, or a room over the page.
  // Without this the room closed onto the focus view again, and a writer who
  // had wandered into Research could not find the way back out.
  useEffect(() => {
    if (focusMode && (view !== 'write' || researchOpen || sculptorOpen || outlinerOpen || layoutOpen || narrativeOpen)) setFocusMode(false);
  }, [focusMode, view, researchOpen, sculptorOpen, outlinerOpen, layoutOpen, narrativeOpen]);

  // Keyboard: focus mode, the panes, and stepping through beats (addendum 02 §11).
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const chord = (event.metaKey || event.ctrlKey) && event.shiftKey;
      const mod = event.metaKey || event.ctrlKey;
      // Undo, for everything (§6c, from Ken). It is handled here rather than
      // left to the field under the cursor because every change to the
      // document — a typed letter as much as a merge — goes through the same
      // `update`, so one stack already holds both and two undos on one screen
      // would fight over which had happened last.
      const undoKey = mod && !event.shiftKey && event.key.toLowerCase() === 'z';
      const redoKey = (mod && event.shiftKey && event.key.toLowerCase() === 'z') || (mod && event.key.toLowerCase() === 'y');
      // A document keeps its own undo, as Word does (addendum 42). In the
      // page the editor has already taken the key; anywhere else, it is sent
      // there rather than undoing the project under it.
      if ((undoKey || redoKey) && documentCommands.current) {
        const inPage = event.target instanceof Element && event.target.closest('.wp-sheet');
        if (!inPage) {
          event.preventDefault();
          if (undoKey) documentCommands.current.undo();
          else documentCommands.current.redo();
        }
        return;
      }
      if (undoKey) {
        event.preventDefault();
        project.undo();
        return;
      }
      if (redoKey) {
        event.preventDefault();
        project.redo();
        return;
      }
      if (chord && event.key.toLowerCase() === 'f') {
        event.preventDefault();
        setFocusMode((current) => !current);
      } else if ((event.metaKey || event.ctrlKey) && event.altKey && !event.shiftKey && event.code === 'KeyI') {
        // Ctrl/Cmd+Alt+I: the Inspector. Ctrl/Cmd+Shift+P is Export PDF in
        // the File menu, and one key for two things did whichever won.
        event.preventDefault();
        setInspectorOpen(!inspectorOpen);
      } else if (chord && event.key.toLowerCase() === 'l') {
        event.preventDefault();
        setTimelineOpen(!timelineOpen);
      } else if (event.altKey && (event.key === 'PageUp' || event.key === 'PageDown')) {
        event.preventDefault();
        const position = beats.findIndex((beat) => beat.id === selectedBeat?.id);
        const next = beats[position + (event.key === 'PageDown' ? 1 : -1)];
        if (next) setSelectedBeatId(next.id);
      } else if (event.key === 'Escape') {
        setFocusMode(false);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [beats, selectedBeat, inspectorOpen, timelineOpen, setInspectorOpen, setTimelineOpen, project]);

  useEffect(() => {
    void window.vcwriter.accountStatus().then((result) => {
      if (result.ok && result.data) setAccount(result.data);
    });
    void window.vcwriter.appInfo().then((result) => {
      if (!result.ok || !result.data) return;
      setPlatform(result.data.platform);
      setDictationShortcut(
        result.data.platform === 'darwin' ? t('press Fn twice') : result.data.platform === 'win32' ? t('Windows key + H') : null,
      );
    });
  }, []);

  // ------------------------------------------------------- adding structure
  // Each adds after the selection and selects what it made (§4 of the
  // addendum), computed from the current document so the new id is known.

  const selection = useMemo(
    () => ({ trackId: selectedTrackId, unitId: selectedUnitId, beat: selectedBeat }),
    [selectedTrackId, selectedUnitId, selectedBeat],
  );

  const addSceneAfterSelection = useCallback(() => {
    if (!file) return;
    const made = addSceneAfter(file, selection);
    if (!made) return;
    project.update(() => made.file);
    setSelectedBeatId(made.beatId);
    setSelectedUnitId(made.unitId);
    setFocusTitleBeatId(made.beatId);
  }, [file, selection, project]);

  const addBeatAfterSelection = useCallback(() => {
    if (!file) return;
    const made = addBeatAfter(file, selection);
    if (!made) return;
    project.update(() => made.file);
    setSelectedBeatId(made.beatId);
    setSelectedUnitId(made.unitId);
    setFocusTitleBeatId(made.beatId);
  }, [file, selection, project]);

  const addTrackToProject = useCallback(() => {
    project.update((current) => addTrack(current, { name: 'New track' }).file);
  }, [project]);

  // A collection's new story: a section of its own at the end, and the
  // marker that names it (addendum 22 §3).
  const addStoryAtEnd = useCallback(() => {
    if (!file) return;
    const made = beginStory(file, { title: 'New story' });
    project.update(() => made.file);
    setSelectedUnitId(made.unitId);
  }, [file, project]);

  const addActAtSelection = useCallback(() => {
    if (!selectedBeat) return;
    project.update((current) => addMarker(current, {
            unitId: selectedBeat.unitId,
            title: '',
            kind: defaultMarkerKind(current.project.format),
          }).file);
  }, [selectedBeat, project]);

  // ------------------------------------------------------------- sync, export

  const sync = useCallback(async () => {
    if (!file) return;
    setSyncing(true);
    setSyncMessage(null);
    // Flush first so the merge sees what is actually on disk.
    await project.saveNow();

    const result = await window.vcwriter.syncProject({
      file,
      ...(project.path ? { path: project.path } : {}),
    });
    setSyncing(false);
    if (!result.ok || !result.data) {
      setSyncMessage(result.error ?? t('Sync failed'));
      return;
    }

    const { merged, conflicts: fresh, summary } = result.data;
    project.replace(merged);

    const parts: string[] = [];
    if (summary.pulled > 0) parts.push(t('{count} in', { count: summary.pulled }));
    if (summary.pushed > 0) parts.push(t('{count} out', { count: summary.pushed }));
    if (summary.deletedLocally > 0) parts.push(t('{count} removed', { count: summary.deletedLocally }));
    if (summary.revivedByEdit > 0) parts.push(t('{revivedByEdit} kept after an edit elsewhere', { revivedByEdit: summary.revivedByEdit }));
    if (fresh.length > 0) {
      // Name what was overwritten rather than reporting a number, and say
      // where the overwritten version went: it still exists, and telling
      // someone their work was replaced without telling them how to get it
      // back is the half of this that would actually hurt.
      setConflicts((current) => [
        ...fresh,
        ...current.filter((existing) => !fresh.some((candidate) => candidate.id === existing.id)),
      ]);
      const names = fresh
        .slice(0, 3)
        .map((conflict) => conflict.label)
        .join(', ');
      parts.push(
        fresh.length === 1
          ? t('1 conflict — kept the newer edit of {names}. The other versions are under Recovery.', { names })
          : t('{count} conflicts — kept the newer edit of {names}. The other versions are under Recovery.', { count: fresh.length, names }),
      );
    }
    setSyncMessage(parts.length === 0 ? t('Already up to date') : parts.join(' · '));
  }, [file, project]);

  /**
   * Which document is being printed (addendum 05 §8).
   *
   * Left alone it is the one the project has — a script, or in short form the
   * **sheet**, which is what a commercial's document *is*. `'board'` asks for
   * the other one: the frames on their own, for a wall. `'grid'` is the Story
   * Grid tab as a document (addendum 04 §8), and `'outline'` is the Outliner's
   * tree as one (addendum 06 §12) — which takes the outline's id with it,
   * because a project may hold more than one.
   */
  /**
   * Printing, from the one module that knows how (addendum 02 §13). The
   * workspace gives it a flush, because the workspace owns the file; a room in
   * a window of its own uses the same module without one.
   */
  const printing = usePrinting({ file, setup, stamp: room.stamp, flush: () => project.saveNow() });
  /**
   * **The final check** (the adaptation spec, Phase 2): before a screenplay's
   * script is printed or exported, the Must show items still unused, by
   * character. It never blocks — *Continue* goes ahead.
   */
  const checkFirst =
    <A extends unknown[], R>(run: (...args: A) => Promise<R>) =>
    (...args: A): Promise<R | void> => {
      if (args[0] === undefined && file && finalCheckOwed(file)) {
        setFinalCheck(() => () => void run(...args));
        return Promise.resolve();
      }
      return run(...args);
    };
  const print = checkFirst(printing.print);
  const exportPdf = checkFirst(printing.exportPdf);
  const exportDocx = checkFirst(printing.exportDocx);
  const exporting = printing.busy;
  const exportMessage = printing.message;
  const printOptions = useMemo(() => printOptionsFrom(setup, room.stamp), [setup, room.stamp]);

  /**
   * The workspace as it opens (addendum 02 §8).
   *
   * Sections can be swapped about, dragged to other places and taken out to
   * windows of their own, and after enough of that nobody remembers where
   * anything started. **One item puts it all back**: everything docked, in its
   * default place, at its default size, with focus mode off.
   */
  const resetWindows = useCallback(() => {
    detached.forEach((pane) => closePane(pane));
    setArrangement(DEFAULT_ARRANGEMENT);
    setInspectorOpen(true);
    setTimelineOpen(true);
    setFocusMode(false);
    // Null is "no remembered size", which is how the splits read their own
    // defaults — the same path a machine that has never been dragged takes.
    columns.reset();
    rows.reset();
  }, [detached, closePane, setArrangement, setInspectorOpen, setTimelineOpen, columns, rows]);

  // ------------------------------------------------------------ the menus

  // The writing log's clock: it runs whenever a project is open, and counts
  // the time actually spent typing rather than the time the app is up (§15).
  useWritingClock(file !== null, project.update);

  /**
   * Save as, and save a copy (addendum 29 §1). **One function for both**, so
   * the two menu items cannot come to mean different things, with the kind the
   * only argument — and it **says where it went**, since Ken's ask ends on
   * re-finding the file and *Saved* answers nothing about that.
   *
   * A dismissed dialog says nothing at all: the writer changed their mind,
   * and a banner reporting it would read as a fault.
   */
  const saveSomewhere = useCallback(
    async (kind: SaveKind) => {
      const saved = await project.saveAs(kind);
      if (saved) setSavedWhere(describeSavedTo(saved));
    },
    [project],
  );

  // The one place a room's ask lands, assigned rather than passed because the
  // hub is built once and this is rebuilt whenever the project is.
  fromRoom.current = (name) => void saveSomewhere(name === 'saveAs' ? 'as' : 'copy');

  /**
   * What every menu item does (addendum 02 §13). The menus themselves know
   * only a command's name and label; this is the one place that knows what
   * is open and can act on it, which is why it lives here and not there.
   */
  /**
   * Where each kind goes (addendum 33). Six open the import dialog knowing
   * which — four making a project and two adding to the one open, which is
   * **one screen** since §10: a second dialog that imported a story was a
   * second answer to what an import is, and it had none of the controls this
   * one grew. Two are Research's own, and go to the room that already does
   * them rather than to a second copy built on this menu.
   */
  const chooseImport = useCallback(
    (kind: ImportKind) => {
      if (kind === 'notes' || kind === 'graphics') {
        setResearchAt(kind === 'notes' ? 'importer' : 'graphics');
        return detached.includes('research') ? openPane('research') : setResearchOpen(true);
      }
      return setImportKind(kind);
    },
    [detached, openPane],
  );

  /**
   * What is in front of the writer once the document is in.
   *
   * **A collection lands in Layout**, which is Ken's own sentence — *in
   * between, it will create the layout where you can reorder how the stories
   * are, and then you can insert chapter pages* — and is **a route rather
   * than a feature**: the room has dragged the parts into order and made the
   * chapter pages since addendum 20 §9a, and somebody who has just handed
   * over nine documents has no way of knowing that is where the order is
   * set. Every other kind lands where an import has always landed, the
   * manuscript being the thing to look at.
   */
  const adoptImport = useCallback(
    (file: ProjectFile) => {
      /**
       * **A project arriving lands in a project** (addendum 33 §10, from Ken:
       * *instead of adding it at the end it erased everything I did and all my
       * work is gone*).
       *
       * This was `project.replace`, which keeps the **path** — so a book
       * imported with one open was written into the open project's own file,
       * over a finished story, with no ask and nothing to go back to: a
       * different document drops the undo history, and the preview answers
       * `listSnapshots` with nothing at all. *A new project* has to mean one,
       * so what is open is flushed and left where it is and the document that
       * arrived gets a file of its own.
       */
      void project.createFrom(file);
      if (landsInLayout(file.project.format)) setLayoutOpen(true);
    },
    [project],
  );

  /**
   * **The next story, into the project that is open** (addendum 33 §10, from
   * Ken: *there needs to be a button for next story. And when you add it, it
   * adds it onto the end*). The same dialog, the same marks, the same order
   * list — only where it lands differs, which is what the kind says.
   */
  const addImported = useCallback(
    (next: ProjectFile) => {
      /**
       * **Never onto another project.** `update` writes what it is given into
       * whatever is open, so an append that arrived while the window was still
       * standing in the project before it would write a second book over the
       * first — which is the fault this section exists to remove, said once
       * more where it could come back.
       */
      project.update((current) => (current.project.id === next.project.id ? next : current));
    },
    [project],
  );

  /** The import dialog's two landings, each remembering what came in. */
  const landImport = useCallback(
    (file: ProjectFile, names: string[]) => {
      adoptImport(file);
      setImported({ file, names });
    },
    [adoptImport],
  );
  const addToImport = useCallback(
    (file: ProjectFile, names: string[]) => {
      addImported(file);
      setImported({ file, names });
    },
    [addImported],
  );
  const closeImport = useCallback(() => {
    setImportKind(null);
    setImported(null);
  }, []);

  const runCommand = useCallback(
    (command: CommandId) => {
      // A document's own versions of the commands it shares with every
      // project (addendum 42).
      const doc = documentCommands.current;
      if (doc) {
        switch (command) {
          case 'editor.undo':
            return doc.undo();
          case 'editor.redo':
            return doc.redo();
          case 'editor.find':
            return doc.find();
          case 'editor.replace':
            return doc.replace();
          case 'editor.findNext':
            return doc.findNext();
          case 'file.pageSetup':
            return doc.pageSetup();
          case 'file.print':
            return doc.print();
          case 'file.exportPdf':
            return doc.exportPdf();
          case 'file.exportDocx':
            return doc.exportDocx();
          case 'file.save':
          case 'file.saveAs':
          case 'file.saveCopy':
          case 'file.close':
            // Whatever is still settling goes into the project first.
            doc.flush();
            break;
          default:
            break;
        }
      }
      switch (command) {
        case 'file.new':
          // The project screen, not six menu items. What kind of thing this
          // is going to be is the first decision of the work, and it is made
          // where the title and the author are, beside what each format does.
          return setStartingNew(true);
        case 'file.open':
          return void project.openProject();
        // **The question before the file** (addendum 33): one menu item, a
        // chooser, and each kind routed to the screen that knows it.
        case 'file.import':
          return setChooserOpen(true);
        case 'file.openSample':
        case 'help.sample':
          return setSampleOpen(true);
        case 'file.projects':
          return setProjectsOpen(true);
        case 'file.save':
          return void project.saveNow();
        // **Two acts, and until now one item that did neither** (addendum 29
        // §1): `file.saveAs` was labelled *Save a copy…* and called
        // `saveNow()`, an ordinary save to the same file — so the act was its
        // own label's opposite, with the accelerator working and nothing
        // erroring. Both go through the one `saveAs`, which differs only in
        // whether what comes back is adopted, and both say where it landed,
        // because *finding it again* is the whole of what was asked for.
        case 'file.saveAs':
          return void saveSomewhere('as');
        case 'file.saveCopy':
          return void saveSomewhere('copy');
        case 'file.titlePage':
          // **On a book the title page is the book's** (§16b, from Ken: *the
          // title page dialogue box not showing — probably same problem as
          // copyright had*). It was: the one route the menu documents landed
          // on the screenplay's front page — Written by, Contact, Draft date
          // — which is a different page of a different kind of document, so
          // the panel he had just specified read as unbuilt. The book's is
          // the Layout room's own screen, because its preview is the page as
          // the book sets it, so this opens the room on it.
          if (file && isProseFormat(file.project.format)) {
            setLayoutOpenOn('title_page');
            setLayoutOpen(true);
            return;
          }
          setTitlePageEpisode(null);
          return setTitlePageOpen(true);
        case 'file.castPage':
          return setCastPageOpen(true);
        case 'file.chapterPage':
          return openChapterPage();
        case 'file.pageSetup':
          return setPageSetupOpen(true);
        case 'file.print':
          return void print();
        case 'file.exportPdf':
          return void exportPdf();
        case 'file.exportDocx':
          return void exportDocx();
        case 'file.printBoard':
          return void print('board');
        case 'file.exportBoard':
          return void exportPdf('board');
        case 'file.preferences':
          return setPreferencesOpen(true);
        case 'file.account':
          return setView('account');
        case 'file.recovery':
          return setView('recovery');
        case 'file.close':
          return project.closeProject();

        // The same act the keys do (§6c): one undo for the whole program.
        case 'editor.undo':
          return project.undo();
        case 'editor.redo':
          return project.redo();

        case 'editor.find':
          return setFinding('find');
        case 'editor.replace':
          return setFinding('replace');
        case 'editor.findNext':
          // The panel does the stepping; this only nudges it, so the
          // keystroke works with the cursor anywhere.
          setFinding((current) => (current === 'off' ? 'find' : current));
          return setFindStep((step) => step + 1);
        case 'editor.reformat':
          return setOpenBeatId(selectedBeat?.id ?? null);
        case 'editor.daily':
          setEditorTab('daily');
          return setView('editor');
        case 'editor.aiCheck':
          setEditorTab('daily');
          setAiCheckAsked((count) => count + 1);
          return setView('editor');
        case 'editor.buyCredits':
          return openEditCredits();
        case 'editor.final':
          setEditorTab('final');
          return setView('editor');
        case 'editor.storyGrid':
          setEditorTab('grid');
          return setView('editor');
        case 'editor.index':
          setEditorTab('index');
          return setView('editor');
        case 'editor.polarity':
          setEditorTab('polarity');
          return setView('editor');
        case 'editor.readBack':
          // A book reads aloud from its own page, as the bar's Read back does (from Ken, 27 November:
          // the instructional book's Read back opened the old screen, its Play greyed out).
          if (file && isProseFormat(file.project.format)) {
            closeRooms();
            setView('write');
            return setReadAloudAsk((n) => n + 1);
          }
          return setView('readback');

        case 'file.new.episode':
          // Only a series has episodes; elsewhere the item does nothing but
          // say so, which is better than a menu that lies about what it does.
          if (file?.project.format !== 'series') return undefined;
          return setNewEpisodeOpen(true);
        case 'window.episodes':
          return setEpisodeRailOpen((current) => !current);

        case 'reports.writing':
          return setReportOpen('writing');
        case 'reports.story':
          return setReportOpen('story');
        case 'reports.narrative':
          return setReportOpen('narrative');

        case 'window.script':
        case 'window.viewer':
        case 'window.tracks':
        case 'window.inspector':
        case 'window.research':
        case 'window.outliner':
        case 'window.sculptor':
        case 'window.narrative':
        case 'window.layout':
        case 'window.sorter':
        case 'window.editors': {
          // Ticked means it is out; choosing it again brings it back.
          const pane = command.slice('window.'.length);
          // A room sent out closes the copy laid over the workspace, or the
          // writer is left looking at the same board twice.
          if (!detached.includes(pane)) {
            if (pane === 'outliner') {
              setOutlinerOpen(false);
              // On a book the Outliner is a page (addendum 19 §5), and the
              // page it was on has gone to the other screen.
              if (view === 'outline') setView('write');
            }
            if (pane === 'sculptor') setSculptorOpen(false);
            if (pane === 'narrative') setNarrativeOpen(false);
            if (pane === 'layout') setLayoutOpen(false);
            if (pane === 'sorter') setSorterOpen(false);
            if (pane === 'research') setResearchOpen(false);
            // The editors are a page rather than an overlay, so what is left
            // behind is the page bar sitting on a page that has gone.
            if (pane === 'editors' && view === 'editor') setView('write');
          }
          return detached.includes(pane) ? closePane(pane) : openPane(pane);
        }
        case 'window.beat':
          return selectedBeat ? openPane(`beat:${selectedBeat.id}`) : undefined;
        case 'window.bringAllBack':
          return detached.forEach((pane) => closePane(pane));
        case 'window.reset':
          return resetWindows();
        case 'window.focus':
          return setFocusMode((current) => !current);
        case 'window.preferences':
          return setPreferencesOpen(true);

        case 'help.guide':
          return openGuide(
            guideFor({
              format: project.file?.project.format ?? null,
              view,
              research: researchOpen,
              sculptor: sculptorOpen,
              outliner: outlinerOpen,
              layout: layoutOpen,
              readBack: readBackOpen,
              focus: focusMode,
            }),
          );
        case 'help.guides':
          return openGuide(null);
        case 'help.credits':
          return openCredits();
        case 'help.updates':
          return updates.openDialog();
        case 'help.feedback':
          return setFeedbackOpen(true);
        case 'help.spec':
        case 'help.about':
          return setPreferencesOpen(true);
      }
    },
    [project, print, exportPdf, exportDocx, saveSomewhere, selectedBeat, detached, view, openPane, closePane, resetWindows, researchOpen, sculptorOpen, outlinerOpen, layoutOpen, readBackOpen, focusMode],
  );

  /** The items with a tick beside them right now. */
  const checkedCommands = useMemo(() => {
    const on = new Set<CommandId>();
    for (const pane of detached) {
      if (pane.startsWith('beat:')) continue;
      on.add(`window.${pane}` as CommandId);
    }
    if (focusMode) on.add('window.focus');
    if (episodeRailOpen) on.add('window.episodes');
    return on;
  }, [detached, focusMode, episodeRailOpen]);

  /**
   * The menus for what is open: a series has New episode, nothing else does.
   * One list, used by the bar in the window and by the native menu, so the
   * two can never say different things.
   */
  /**
   * Updates (addendum 48): a look shortly after start, and the Help item,
   * which names the update once one is downloaded, as Composer's does.
   */
  useUpdater({
    signedIn: () => account.signedIn,
    signedInNow: account.signedIn,
    saved: () => project.saveState !== 'dirty' && project.saveState !== 'saving',
    saveNow: () => project.saveNow(),
    signIn: () => setView('account'),
  });
  const update = useUpdates();
  /** The words follow the language chosen in Preferences, at once (addendum 49). */
  const language = useLanguage();
  // The menus follow the language chosen; the spell checker follows the
  // language the open project is **written** in (addendum 49 §9), which is
  // the chosen one until a project says otherwise.
  const writtenIn = file ? writingLanguageOf(file) : writingDefault(language);
  useEffect(() => {
    document.documentElement.lang = localeTag(language);
  }, [language]);
  useEffect(() => {
    setSpellingLanguage(writtenIn);
    void window.vcwriter?.spelling?.setLanguage?.(localeTag(writtenIn));
  }, [writtenIn]);
  const updateLabel =
    update.phase === 'ready' && update.version ? t('Install Update {version}…', { version: update.version }) : t('Check for Updates…');
  const menus = useMemo(
    () =>
      menusFor(file?.project.format ?? null).map((menu) =>
        menu.id !== 'help'
          ? menu
          : { ...menu, items: menu.items.map((item) => (item?.command === 'help.updates' ? { ...item, label: updateLabel } : item)) },
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [file?.project.format, updateLabel, language],
  );

  /**
   * The native menu, rebuilt whenever a tick changes. On a Mac this is the
   * menu; everywhere else it is absent and the bar in the window is.
   */
  useEffect(() => {
    const menu = window.vcwriter?.menu;
    if (!menu?.native()) return;
    void menu.install({
      menus,
      checked: [...checkedCommands],
      // The Mac's own items in the writer's language too (addendum 49).
      labels: {
        edit: t('Edit'),
        undo: t('Undo'),
        redo: t('Redo'),
        cut: t('Cut'),
        copy: t('Copy'),
        paste: t('Paste'),
        pasteAndMatchStyle: t('Paste and Match Style'),
        delete: t('Delete'),
        selectAll: t('Select All'),
        about: t('About VC Writer'),
        preferences: t('Preferences…'),
        services: t('Services'),
        hide: t('Hide VC Writer'),
        hideOthers: t('Hide Others'),
        unhide: t('Show All'),
        quit: t('Quit VC Writer'),
        help: t('Help'),
      },
    });
  }, [checkedCommands, menus]);

  useEffect(() => {
    const menu = window.vcwriter?.menu;
    if (!menu) return;
    return menu.onCommand((command) => runCommand(command as CommandId));
  }, [runCommand]);

  /**
   * A bridge that already knows which project this is opens it (addendum 07
   * §5). In a Writers Room the answer was settled before the page loaded, so
   * the Welcome screen would be asking a question nobody has.
   */
  const opening = useRef(false);
  useEffect(() => {
    if (file || opening.current || !window.vcwriter?.autoOpen?.()) return;
    opening.current = true;
    void project.openProject();
  }, [file, project]);

  /**
   * **Every project opens on the writing** (addendum 35 §3, from Ken: *when
   * you open the novel writing, it starts in the outliner. I'd like it to
   * start on the main page so it's not confusing*).
   *
   * This **reverses addendum 19 §5's default at his ask**, and the argument it
   * reverses is still a good one — a textbook is planned before it is written,
   * and the plan is the numbering, the contents and the shape of the whole
   * thing. What that argument is about is **where the work starts**, and this
   * is about **where the program opens**, which are not the same question: a
   * writer who comes back to a book they have been writing for a fortnight is
   * put on a planning screen they were not asking for, and the Outline page is
   * one press away on the bar either way.
   *
   * The page is still **the writer's the moment they press one** — this is
   * keyed on the project rather than the file, so only opening another project
   * decides again.
   */
  const openedId = file?.project.id ?? null;
  useEffect(() => {
    if (openedId) setView('write');
  }, [openedId]);

  /**
   * A Document project is a word processor however it arrived (addendum 42
   * §16): one made on the phone or brought down from the cloud has no
   * document yet, and is given its empty page here rather than opening on the
   * story workspace and its tracks.
   */
  const missingDocument = file !== null && isWordProcessor(file.project.format) && file.documents.length === 0;
  useEffect(() => {
    if (missingDocument && access.writable && !project.elsewhere) project.update(withMainDocument);
  }, [missingDocument, access.writable, project.elsewhere, project.update]);

  const activation = (
    <ActivationDialog
      open={activationOpen}
      account={account}
      onSignedIn={setAccount}
      onClose={() => setActivationOpen(false)}
    />
  );

  if (!file || startingNew) {
    return (
      <>
        {activation}
        <UpdateDialog />
        {sampleDialogFor()}
        <FeedbackDialog
          open={feedbackOpen}
          onClose={() => setFeedbackOpen(false)}
          screen={view}
          format={file?.project.format ?? null}
          signedIn={account.signedIn}
          accountEmail={account.email}
        />
        <UpdateNotice />
        {/* Said here too (addendum 32 §8). Somebody who starts a project on a
            read-only copy and finds they cannot type a word has been trapped
            by a screen that knew and did not say. */}
        <WritingNotice access={access} onActivate={() => setActivationOpen(true)} />
        <StaleBuildNotice movedOn={buildMovedOn} />
        <Welcome
          onCreate={(input) => {
            setStartingNew(false);
            void project.createProject(input);
          }}
          onOpen={() => {
            setStartingNew(false);
            void project.openProject();
          }}
          onImport={() => setChooserOpen(true)}
          onProjects={() => setProjectsOpen(true)}
          onSample={(sample) => {
            setStartingNew(false);
            void loadSample(sample)
              .then((made) => project.createFrom(made))
              .catch((cause: unknown) => void tell(cause instanceof Error ? cause.message : t('That sample could not be opened.')));
          }}
          projectsChanged={projectsChanged}
          onOpenPath={(path) => {
            setStartingNew(false);
            void project.openProjectAtPath(path);
          }}
          // Only when there is something to go back to.
          {...(file ? { onCancel: () => setStartingNew(false), openTitle: file.project.title } : {})}
          error={project.error}
        />
        {/* Importing is most useful from here: it is how a manuscript
            arrives. With nothing open the chooser offers the five kinds that
            make a project and says why the other four are not there. */}
        <ImportChooser open={chooserOpen} file={null} onClose={() => setChooserOpen(false)} onChoose={chooseImport} />
        {importKind ? (
          <ImportDialog
            open
            kind={importKind}
            file={null}
            landed={imported}
            onClose={closeImport}
            onImported={landImport}
            onAdded={addToImport}
          />
        ) : null}

        <ProjectsDialog
          open={projectsOpen}
          onClose={() => setProjectsOpen(false)}
          onChanged={() => setProjectsChanged((count) => count + 1)}
          openPath={project.path}
          bin={binFor(platform)}
        />
      </>
    );
  }

  const writing = view === 'write';
  // A Document project is one document in a word processor (addendum 42),
  // shown in place of the story workspace.
  const wordProcessor = isWordProcessor(file.project.format);
  const wpDocument = wordProcessor ? mainDocument(file) : null;
  /** On a book the Outliner is a page, elsewhere a room (addendum 19 §5). */
  const isBook = isInstructional(file.project.format);
  /**
   * **Go** between the Outliner and the writing screen (from Ken, 13
   * November: *it'll take you to the outliner or the writing screen at that
   * same point*). Each closes the one it leaves.
   */
  const goToWriting = (beatId: string) => {
    // A beat already out in a window of its own is that window, brought forward.
    if (away.has(`beat:${beatId}`)) {
      openPane(`beat:${beatId}`);
      return;
    }
    void window.vcwriter?.panes?.focusWorkspace?.();
    setOutlinerOpen(false);
    setSculptorOpen(false);
    if (view === 'outline') setView('write');
    setSelectedBeatId(beatId as BeatId);
    setOpenBeatId(beatId as BeatId);
  };
  const goToOutline = (beatId: BeatId) => {
    const row = outlineRowForBeat(file, beatId);
    if (!row) return;
    setOpenBeatId(null);
    const token = Date.now();
    setOutlineFocus({ ...row, token });
    if (away.has('outliner')) {
      // The Outliner is out on its own: it is told over the link where to look.
      openPane('outliner');
      hub.current?.show({ kind: 'show', pane: 'outliner', outlineId: row.outlineId, itemId: row.itemId, token });
      return;
    }
    void window.vcwriter?.panes?.focusWorkspace?.();
    if (isBook) setView('outline');
    else {
      setSculptorOpen(false);
      setOutlinerOpen(true);
    }
  };
  const goToSculptor = (beatId: BeatId) => {
    const card = sculptorNodeForBeat(file, beatId);
    if (!card) return;
    setOpenBeatId(null);
    const token = Date.now();
    setSculptorFocus({ ...card, token });
    if (away.has('sculptor')) {
      openPane('sculptor');
      hub.current?.show({ kind: 'show', pane: 'sculptor', boardId: card.boardId, nodeId: card.nodeId, token });
    } else {
      void window.vcwriter?.panes?.focusWorkspace?.();
      setOutlinerOpen(false);
      setSculptorOpen(true);
    }
  };
  goFromRoom.current = (to, beatId) => {
    if (to === 'writing') goToWriting(beatId);
    else if (to === 'outline') goToOutline(beatId as BeatId);
    else goToSculptor(beatId as BeatId);
  };


  const focused = focusMode && writing;
  const showBottom = writing && timelineOpen && !focused;
  const showRight = writing && inspectorOpen && !focused;
  const away = new Set(detached);
  /**
   * A rail down the right: a series' episodes, a collection's stories
   * (addendum 22 §3). Not while a room stands over the page — a room is the
   * whole window, and the rail drawn over its inspector was hiding it.
   */
  const roomOpen =
    (researchOpen && !away.has('research')) ||
    (sculptorOpen && !away.has('sculptor')) ||
    (outlinerOpen && !away.has('outliner')) ||
    (layoutOpen && !away.has('layout')) ||
    adaptOpen ||
    (sorterOpen && !away.has('sorter')) ||
    (narrativeOpen && !away.has('narrative'));
  const withRail = (file.project.format === 'series' || isCollection(file.project.format)) && !roomOpen;
  // A section in a window of its own leaves no gap here: its place is not
  // drawn and the rest of the workspace takes the room (§8).
  /**
   * **A book has no timeline viewer** (addendum 02 §4e, from Ken: *in the main
   * timeline view, under the novels, you don't need the timeline in viewer…
   * since we won't have the timeline in viewer, we'll have the room*).
   *
   * The viewer is the overview of a *script* — where a scene is a page or two
   * and forty of them are a shape worth standing back from. A novel's spans
   * are chapters, and the plot tracks already draw the book in order, so it was
   * a second drawing of the same axis taking **295 pixels of an 824-pixel
   * stage** — over a third of the room, measured.
   *
   * **It is read off the format rather than stored**, which is what makes it
   * reach everybody: the arrangement is per machine (`panes2`), so changing a
   * default would have reached nobody who had already opened the program —
   * §8a's own fault, which that section had to mint a new key to escape. And
   * it names the **pane** rather than a slot, so a writer who has swapped the
   * sections still loses the viewer and keeps their tracks.
   */
  const noViewer = isProseFormat(file.project.format);
  const here = (slot: SlotId) =>
    // Short form has two sections, not four: the sheet, full size, and the
    // timeline docked under it (addendum 05 §3e). There is no side column and
    // nothing above the sheet — a commercial has no viewer to look at.
    shortForm && slot === 'left'
      ? false
      : noViewer && arrangement[slot] === 'viewer'
        ? false
        : !away.has(arrangement[slot]);
  const display = { ...DEFAULT_SCRIPT_DISPLAY, ...scriptDisplay };
  // A novel's finished pages are its manuscript, not its script (§6.4).
  const paneNames = paneNamesFor(file.project.format);

  /** Each section, drawn once, ready to be placed wherever it has been put. */
  const sections: Record<PaneId, React.ReactNode> = {
    script: (
      <MasterPanel
        file={file}
        layout={layout ?? undefined}
        readAloudAsk={readAloudAsk}
        selectedBeatId={selectedBeat?.id ?? null}
        // Chosen in the script: the track follows the beat, not a block chosen there before.
        onSelectBeat={(beatId) => {
          setSelectedBeatId(beatId);
          setSelectedUnitId(null);
        }}
        onUpdate={project.update}
        focusMode={false}
        focusTitleBeatId={focusTitleBeatId}
        onTitleFocused={clearTitleFocus}
        dictationShortcut={dictationShortcut}
        display={display}
        onDisplay={setScriptDisplay}
        scriptLayout={scriptLayout}
        onScriptLayout={setScriptLayout}
        pageZoom={scriptZoom}
        onPageZoom={setScriptZoom}
        pageStyle={{ ...DEFAULT_PAGE_STYLE, ...pageStyle }}
        onPageStyle={setPageStyle}
        onOpenUnit={setOpenUnitId}
        onOpenBeat={setOpenBeatId}
        onPlayhead={setBoardSeconds}
      />
    ),
    viewer: (
      <TimelineViewer
        file={file}
        threads={threads ?? undefined}
        selectedBeatId={selectedBeat?.id ?? null}
        onSelectBeat={setSelectedBeatId}
        onUpdate={project.update}
        zoom={viewerZoom}
        onZoom={setViewerZoom}
        isolated={isolatedCharacter}
        onIsolate={setIsolatedCharacter}
        onOpenMarker={setOpenMarkerId}
        onOpenLink={openStoryLink}
      />
    ),
    tracks: (
      <MasterTimeline
        file={file}
        layout={layout ?? undefined}
        arcs={arcs ?? undefined}
        threads={threads ?? undefined}
        selectedBeatId={selectedBeat?.id ?? null}
        onSelectBeat={setSelectedBeatId}
        onGoToOutline={goToOutline}
        onGoToSculptor={goToSculptor}
        onOpenLink={openStoryLink}
        onOpenArc={(kind) => {
          setResearchAt(kind === 'link' ? 'wiring-links' : kind === 'theme' ? 'wiring-themes' : 'wiring-setups');
          if (detached.includes('research')) openPane('research');
          else setResearchOpen(true);
        }}
        selectedUnitId={selectedUnitId}
        onSelectUnit={(unitId, trackId) => {
          setSelectedUnitId(unitId);
          setSelectedTrackId(trackId);
        }}
        onSelectTrack={setSelectedTrackId}
        laneHeight={laneHeight}
        onLane={setLaneHeight}
        beatWidth={beatWidth}
        onBeatWidth={setBeatWidth}
        onUpdate={project.update}
        pixelsPerPage={pixelsPerPage}
        onZoom={setPixelsPerPage}
        playheadSeconds={boardSeconds}
        inspectorOpen={inspectorOpen}
        onToggleInspector={() => setInspectorOpen(!inspectorOpen)}
        onAddScene={addSceneAfterSelection}
        onAddBeat={addBeatAfterSelection}
        onAddTrack={addTrackToProject}
        onAddAct={addActAtSelection}
        onAddStory={addStoryAtEnd}
        onOpenTrack={setOpenTrackId}
        onOpenUnit={setOpenUnitId}
        onOpenBeat={setOpenBeatId}
      />
    ),
    inspector: <Inspector file={file} selectedBeatId={selectedBeat?.id ?? null} onUpdate={project.update} />,
  };

  /**
   * A section in its place, with the strip that lets it be moved out of it.
   * Dropping one section on another swaps the two, which is the only move
   * there is: four sections, four places.
   */
  const inSlot = (slot: SlotId) => {
    const pane = arrangement[slot];
    return (
      <PaneFrame
        pane={pane}
        arrangement={arrangement}
        onMove={(moved, to) => setArrangement(movePane(arrangement, moved, to))}
        onDetach={() => openPane(pane)}
        dragging={dragging}
        onDragStart={setDragging}
        onDragEnd={() => setDragging(null)}
        onDrop={(onto) => {
          if (dragging) setArrangement(movePane(arrangement, dragging, slotOf(arrangement, onto)));
          setDragging(null);
        }}
        names={paneNames}
        // Short form has two places, not four: the stage and the strip under
        // it. Offering a side column that is not drawn would offer a way to
        // lose the sheet (addendum 05 §3e).
        {...(shortForm ? { slots: ['top', 'bottom'] as SlotId[] } : {})}
      >
        {sections[pane]}
      </PaneFrame>
    );
  };

  /** Research, over the story workspace or the word processor alike. */
  const researchWindow = (
    <ResearchWindow
      file={file}
      open={researchOpen && !away.has('research')}
      // The Note Sorter is reached from Research now (from Ken).
      onOpenSorter={() => {
        setResearchOpen(false);
        if (away.has('sorter')) openPane('sorter');
        else {
          setSorterFromResearch(true);
          setSorterOpen(true);
        }
      }}
      currentBeatId={selectedBeat?.id ?? null}
      {...(researchView ? { openOn: researchView } : {})}
      {...(researchAt ? { openAt: researchAt } : {})}
      focusLink={focusLink}
      onGoToBeat={(beatId) => {
        setSelectedBeatId(beatId);
        setResearchOpen(false);
      }}
      onClose={() => {
        setResearchOpen(false);
        setResearchView(undefined);
        setResearchAt(undefined);
      }}
      onUpdate={project.update}
      onSaveAs={saveSomewhere}
      onPopOut={() => {
        setResearchOpen(false);
        openPane('research');
      }}
    />
  );

  /**
   * **The rooms, on the bottom bar in every view** (from Ken: *the only way to
   * get to research is to go into the writing section… Research, Notes,
   * Sculptor, Outliner and Focus… all buttons across the bottom*). A book adds
   * Layout and a game its narrative map; Focus takes the writer to the page.
   * The Note Sorter is not a room of its own any more but a screen of
   * Research's (from Ken: *the note sorter is redundant… incorporate it into
   * the research section*).
   */
  const story = !isWordProcessor(file.project.format);
  /**
   * **A room opens over the Write page, from any page** (from Ken: *when you
   * go into Editors and try to switch to Research or Sculptor, it just
   * doesn't do anything*). The rooms are drawn in the Write page, so pressed
   * from Editors, Preview or Home they opened unseen and piled up until the
   * writer went back; now the press goes to the Write page first.
   */
  /**
   * The rooms, drawn over whichever page is showing (from Ken: *when I'm in
   * the outliner screen none of the bottom buttons works*). They used to be
   * drawn only inside the Write page, so on a book's Outline page a room
   * button set its room open and nothing showed it.
   */
  const roomLayer = (
    <>
    {researchWindow}
    {/* The canvas over the workspace: a board is worked on whole, not
        in a corner of the stage (addendum 03 §2). */}
    <SculptorWindow
      file={file}
      open={sculptorOpen && !away.has('sculptor')}
      onClose={() => setSculptorOpen(false)}
      onUpdate={project.update}
      onSaveAs={saveSomewhere}
      onUndo={project.undo}
      onRedo={project.redo}
      canUndo={project.canUndo}
      canRedo={project.canRedo}
      onGoToBeat={goToWriting}
      focusNode={sculptorFocus}
      onOpenResearch={() => {
        setSculptorOpen(false);
        setResearchOpen(true);
      }}
      onPopOut={() => {
        setSculptorOpen(false);
        openPane('sculptor');
      }}
    />
    {/* The branching graph, over the workspace for the board's reason
        (addendum 18 §1): a game is read across its whole width. */}
    <NarrativeMapWindow
      file={file}
      open={narrativeOpen && !away.has('narrative')}
      onClose={() => setNarrativeOpen(false)}
      onUpdate={project.update}
      onPopOut={() => {
        setNarrativeOpen(false);
        openPane('narrative');
      }}
    />
    {/* The book, set (addendum 20): the trim, the type, and the pages in
        front of the story and behind it, over the workspace like the
        other rooms. */}
    {file.project.format === 'novel' ? (
      <AdaptationWindow
        file={file}
        open={adaptOpen}
        projectPath={project.path}
        onUpdate={project.update}
        onClose={() => setAdaptOpen(false)}
        onOpenScreenplay={(target) => {
          setAdaptOpen(false);
          void project.openProjectAtPath(target);
        }}
      />
    ) : null}
    {isProseFormat(file.project.format) ? (
      <LayoutWindow
        file={file}
        open={layoutOpen && !away.has('layout')}
        openOnKind={layoutOpenOn}
        onClose={() => {
          setLayoutOpen(false);
          setLayoutOpenOn(null);
        }}
        onUpdate={project.update}
        onSaveAs={saveSomewhere}
        onOpenChapterPage={openChapterPage}
        onPopOut={() => {
          setLayoutOpen(false);
          openPane('layout');
        }}
      />
    ) : null}
    {/* The notes, sorted (addendum 26): every format's, because a page of
        notes wants sorting whatever is being written from it. */}
    <NoteSorterWindow
      file={file}
      open={sorterOpen && !away.has('sorter')}
      onClose={() => {
        setSorterOpen(false);
        // Opened from Research: back to Research, where the writer was.
        if (sorterFromResearch) setResearchOpen(true);
        setSorterFromResearch(false);
      }}
      onUpdate={project.update}
      onSaveAs={saveSomewhere}
      onUndo={project.undo}
      canUndo={project.canUndo}
      onPopOut={() => {
        setSorterOpen(false);
        openPane('sorter');
      }}
    />
    {/* The outline over the workspace too: the rigid sibling of the
        board, and worked on whole for the same reason (addendum 06). */}
    <OutlinerWindow
      onOpenSculptor={() => toWrite(() => (away.has('sculptor') ? openPane('sculptor') : setSculptorOpen(true)))()}
      file={file}
      open={outlinerOpen && !away.has('outliner')}
      onClose={() => setOutlinerOpen(false)}
      onUpdate={project.update}
      onSaveAs={saveSomewhere}
      onGoToWriting={goToWriting}
      focusRow={outlineFocus}
      onPrint={(outlineId) => void print('outline', outlineId)}
      onExport={(outlineId) => void exportPdf('outline', outlineId)}
      onPopOut={() => {
        setOutlinerOpen(false);
        openPane('outliner');
      }}
    />
    </>
  );

  /** Every room shut, so the next one opens alone. */
  const closeRooms = () => {
    setAdaptOpen(false);
    setResearchOpen(false);
    setSculptorOpen(false);
    setOutlinerOpen(false);
    setLayoutOpen(false);
    setNarrativeOpen(false);
    setSorterOpen(false);
  };
  /** A room from the bar: the one open goes, and this one opens over the page that is showing. */
  const toWrite = (open: () => void) => () => {
    closeRooms();
    open();
  };
  const barRooms: BarRoom[] = story
    ? [
        { id: 'research', label: t('Research'), title: t('Research: everything the work is made from, and its Links & threads'), active: researchOpen, onOpen: toWrite(() => (away.has('research') ? openPane('research') : setResearchOpen(true))) },
        { id: 'sculptor', label: t('Sculptor'), title: t('Story Sculptor: log the major ideas, and keep refining them'), active: sculptorOpen, onOpen: toWrite(() => (away.has('sculptor') ? openPane('sculptor') : setSculptorOpen(true))) },
        // A book's Outliner is its Outline page, already on the bar; a second
        // button for the same place was one of the duplicates Ken found.
        ...(isBook
          ? []
          : [{ id: 'outliner', label: t('Outliner'), title: t('Outliner: arrange what you have, and send it to the track'), active: outlinerOpen, onOpen: toWrite(() => (away.has('outliner') ? openPane('outliner') : setOutlinerOpen(true))) }]),
        ...(isProseFormat(file.project.format)
          ? [{ id: 'layout', label: t('Layout'), title: t('Layout: set the manuscript as a book'), active: layoutOpen, onOpen: toWrite(() => (away.has('layout') ? openPane('layout') : setLayoutOpen(true))) }]
          : []),
        // A screenplay's inner-life notes and Must show list (the adaptation spec, Phase 2).
        ...(file.project.format === 'screenplay' && usesInnerLife(file)
          ? [{ id: 'innerlife', label: innerLifeCount(file) > 0 ? `${t('Inner life')} (${innerLifeCount(file)})` : t('Inner life'), title: t('Inner life: the notes to show on screen, and each character’s Must show list'), active: innerLifeOpen, onOpen: () => setInnerLifeOpen((was) => !was) }]
          : []),
        // Novel to screenplay: the Adaptation page (the adaptation spec, Phase 1).
        ...(file.project.format === 'novel'
          ? [{ id: 'adapt', label: t('Adapt'), title: t('Adaptation: build a screenplay from the novel, side by side'), active: adaptOpen, onOpen: toWrite(() => setAdaptOpen(true)) }]
          : []),
        ...(isInteractive(file.project.format)
          ? [{ id: 'narrative', label: t('Narrative'), title: t('Narrative map: the branching graph'), active: narrativeOpen, onOpen: toWrite(() => (away.has('narrative') ? openPane('narrative') : setNarrativeOpen(true))) }]
          : []),
        {
          id: 'focus',
          label: t('Focus'),
          title: t('Focus mode (Ctrl/Cmd+Shift+F)'),
          active: focusMode,
          onOpen: () => {
            closeRooms();
            if (view !== 'write') setView('write');
            setFocusMode(!focusMode);
          },
        },
      ]
    : [];

  const workspaceView = (
    <div
      className={[
        'workspace',
        // A Document project looks like a word processor, not a module (addendum 42 §16).
        wordProcessor ? 'wp-mode' : '',
        focused ? 'focus-mode' : '',
        paper ? 'script-paper' : '',
        showBottom && here('bottom') ? 'with-timeline' : '',
        showRight && here('right') ? 'with-inspector' : '',
        here('left') ? '' : 'without-left',
        here('top') ? '' : 'without-top',
        here('bottom') ? '' : 'without-bottom',
        withRail && !focused ? 'with-episode-tab' : '',
        episodeRailOpen && withRail && !focused ? 'with-episodes' : '',
        // The bottom bar is on screen: rooms stop above it, so it can always be reached.
        focused ? '' : 'with-page-bar',
      ]
        .filter(Boolean)
        .join(' ')}
      style={{ '--left-width': `${columns.size}px`, '--viewport-height': `${rows.size}px` } as React.CSSProperties}
    >
      {/* The beat under the pointer, read without opening it (§4c). One
          listener over the window, so every surface that carries a beat's id
          gets the same card. */}
      <BeatPeekLayer file={file} />
      {/* Spelling, synonyms and editing on a right-click over any text (from Ken). */}
      <TextMenu words={[...file.characters.map((one) => one.name), ...(file.locations ?? []).map((one) => one.name)]} />
      <VerbDictionary />
      <TitleBar
        menu={
          <MenuBar
            menus={menus}
            onCommand={runCommand}
            checked={checkedCommands}
            mac={platform === 'darwin'}
            native={window.vcwriter?.menu?.native() ?? false}
          />
        }
        file={file}
        pages={pages}
        beatCount={stats?.beatCount ?? 0}
        wordCount={stats?.wordCount ?? 0}
        writing={writing}
        focusMode={focusMode}
        roomsBelow={barRooms.length > 0}
        onFocus={() => setFocusMode(!focusMode)}
        onOpenResearch={() => (away.has('research') ? openPane('research') : setResearchOpen(true))}
        onOpenSculptor={() => (away.has('sculptor') ? openPane('sculptor') : setSculptorOpen(true))}
        onOpenNarrative={
          // Absent on every format but a game, rather than greyed: a
          // screenplay has no graph and never will (addendum 18 §10).
          isInteractive(file.project.format)
            ? () => (away.has('narrative') ? openPane('narrative') : setNarrativeOpen(true))
            : undefined
        }
        onOpenOutliner={() =>
          away.has('outliner') ? openPane('outliner') : isBook ? setView('outline') : setOutlinerOpen(true)
        }
        onOpenLayout={
          // A book's alone, absent rather than greyed elsewhere (addendum 20 §9).
          isProseFormat(file.project.format)
            ? () => (away.has('layout') ? openPane('layout') : setLayoutOpen(true))
            : undefined
        }
        onOpenSorter={() => {
          setSorterFromResearch(false);
          if (away.has('sorter')) openPane('sorter');
          else setSorterOpen(true);
        }}
        away={detached}
        onBringBack={closePane}
        account={account}
        syncing={syncing}
        onSync={() => (account.signedIn ? void sync() : setView('account'))}
        saveState={project.saveState}
        onPreferences={() => setPreferencesOpen(true)}
      />

      {/* Whose draft this is, in a Writers Room; nothing at all outside one.
          What is open decides where a submission goes (addendum 07 §10): the
          Script is a pass on the script, and Research, the Sculptor and the
          Outliner are ideas. */}
      <RoomBar
        file={file}
        looking={
          researchOpen || sculptorOpen || outlinerOpen || narrativeOpen || sorterOpen || view === 'outline'
            ? 'research'
            : 'script'
        }
      />

      <Preferences
        open={preferencesOpen}
        onClose={() => setPreferencesOpen(false)}
        scheme={scheme}
        onScheme={setScheme}
        paper={paper}
        onPaper={setPaper}
        format={file?.project.format ?? null}
      />

      {/* A lapsed subscription (addendum 32 §8). Above the project's own
          errors, because it explains every one of them that follows. */}
      {activation}
      <UpdateDialog />
      {sampleDialogFor()}
      <FeedbackDialog
        open={feedbackOpen}
        onClose={() => setFeedbackOpen(false)}
        screen={view}
        format={file?.project.format ?? null}
        signedIn={account.signedIn}
        accountEmail={account.email}
      />
      {/* An update downloading, waiting, or just installed (addendum 48). */}
      <UpdateNotice />
      <WritingNotice access={access} onActivate={() => setActivationOpen(true)} />
      {/* A screenplay adapted from a novel: a small mark beside each line that came
          from it (the adaptation spec), never printed. */}
      {file.adaptedFrom && file.adaptedFrom.linkedElementIds.length > 0 ? (
        <style>
          {file.adaptedFrom.linkedElementIds
            .filter((one) => /^[\w-]+$/.test(one))
            .map((one) => `.script-view [data-element-id="${one}"]`)
            .join(',')}
          {'{box-shadow:inset 3px 0 0 color-mix(in srgb, var(--gold) 70%, transparent);}'}
        </style>
      ) : null}
      {/* Open on another computer, or saved there since (addendum 29 §12). */}
      <ElsewhereNotice
        elsewhere={project.elsewhere}
        unsaved={project.unsaved}
        refused={project.refused}
        path={project.path}
        onClaim={(force) => void project.claim(force)}
        onSaveCopy={() => void saveSomewhere('copy')}
      />
      {/* And a page older than the deployment it is talking to (§9a). */}
      <StaleBuildNotice movedOn={buildMovedOn} />

      {project.error ? (
        <p className="error banner" role="alert">
          {project.error}
        </p>
      ) : null}

      {syncMessage ? (
        <p className="notice banner" role="status">
          {syncMessage}
          <button type="button" className="ghost" onClick={() => setSyncMessage(null)}>
            {t('Dismiss')}
          </button>
        </p>
      ) : null}

      {/* Where the last save-as or copy landed (addendum 29 §1). It carries the
          path as the host gave it — a shortened one is a path you cannot search
          your own disk for — and is dismissed rather than timed out, since it
          is the only place the location is said. */}
      {/* **Resume review** (editor spec §6.3): the last Edit Check's open items,
          offered when a project opens — never in the way of writing, and gone
          with one click for the rest of the visit. */}
      {resumeReview > 0 && !resumeDismissed && view !== 'editor' ? (
        <p className="notice banner resume-review" role="status">
          {resumeReview === 1
            ? t('Resume review: 1 unresolved item from the last Edit Check.')
            : t('Resume review: {count} unresolved items from the last Edit Check.', { count: resumeReview })}
          <button
            type="button"
            className="primary small"
            onClick={() => {
              setResumeDismissed(true);
              setEditorTab('daily');
              closeRooms();
              setView('editor');
            }}
          >
            {t('Continue review')}
          </button>
          <button type="button" className="ghost small" onClick={() => setResumeDismissed(true)}>
            {t('Start writing')}
          </button>
        </p>
      ) : null}
      {savedWhere ? (
        <p className="notice banner" role="status">
          {savedWhere}
          <button type="button" className="ghost" onClick={() => setSavedWhere(null)}>
            {t('Dismiss')}
          </button>
        </p>
      ) : null}

      {writing && wordProcessor && researchOpen ? researchWindow : null}
      {writing && wordProcessor && wpDocument ? (
        <DocumentWorkspace
          key={wpDocument.id}
          file={file}
          document={wpDocument}
          onUpdate={project.update}
          saveState={project.saveState}
          onSave={() => void project.saveNow()}
          onSaveAs={() => void saveSomewhere('as')}
          readOnly={!access.writable || project.elsewhere !== null}
          projectPath={project.path}
          onOpenResearch={() => (away.has('research') ? openPane('research') : setResearchOpen(true))}
        />
      ) : writing && wordProcessor ? (
        // Its page is being made (above); never the story workspace meanwhile.
        <div className="workspace-body" />
      ) : writing ? (
        <div className="workspace-body">
          {focused ? (
            // Focus mode is the page and nothing else: no places, no strips —
            // and one way out in plain sight, because the title bar is dimmed
            // and Escape is a thing a writer has to know.
            <>
              <button type="button" className="focus-leave" title={t('Leave focus mode (Esc)')} onClick={() => setFocusMode(false)}>
                {t('Leave focus · Esc')}
              </button>
              <MasterPanel
              file={file}
              layout={layout ?? undefined}
              readAloudAsk={readAloudAsk}
              selectedBeatId={selectedBeat?.id ?? null}
              onSelectBeat={setSelectedBeatId}
              onUpdate={project.update}
              focusMode
              focusTitleBeatId={focusTitleBeatId}
              onTitleFocused={clearTitleFocus}
              dictationShortcut={dictationShortcut}
              display={display}
              onDisplay={setScriptDisplay}
            />
            </>
          ) : (
            <>
              {/* The tall column down the side. Which section is in it is the
                  writer's arrangement, not ours (addendum 02 §8). */}
              {here('left') ? (
                <>
                  <div className="place place-left">{inSlot('left')}</div>
                  <div
                    className="divider vertical"
                    role="separator"
                    aria-orientation="vertical"
                    aria-label={t('Resize the {manuscript} column', { manuscript: nounsFor(file.project.format).manuscript.toLowerCase() })}
                    {...columns.dividerProps}
                  />
                </>
              ) : null}
              <div className="stage">
                {here('top') ? (
                  <div className="stage-top">
                    <div className="place place-top">{inSlot('top')}</div>
                    {showRight && here('right') ? <div className="place place-right">{inSlot('right')}</div> : null}
                  </div>
                ) : null}
                {showBottom && here('bottom') ? (
                  <>
                    {here('top') ? (
                      <div
                        className="divider"
                        role="separator"
                        aria-orientation="horizontal"
                        /* **Named for what it sizes**, which is whatever is in
                           the top slot — the plot tracks by default since §8a,
                           and anything at all once the sections have been
                           swapped. It said *Resize the viewport*, which was
                           true of one arrangement out of twenty-four. */
                        aria-label={t('Resize the {top}', { top: paneNames[arrangement.top].toLowerCase() })}
                        {...rows.dividerProps}
                      />
                    ) : null}
                    <div className="place place-bottom">{inSlot('bottom')}</div>
                  </>
                ) : null}
              </div>
            </>
          )}
          <TrackDialog file={file} trackId={openTrackId} onClose={() => setOpenTrackId(null)} onUpdate={project.update} />
          {/* Short form's segments and shots are not scenes and beats: no
              slugline, no track, no setups and payoffs (addendum 05). */}
          {file.project.format === 'short_form' ? (
            <>
              <SegmentDialog file={file} unitId={openUnitId} onClose={() => setOpenUnitId(null)} onUpdate={project.update} />
              <ShotDialog file={file} beatId={openBeatId} onClose={() => setOpenBeatId(null)} onUpdate={project.update} />
            </>
          ) : (
          <>
          <SceneDialog
            file={file}
            unitId={openUnitId}
            onClose={() => setOpenUnitId(null)}
            onUpdate={project.update}
            onOpenBeat={setOpenBeatId}
            onSelectBeat={setSelectedBeatId}
          />
          <BeatDialog
            file={file}
            beatId={openBeatId}
            onClose={() => setOpenBeatId(null)}
            onUpdate={project.update}
            onSelect={setSelectedBeatId}
            onOpenBeat={setOpenBeatId}
            onGoToOutline={goToOutline}
            onGoToSculptor={goToSculptor}
            onPopOut={(beatId) => {
              setOpenBeatId(null);
              openPane(`beat:${beatId}`);
            }}
          />
          </>
          )}
          <FindPanel
            file={file}
            open={finding !== 'off'}
            replacing={finding === 'replace'}
            onClose={() => setFinding('off')}
            onUpdate={project.update}
            onGoTo={setSelectedBeatId}
            step={findStep}
          />
          <MarkerDialog file={file} markerId={openMarkerId} onClose={() => setOpenMarkerId(null)} onUpdate={project.update} />
          {roomLayer}
        </div>
      ) : (
        <main className="full">
          {view === 'outline' && isBook ? (
            /* The Outliner as the page a book opens on (addendum 19 §5): the
               same component the rooms use, mounted here with the page bar
               under it, its × going to the Book. */
            <OutlinerWindow
      onOpenSculptor={() => toWrite(() => (away.has('sculptor') ? openPane('sculptor') : setSculptorOpen(true)))()}
              file={file}
              open
              page
              onClose={() => setView('write')}
              onUpdate={project.update}
              onSaveAs={saveSomewhere}
              onGoToWriting={goToWriting}
              focusRow={outlineFocus}
              onPrint={(outlineId) => void print('outline', outlineId)}
              onExport={(outlineId) => void exportPdf('outline', outlineId)}
              onPopOut={() => {
                // The page it was on has gone to the other screen, so this
                // window goes back to the writing rather than to a blank.
                setView('write');
                openPane('outliner');
              }}
            />
          ) : view === 'preview' && shortForm ? (
            /* A commercial's document is the sheet, and beside it a board
               (addendum 05 §8). There are no script pages to preview. */
            <SheetPreview
              file={file}
              onPageSetup={() => setPageSetupOpen(true)}
              onExportPdf={(kind) => void exportPdf(kind)}
              onPrint={(kind) => void print(kind)}
              busy={exporting}
              message={exportMessage}
            />
          ) : view === 'preview' ? (
            <PagePreview
              file={file}
              onWrite={() => setView('write')}
              unitId={selectedBeat?.unitId ?? null}
              includeBeatTitles={setup.includeBeatTitles}
              onToggleBeatTitles={(next) => setPrintSetup({ ...printSetup, includeBeatTitles: next })}
              includeChapterPages={printSetup.includeChapterPages}
              onToggleChapterPages={(next) => setPrintSetup({ ...printSetup, includeChapterPages: next })}
              includeBookIndex={setup.includeBookIndex}
              onToggleBookIndex={(next) => setPrintSetup({ ...printSetup, includeBookIndex: next })}
              includeTitlePage={setup.includeTitlePage}
              includeContentsPage={setup.includeContentsPage}
              onPageSetup={() => setPageSetupOpen(true)}
              onExportPdf={() => void exportPdf()}
              onPrint={() => void print()}
              busy={exporting}
              message={exportMessage}
            />
          ) : view === 'editor' ? (
            <EditorPanel
              file={file}
              currentUnitId={selectedBeat?.unitId ?? null}
              currentBeatId={selectedBeat?.id ?? null}
              onReturnToWriting={() => setView('write')}
              aiCheckAsked={aiCheckAsked}
              openOn={editorTab}
              onGoTo={(beatId) => {
                setSelectedBeatId(beatId);
                setView('write');
              }}
              // A scene named against a promise is a scene the writer wants to
              // look at: go to where it starts.
              onGoToUnit={(unitId) => {
                const first = beatsForUnit(file, unitId)[0];
                if (first) setSelectedBeatId(first.id);
                setView('write');
              }}
              onUpdate={project.update}
              onPrintGrid={() => void print('grid')}
              onExportGrid={() => void exportPdf('grid')}
              busy={exporting}
              exportMessage={exportMessage}
              onPopOut={() => {
                // The page it was on has gone to the other screen, so this
                // window goes back to the writing rather than to a blank.
                setView('write');
                openPane('editors');
              }}
            />
          ) : view === 'home' ? (
            /* The project itself: what the writer has said about it, and what
               the document says about itself (master spec §4). */
            <ProjectHomePanel
              file={file}
              onUpdate={project.update}
              onGoToBeat={(beatId) => {
                setSelectedBeatId(beatId);
                setView('write');
              }}
              onShowUnusedResearch={() => {
                setResearchView('unused');
                setResearchOpen(true);
              }}
              onShowSetups={() => {
                setResearchOpen(true);
              }}
              onPrintOneSheet={() => void print('one-sheet')}
              onExportOneSheet={() => void exportPdf('one-sheet')}
              busy={exporting}
              message={exportMessage}
            />
          ) : view === 'readback' ? (
            <ReadBackPanel file={file} currentUnitId={selectedBeat?.unitId ?? null} onUpdate={project.update} />
          ) : view === 'recovery' ? (
            project.path ? (
              <RecoveryPanel
                file={file}
                path={project.path}
                conflicts={conflicts}
                onRestoreVersion={(next: ProjectFile) => project.replace(next)}
                onRestoreSnapshot={project.adoptLoaded}
                onConflictResolved={(id: string) =>
                  setConflicts((current) => current.filter((conflict) => conflict.id !== id))
                }
              />
            ) : (
              <p className="muted empty-state">{t('Save the project to a file to keep recovery points.')}</p>
            )
          ) : (
            /* Notes from the phone used to be this page. They live in
               Research → Mobile App now, where a note can actually be dragged
               onto the folder or the person it belongs to (addendum 09 §9) —
               and a signed-in writer can reach their own account again, which
               the capture queue standing here used to prevent. */
            <AccountPanel
              status={account}
              onSignedIn={setAccount}
              onSignOut={() => {
                void window.vcwriter.signOut();
                setAccount({ ...account, signedIn: false, email: null });
              }}
            />
          )}
          {roomLayer}
        </main>
      )}

      {file.project.format === 'series' && withRail && !focused ? (
        <EpisodeRail
          file={file}
          open={episodeRailOpen}
          onOpen={setEpisodeRailOpen}
          currentUnitId={selectedBeat?.unitId ?? null}
          onGo={(episode) => {
            const first = episode.beats[0];
            if (first) setSelectedBeatId(first.id);
          }}
          onOpenTitlePage={(episode) => {
            setTitlePageEpisode(episode);
            setTitlePageOpen(true);
          }}
          onNew={() => setNewEpisodeOpen(true)}
          onRemove={(episode) => {
            const going = new Set(episode.units.map((unit) => unit.id as string));
            if (selectedBeat && going.has(selectedBeat.unitId as string)) setSelectedBeatId(null);
            project.update((current) => removeDivision(current, episode.marker.id));
          }}
        />
      ) : null}

      {isCollection(file.project.format) && withRail && !focused ? (
        <StoryRail
          file={file}
          open={episodeRailOpen}
          onOpen={setEpisodeRailOpen}
          currentUnitId={selectedBeat?.unitId ?? null}
          onGo={(story) => {
            const first = story.sections[0];
            const beat = first ? beats.find((one) => one.unitId === first.id) : undefined;
            if (beat) setSelectedBeatId(beat.id);
            else if (first) setSelectedUnitId(first.id);
          }}
          onOpenPage={(story) => openChapterPage(story.placed.marker.id as string)}
          onNew={() => {
            addStoryAtEnd();
            setEpisodeRailOpen(true);
          }}
          onRemove={(story) => {
            // The selection may be inside the story that is going, so it is
            // let go first: a beat that no longer exists leaves the workspace
            // pointing at nothing.
            const going = new Set(story.sections.map((unit) => unit.id as string));
            if (selectedBeat && going.has(selectedBeat.unitId as string)) setSelectedBeatId(null);
            project.update((current) => removeDivision(current, story.placed.marker.id));
          }}
          // The × above and this are inverses (§9ab): writing whose break has
          // gone is listed, and one press gives it back.
          onClaim={(unitId) => project.update((current) => startDivision(current, unitId as never))}
        />
      ) : null}

      <NewEpisodeDialog
        file={file}
        open={newEpisodeOpen}
        onClose={() => setNewEpisodeOpen(false)}
        onCreate={project.update}
        onGo={(episode) => {
          const first = episode.beats[0];
          if (first) setSelectedBeatId(first.id);
          setEpisodeRailOpen(true);
          // Straight on to its front page: an episode is a script that goes
          // out on its own, and naming it is part of starting it.
          setTitlePageEpisode(episode);
          setTitlePageOpen(true);
        }}
      />

      <ImportChooser
        open={chooserOpen}
        file={file ?? null}
        onClose={() => setChooserOpen(false)}
        onChoose={chooseImport}
      />
      {importKind ? (
        <ImportDialog
          open
          kind={importKind}
          file={file}
          landed={imported}
          onClose={closeImport}
          onImported={landImport}
          onAdded={addToImport}
        />
      ) : null}

      <ProjectsDialog
        open={projectsOpen}
        onClose={() => setProjectsOpen(false)}
        onChanged={() => setProjectsChanged((count) => count + 1)}
        openPath={project.path}
        bin={binFor(platform)}
      />

      <Reports
        file={file}
        open={reportOpen}
        onClose={() => setReportOpen(null)}
        onTab={setReportOpen}
        printOptions={printOptions}
        // §17's human-readable design report, through the print stack every
        // other document already uses. Absent off a game.
        onExportNarrative={
          isInteractive(file.project.format) ? () => void exportPdf('narrative') : undefined
        }
        onShowUnusedResearch={() => {
          // The count is the question; the folder of notes is the answer.
          setReportOpen(null);
          setResearchView('unused');
          setResearchOpen(true);
        }}
      />

      <PageSetup
        file={file}
        open={pageSetupOpen}
        onClose={() => setPageSetupOpen(false)}
        setup={setup}
        onSetup={setPrintSetup}
        onEditTitlePage={() => {
          setPageSetupOpen(false);
          setTitlePageEpisode(null);
          setTitlePageOpen(true);
        }}
        onEditCastPage={() => {
          setPageSetupOpen(false);
          setCastPageOpen(true);
        }}
        onCustomiseFormat={() => {
          setPageSetupOpen(false);
          setFormatInspectorOpen(true);
        }}
        onParagraphStyle={(style) => project.update((current) => setParagraphStyle(current, style))}
        onScriptFormat={(next) => project.update((current) => setScriptFormat(current, next))}
        onActBreaks={(on) => project.update((current) => setActBreaks(current, on))}
        onSectionNumbering={(next) => project.update((current) => setSectionNumbering(current, next))}
        pages={pages}
        onPrint={() => void print()}
        onExportPdf={() => void exportPdf()}
        busy={exporting}
      />

      <TitlePageDialog
        file={file}
        open={titlePageOpen}
        episode={titlePageEpisode}
        onClose={() => setTitlePageOpen(false)}
        onUpdate={project.update}
      />

      <FormatInspector
        file={file}
        open={formatInspectorOpen}
        onClose={() => setFormatInspectorOpen(false)}
        onUpdate={project.update}
      />

      <CastPageDialog file={file} open={castPageOpen} onClose={() => setCastPageOpen(false)} onUpdate={project.update} />

      <ChapterPageDialog
        file={file}
        open={chapterPageOpen}
        initialMarkerId={chapterPageMarkerId}
        onClose={() => setChapterPageOpen(false)}
        onUpdate={project.update}
      />

      <ReadBackDialog
        open={readBackOpen}
        file={file}
        currentUnitId={selectedBeat?.unitId ?? null}
        onUpdate={project.update}
        onClose={() => setReadBackOpen(false)}
      />

      {focused ? null : (
        <PageBar
          view={view}
          // The editors may be on the other monitor. Choosing the page then
          // raises that window rather than drawing a second copy of it here,
          // which is the same rule the Research button follows.
          onSelect={(next) =>
            // Read back floats over the page rather than replacing it (from Ken).
            // Any other page closes the room that is open: the bar is how a
            // writer gets anywhere, rooms included.
            next === 'readback'
              ? // A book reads aloud from its own page (from Ken, 22 November); a script keeps its read back.
                isProseFormat(file.project.format)
                ? (closeRooms(), setView('write'), setReadAloudAsk((n) => n + 1))
                : setReadBackOpen((was) => !was)
              : next === 'editor' && away.has('editors')
                ? openPane('editors')
                : next === 'outline' && away.has('outliner')
                  ? openPane('outliner')
                  : (closeRooms(), setView(next))
          }
          counts={{ recovery: conflicts.length }}
          lit={readBackOpen ? ['readback'] : []}
          rooms={barRooms}
          out={[
            ...(away.has('editors') ? (['editor'] as const) : []),
            ...(isBook && away.has('outliner') ? (['outline'] as const) : []),
          ]}
          // A screenplay has no Outline page: the Outliner is a room there.
          hidden={wordProcessor ? ['outline', 'preview', 'editor', 'readback'] : isBook ? [] : ['outline']}
        />
      )}
    </div>
  );
  // A screenplay's inner-life notes drawn in its script, with their panel
  // and the final check (the adaptation spec, Phase 2).
  return (
    <>
      {file.project.format === 'screenplay' ? (
        <InnerLifeProvider file={file} onUpdate={project.update} open={innerLifeOpen} onClose={() => setInnerLifeOpen(false)}>
          {workspaceView}
        </InnerLifeProvider>
      ) : (
        workspaceView
      )}
      {finalCheck ? (
        <FinalCheckDialog
          file={file}
          onCancel={() => setFinalCheck(null)}
          onContinue={() => {
            const go = finalCheck;
            setFinalCheck(null);
            go();
          }}
        />
      ) : null}
    </>
  );
}
