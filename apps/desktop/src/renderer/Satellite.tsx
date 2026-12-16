import { tr } from './i18n/rich';
import { t } from './i18n';
import { subWords } from './nouns';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { BeatPeekLayer } from './components/BeatPeekLayer';
import {
  addTrack,
  addMarker,
  defaultMarkerKind,
  beatsForUnit,
  beatsInStoryOrder,
  findBeat,
  outlineRowForBeat,
  sculptorNodeForBeat,
  storyLayout,
  threadLayout,
  timelineArcs,
  type BeatId,
  type TrackId,
  type ProjectFile,
  type StoryMarkerId,
  type StructuralUnitId,
  type SaveKind,
  type ResearchCategoryId,
} from '@vcwriter/domain';
import { useLinkedProject, type LinkedProject } from './use-linked-project';
import type { GoTarget } from './link';
import { useBuildStanding } from './use-build-standing';
import { useWritingAccess } from './use-writing-access';
import { StaleBuildNotice } from './components/StaleBuildNotice';
import { WritingNotice } from './components/WritingNotice';
import { usePreference } from './use-split';
import { BEAT_CHIP_MAX, LANE_DEFAULT, TRACK_ZOOM_DEFAULT, VIEWER_ZOOM_DEFAULT } from '@vcwriter/domain';
import { addBeatAfter, addSceneAfter } from './structure';
import { beatIdOf, paneTitle, type PaneKey } from './panes';
import { applyScheme, DEFAULT_SCHEME, type SchemeId } from './themes';
import { StoryView, DEFAULT_SCRIPT_DISPLAY, type ScriptDisplay, type ScriptLayout } from './components/StoryView';
import { AvSheet } from './components/AvSheet';
import { DEFAULT_PAGE_STYLE, type PageStyle } from './components/ScriptOptions';
import { DEFAULT_PRINT_SETUP, type PrintSetup } from './components/PageSetup';
import { usePrinting } from './printing';
import { ResearchBody } from './components/ResearchWindow';
import { ResearchFolderView } from './components/ResearchFolderView';
import { SculptorWindow } from './components/SculptorWindow';
import { TextMenu } from './components/TextMenu';
import { VerbDictionary } from './components/VerbDictionary';
import { LayoutWindow } from './components/LayoutWindow';
import { NoteSorterWindow } from './components/NoteSorterWindow';
import { NarrativeMapWindow } from './components/NarrativeMapWindow';
import { OutlinerWindow } from './components/OutlinerWindow';
import { EditorPanel } from './components/EditorPanel';
import { TimelineViewer } from './components/TimelineViewer';
import { MasterTimeline } from './components/MasterTimeline';
import { Inspector } from './components/Inspector';
import { BeatWriter } from './components/BeatWriter';
import { BeatDialog } from './components/BeatDialog';
import { MarkerDialog } from './components/MarkerDialog';
import { SceneDialog } from './components/SceneDialog';
import { SegmentDialog, ShotDialog, ShotFields, shotRow } from './components/ShotFields';
import { TrackDialog } from './components/TrackDialog';

/**
 * A section of the workspace, in a window of its own (addendum 02 §8).
 *
 * The window is opened with `?pane=` naming what it holds, and it edits the
 * workspace's project over the document link — the same document, not a copy
 * of it, so a line typed here is in the Script over there a moment later and
 * a beat dragged there moves its text here.
 *
 * What it deliberately does not have is a title bar full of the workspace's
 * business. A window that exists to be pushed onto a second monitor should be
 * the section and almost nothing else.
 */
export default function Satellite({ pane }: { pane: PaneKey }) {
  /**
   * Whether this machine may be written in (addendum 32 §8). Asked here as
   * well as in the workspace, because a satellite applies a mutation locally
   * before it proposes it — a room that did not know would draw a paragraph
   * and have the hub wipe it, which is a writer watching their words vanish.
   * **A room must not be able to do less than the panel it came out of** (§8),
   * so it says the same sentence too.
   */
  const access = useWritingAccess();
  const buildMovedOn = useBuildStanding();
  const project = useLinkedProject(access.writable);
  const [scheme] = usePreference<SchemeId>('scheme', DEFAULT_SCHEME);
  const [paper] = usePreference('paper', true);
  useEffect(() => applyScheme(scheme), [scheme]);

  const file = project.file;
  useEffect(() => {
    const format = file?.project.format ?? null;
    document.title = file ? `${paneTitle(pane, format)} — ${file.project.title}` : paneTitle(pane);
  }, [pane, file]);

  /**
   * Save as, and save a copy, from a room (addendum 29 §1, from Ken: *the
   * ability in every single module*).
   *
   * **The keys rather than a bar**, which is §6c's own answer for undo: these
   * are the program's acts and not a focused field's, and a room that exists
   * to be pushed onto a second monitor should be the section and almost
   * nothing else — a Save-as button in every room's chrome is the workspace's
   * business arriving in seven places. So the shortcut the File menu
   * documents works here too, and §8's rule holds: **a room on the other
   * monitor must not be able to do less than the panel it came out of.**
   *
   * The ask is relayed and the workspace acts, so there is one answer to where
   * the project lives (`askToSave`). Nothing is said here afterwards, the
   * banner being the workspace's — a room cannot know whether the dialog was
   * dismissed.
   */
  const askToSave = project.askToSave;
  /**
   * The room's own Save control (addendum 29 §2). One translation here rather
   * than in five renders, and it is the same relay the keys use — the room
   * asks and the workspace writes.
   */
  const saveFromHere = useCallback(
    (kind: SaveKind) => askToSave(kind === 'as' ? 'saveAs' : 'saveCopy'),
    [askToSave],
  );
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 's') return;
      // Shift is the save-as and Alt the copy, exactly as the File menu has
      // them; a plain Ctrl+S is the workspace's autosave and is left alone.
      if (event.shiftKey) {
        event.preventDefault();
        askToSave('saveAs');
        return;
      }
      if (event.altKey) {
        event.preventDefault();
        askToSave('saveCopy');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [askToSave]);

  if (!file) {
    return (
      <div className="satellite workspace">
        <p className="muted empty-state">
          {project.hubGone ? t('The workspace window closed.') : t('Waiting for the workspace…')}
        </p>
      </div>
    );
  }

  return (
    <div className={`satellite workspace${paper ? ' script-paper' : ''}`}>
      {project.hubGone ? (
        <p className="error banner" role="alert">
          {t('The workspace window closed, so this one can no longer save. Reopen the project and this window will follow.')}
        </p>
      ) : null}
      <WritingNotice access={access} />
      <StaleBuildNotice movedOn={buildMovedOn} />
      {/* A room on the other monitor must not be able to do less than the
          panel it came out of (§8), so the hover is here too. */}
      <BeatPeekLayer file={file} />
      <TextMenu words={[...file.characters.map((one) => one.name), ...(file.locations ?? []).map((one) => one.name)]} />
      <VerbDictionary />
      <Section pane={pane} file={file} onUpdate={project.update} onSaveAs={saveFromHere} go={project.go} shown={project.shown} />
    </div>
  );
}

function Section({
  pane,
  file,
  onUpdate,
  onSaveAs,
  go,
  shown,
}: {
  pane: PaneKey;
  file: ProjectFile;
  onUpdate(mutate: (current: ProjectFile) => ProjectFile): void;
  /**
   * Save the project somewhere else, from the room's own bar (addendum 29 §2).
   * It is handed down rather than built here because **a room does not write
   * the file** (§7): this relays the ask and the workspace acts.
   */
  onSaveAs(kind: SaveKind): void;
  /** Go, asked of the workspace from here (from Ken, 15 November). */
  go(to: GoTarget, beatId: string): void;
  /** What the workspace asked this room to show. */
  shown: LinkedProject['shown'];
}) {
  /**
   * **Go from a window of its own** (from Ken, 15 November: *do the Go buttons
   * in popped-out windows*). The writing screen, the Outliner and the Sculptor
   * are the workspace's, so a Go here asks the workspace to go — and where
   * the place is a room out in a window of its own (this one, perhaps), the
   * workspace says so over the link and that window shows it.
   */
  const goToOutline = (beatId: BeatId) => go('outline', beatId as string);
  const goToSculptor = (beatId: BeatId) => go('sculptor', beatId as string);
  const outlineFocus =
    shown && shown.pane === 'outliner' && shown.outlineId && shown.itemId
      ? { outlineId: shown.outlineId, itemId: shown.itemId, token: shown.token }
      : null;
  const sculptorFocus =
    shown && shown.pane === 'sculptor' && shown.boardId && shown.nodeId
      ? { boardId: shown.boardId, nodeId: shown.nodeId, token: shown.token }
      : null;
  const beats = useMemo(() => beatsInStoryOrder(file), [file]);
  const [selectedBeatId, setSelectedBeatId] = useState<BeatId | null>(null);
  const [focusTitleBeatId, setFocusTitleBeatId] = useState<BeatId | null>(null);
  const [openTrackId, setOpenTrackId] = useState<TrackId | null>(null);
  // What was last clicked into: the scene a beat goes in, the track a scene
  // lands in. The same rule as the workspace, because it is the same toolbar.
  const [selectedUnitId, setSelectedUnitId] = useState<StructuralUnitId | null>(null);
  const [selectedTrackId, setSelectedTrackId] = useState<TrackId | null>(null);
  const [openUnitId, setOpenUnitId] = useState<StructuralUnitId | null>(null);
  const [openBeatId, setOpenBeatId] = useState<BeatId | null>(null);
  const [openMarkerId, setOpenMarkerId] = useState<StoryMarkerId | null>(null);
  const [scriptDisplay, setScriptDisplay] = usePreference<ScriptDisplay>('scriptDisplay', DEFAULT_SCRIPT_DISPLAY);
  const [scriptLayout, setScriptLayout] = usePreference<ScriptLayout>('scriptLayout', 'flow');
  // Zero is 'fit the width there is' — a page is 8½ inches and the
  // Script's column is not (§6.1).
  const [scriptZoom, setScriptZoom] = usePreference('scriptZoom', 0);
  // Paper, ink and face: the writer's, per machine, never project data (§6.3).
  const [pageStyle, setPageStyle] = usePreference<PageStyle>('pageStyle', DEFAULT_PAGE_STYLE);
  const [pixelsPerPage, setPixelsPerPage] = usePreference('zoom', TRACK_ZOOM_DEFAULT);
  /**
   * Printing, from the same module the workspace uses, and with **no flush**:
   * this window has no file to flush, and does not need one — what goes to the
   * printer is the document in hand rather than the one on disk, and the two
   * windows hold the same document over the link.
   *
   * The page setup is a per-machine preference, so a printing from here
   * carries exactly what a printing from the workspace would.
   */
  const [printSetup] = usePreference<PrintSetup>('printSetup', DEFAULT_PRINT_SETUP);
  const printing = usePrinting({ file, setup: printSetup });
  // The vertical zoom is the machine's, like the horizontal one (§4e).
  const [lane, setLane] = usePreference('laneHeight', LANE_DEFAULT);
  const [beatWidth, setBeatWidth] = usePreference('beatWidth', BEAT_CHIP_MAX);
  const [viewerZoom, setViewerZoom] = usePreference('viewerZoom', VIEWER_ZOOM_DEFAULT);
  const [isolatedCharacter, setIsolatedCharacter] = useState('');

  const selectedBeat = beats.find((beat) => beat.id === selectedBeatId) ?? beats[0] ?? null;
  const layout = useMemo(() => storyLayout(file), [file]);
  const arcs = useMemo(() => timelineArcs(file), [file]);
  const threads = useMemo(() => threadLayout(file, { layout, arcs }), [file, layout, arcs]);

  /** A beat opened from here gets its own window too, not a dialog over this one. */
  const shortForm = file.project.format === 'short_form';
  const openBeatWindow = useCallback((beatId: BeatId) => {
    void window.vcwriter?.panes?.open(`beat:${beatId}`);
  }, []);

  const selection = useMemo(
    () => ({ trackId: selectedTrackId, unitId: selectedUnitId, beat: selectedBeat }),
    [selectedTrackId, selectedUnitId, selectedBeat],
  );

  const addScene = useCallback(() => {
    const made = addSceneAfter(file, selection);
    if (!made) return;
    onUpdate(() => made.file);
    setSelectedBeatId(made.beatId);
    setSelectedUnitId(made.unitId);
    setFocusTitleBeatId(made.beatId);
  }, [file, selection, onUpdate]);

  const addBeat = useCallback(() => {
    const made = addBeatAfter(file, selection);
    if (!made) return;
    onUpdate(() => made.file);
    setSelectedBeatId(made.beatId);
    setSelectedUnitId(made.unitId);
    setFocusTitleBeatId(made.beatId);
  }, [file, selection, onUpdate]);

  const dialogs = (
    <>
      <TrackDialog file={file} trackId={openTrackId} onClose={() => setOpenTrackId(null)} onUpdate={onUpdate} />
      {/* Short form's segments and shots open as themselves here too, never as
          a screenplay's scenes and beats (addendum 05). */}
      {shortForm ? (
        <SegmentDialog file={file} unitId={openUnitId} onClose={() => setOpenUnitId(null)} onUpdate={onUpdate} />
      ) : (
      <SceneDialog
        file={file}
        unitId={openUnitId}
        onClose={() => setOpenUnitId(null)}
        onUpdate={onUpdate}
        onOpenBeat={setOpenBeatId}
        onSelectBeat={setSelectedBeatId}
      />
      )}
      <MarkerDialog file={file} markerId={openMarkerId} onClose={() => setOpenMarkerId(null)} onUpdate={onUpdate} />
      {shortForm ? (
        <ShotDialog file={file} beatId={openBeatId} onClose={() => setOpenBeatId(null)} onUpdate={onUpdate} />
      ) : (
      <BeatDialog
        file={file}
        beatId={openBeatId}
        onClose={() => setOpenBeatId(null)}
        onUpdate={onUpdate}
        onSelect={setSelectedBeatId}
        onOpenBeat={setOpenBeatId}
        onPopOut={(beatId) => {
          setOpenBeatId(null);
          openBeatWindow(beatId);
        }}
        onGoToOutline={(beatId) => {
          setOpenBeatId(null);
          goToOutline(beatId);
        }}
        onGoToSculptor={(beatId) => {
          setOpenBeatId(null);
          goToSculptor(beatId);
        }}
      />
      )}
    </>
  );

  const beatId = beatIdOf(pane);
  if (beatId) {
    const beat = findBeat(file, beatId as BeatId);
    if (!beat) return <p className="muted empty-state">{t('This {sub} is no longer in the project.', { sub: subWords(file.project.format).sub })}</p>;
    // A short-form shot in a window of its own is the shot's fields, as everywhere else.
    if (shortForm) {
      const row = shotRow(file, beat.id);
      return (
        <div className="satellite-body writer-window shot-window">
          {row ? <ShotFields row={row} onUpdate={onUpdate} /> : <p className="muted empty-state">{t('This shot is no longer on the sheet.')}</p>}
        </div>
      );
    }
    return (
      <div className="satellite-body writer-window">
        <BeatWriter
          file={file}
          beat={beat}
          onUpdate={onUpdate}
          onOpenBeat={(id) => openBeatWindow(id)}
          {...(outlineRowForBeat(file, beat.id) ? { onGoToOutline: () => goToOutline(beat.id) } : {})}
          onGoToSculptor={sculptorNodeForBeat(file, beat.id) ? () => goToSculptor(beat.id) : null}
        />
      </div>
    );
  }

  // One research folder, out on its own (addendum 28 §8).
  if (pane.startsWith('folder:')) {
    return (
      <div className="satellite-body research-folder-window">
        <ResearchFolderView
          file={file}
          categoryId={pane.slice('folder:'.length) as ResearchCategoryId}
          currentBeatId={selectedBeat?.id ?? null}
          onUpdate={onUpdate}
        />
      </div>
    );
  }

  if (pane === 'research') {
    return (
      <div className="satellite-body research-window standalone">
        <ResearchBody
          file={file}
          currentBeatId={selectedBeat?.id ?? null}
          // The Note Sorter is reached from Research (from Ken), in its own
          // window too: from here it opens in a window of its own beside this one.
          onOpenSorter={() => void window.vcwriter?.panes?.open('sorter')}
          onClose={closeSelf}
          onUpdate={onUpdate}
          onSaveAs={onSaveAs}
        />
      </div>
    );
  }

  if (pane === 'script') {
    // Short form's document is the sheet, in its own window as anywhere else.
    if (file.project.format === 'short_form') {
      return (
        <div className="satellite-body master">
          <AvSheet file={file} onUpdate={onUpdate} onOpenRow={(beatId) => setSelectedBeatId(beatId)} />
        </div>
      );
    }
    return (
      <div className="satellite-body master">
        <StoryView
          file={file}
          layout={layout}
          selectedBeatId={selectedBeat?.id ?? null}
          onSelectBeat={setSelectedBeatId}
          onUpdate={onUpdate}
          focusMode={false}
          focusTitleBeatId={focusTitleBeatId}
          onTitleFocused={() => setFocusTitleBeatId(null)}
          dictationShortcut={null}
          display={{ ...DEFAULT_SCRIPT_DISPLAY, ...scriptDisplay }}
          onDisplay={setScriptDisplay}
          scriptLayout={scriptLayout}
          onScriptLayout={setScriptLayout}
          pageZoom={scriptZoom}
          onPageZoom={setScriptZoom}
          pageStyle={{ ...DEFAULT_PAGE_STYLE, ...pageStyle }}
          onPageStyle={setPageStyle}
          onOpenUnit={setOpenUnitId}
          onOpenBeat={openBeatWindow}
        />
        {dialogs}
      </div>
    );
  }

  if (pane === 'viewer') {
    return (
      <div className="satellite-body stage-top">
        <TimelineViewer
          file={file}
          threads={threads}
          selectedBeatId={selectedBeat?.id ?? null}
          onSelectBeat={setSelectedBeatId}
          onUpdate={onUpdate}
          zoom={viewerZoom}
          onZoom={setViewerZoom}
          isolated={isolatedCharacter}
          onIsolate={setIsolatedCharacter}
          onOpenMarker={setOpenMarkerId}
        />
        {dialogs}
      </div>
    );
  }

  if (pane === 'inspector') {
    return (
      <div className="satellite-body">
        <Inspector file={file} selectedBeatId={selectedBeat?.id ?? null} onUpdate={onUpdate} />
      </div>
    );
  }

  // The two rooms. Both already cover the whole workspace when they are
  // opened over it — `position: fixed; inset: 0` — so a window of their own
  // is the same component with nothing under it, and closing is closing the
  // window rather than uncovering the script.
  if (pane === 'sculptor') {
    return (
      <SculptorWindow
        file={file}
        open
        onClose={closeSelf}
        onUpdate={onUpdate}
        onSaveAs={onSaveAs}
        onGoToBeat={(beatId) => go('writing', beatId as string)}
        focusNode={sculptorFocus}
      />
    );
  }

  // The book, set (addendum 20): the same shape again. There is no File menu
  // over here, so the chapter page is reached from the workspace.
  if (pane === 'layout') {
    return <LayoutWindow file={file} open onClose={closeSelf} onUpdate={onUpdate} onSaveAs={onSaveAs} />;
  }

  // The notes, sorted (addendum 26): the same shape again, and the room a
  // second monitor is most obviously for — the notes on one screen and the
  // writing on the other.
  if (pane === 'sorter') {
    return <NoteSorterWindow file={file} open onClose={closeSelf} onUpdate={onUpdate} onSaveAs={onSaveAs} standalone />;
  }

  // The narrative canvas is the same shape: a room that already covers
  // everything, so a window of it is the component with nothing underneath.
  if (pane === 'narrative') {
    return <NarrativeMapWindow file={file} open onClose={closeSelf} onUpdate={onUpdate} standalone />;
  }

  if (pane === 'outliner') {
    return (
      <OutlinerWindow
        file={file}
        open
        onClose={closeSelf}
        onUpdate={onUpdate}
        onSaveAs={onSaveAs}
        // The outline prints from here too. What is printed is the document in
        // hand — the same one the workspace holds, over the link — so a room on
        // the other monitor is not a room that can do less.
        onPrint={(outlineId) => void printing.print('outline', outlineId)}
        onExport={(outlineId) => void printing.exportPdf('outline', outlineId)}
        onGoToWriting={(beatId) => go('writing', beatId)}
        focusRow={outlineFocus}
      />
    );
  }

  if (pane === 'editors') {
    return (
      <div className="satellite-body editors-window">
        <EditorPanel
          file={file}
          currentUnitId={selectedUnitId ?? selectedBeat?.unitId ?? null}
          currentBeatId={selectedBeat?.id ?? null}
          onUpdate={onUpdate}
          // There is no Write page over here to send somebody to, so a finding
          // opens the beat it is about in a window of its own — which is the
          // arrangement this page is for: what is wrong on one screen, the
          // passage it is wrong in on the other.
          onGoTo={openBeatWindow}
          onGoToUnit={(unitId) => {
            const first = beatsForUnit(file, unitId)[0];
            if (first) openBeatWindow(first.id);
          }}
          onPrintGrid={() => void printing.print('grid')}
          onExportGrid={() => void printing.exportPdf('grid')}
          busy={printing.busy}
          exportMessage={printing.message}
        />
      </div>
    );
  }

  if (pane !== 'tracks') {
    // Every key this build knows is above. Saying so is the point: the plot
    // tracks used to be the fallthrough, so a window asking for something this
    // version has not got — an older workspace, a hand-edited URL — opened
    // showing the tracks and claiming to be whatever it had asked for.
    return (
      <p className="muted empty-state">
        {tr('This build has no section called “{pane}”. Close this window and open it from the workspace’s Window menu.', { pane: pane })}
      </p>
    );
  }

  return (
    <div className="satellite-body stage">
      <MasterTimeline
        file={file}
        layout={layout}
        arcs={arcs}
        threads={threads}
        selectedBeatId={selectedBeat?.id ?? null}
        onSelectBeat={setSelectedBeatId}
        selectedUnitId={selectedUnitId}
        onSelectUnit={(unitId, trackId) => {
          setSelectedUnitId(unitId);
          setSelectedTrackId(trackId);
        }}
        onSelectTrack={setSelectedTrackId}
        laneHeight={lane}
        onLane={setLane}
        beatWidth={beatWidth}
        onBeatWidth={setBeatWidth}
        onUpdate={onUpdate}
        pixelsPerPage={pixelsPerPage}
        onZoom={setPixelsPerPage}
        inspectorOpen={null}
        onToggleInspector={() => undefined}
        onAddScene={addScene}
        onAddBeat={addBeat}
        onAddTrack={() => onUpdate((current) => addTrack(current, { name: 'New track' }).file)}
        onAddAct={() =>
          selectedBeat
            ? onUpdate((current) => addMarker(current, {
            unitId: selectedBeat.unitId,
            title: '',
            kind: defaultMarkerKind(current.project.format),
          }).file)
            : undefined
        }
        onOpenTrack={setOpenTrackId}
        onOpenUnit={setOpenUnitId}
        onOpenBeat={setOpenBeatId}
        onGoToOutline={goToOutline}
        onGoToSculptor={goToSculptor}
      />
      {dialogs}
    </div>
  );
}

/** Closing research in its own window closes the window. */
const closeSelf = () => window.close();
