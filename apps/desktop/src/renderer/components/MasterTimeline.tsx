import { N_, t, useLanguage } from '../i18n';
import { Fragment, useCallback, useEffect, useRef, useMemo, useState } from 'react';
import {
  defaultMarkerKind,
  markerNoun,
  addBeat,
  beatIntoNewUnit,
  beatsJoin,
  unitsInStoryOrder,
  joinBeats,
  unitsJoin,
  joinUnits,
  beatsForUnit,
  moveTrackBeat,
  passageBeatIds,
  passageDepth,
  parentPassage,
  passagesOf,
  subsectionOfPassage,
  trackBeatsForUnit,
  isInstructional,
  isSectionText,
  writeSectionText,
  countWords,
  outlineRowForBeat,
  sculptorNodeForBeat,
  moveBeat,
  moveTrack,
  moveUnit,
  removeBeat,
  removeTrack,
  dissolveTrack,
  trackRemoval,
  removeMarker,
  removeUnit,
  avSheet,
  spanWidth,
  describeSpanAt,
  beatsAreChips,
  clampLane,
  LANE_DEFAULT,
  LANE_CEILING,
  LANE_SLIDER_FLOOR,
  BEAT_CHIP_MAX,
  clampBeatWidth,
  chipWidthAt,
  blockWidthAt,
  fitZoomFor,
  BEAT_CHIP_MIN,
  beatColumnWidthAt,
  isProseFormat,
  columnBlockWidthAt,
  fitColumnZoom,
  laneCarriesWords,
  storyLayout,
  threadLayout,
  timecode,
  setupTrack,
  splitUnit,
  thematicTracks,
  type SetupTrackRow,
  type ThematicTrackRow,
  timelineArcs,
  unitsForTrack,
  updateTrack,
  updateMarker,
  updateUnit,
  updateBeat,
  formatRt,
  type AvRow,
  type Beat,
  type BeatId,
  type Track,
  type TrackId,
  type ProjectFile,
  type StoryLayout,
  type StorySpan,
  type StructuralUnit,
  type StructuralUnitId,
  type ThreadLayout,
  type TimelineArc,
  nounsFor,
  numberedTitle,
  structureNumbers,
  isCollection,
  archiveBeat,
  archiveTrack,
  archiveUnit,
  hasWriting,
} from '@vcwriter/domain';
import { ask } from '../ask';
import { InlineText } from './InlineText';
import { usePreference } from '../use-split';
import { TimelineZoom } from './TimelineZoom';
import { ContextMenu, type MenuEntry } from './ContextMenu';
import { STATUS_GLYPH } from './status';
import { adjustForSameList, dropClass, edgeFor, indexForDrop, useDragDrop, type DropEdge } from '../drag';

interface MasterTimelineProps {
  file: ProjectFile;
  /** Precomputed by the workspace so a keystroke paginates the story once, not per pane. */
  layout?: StoryLayout;
  arcs?: TimelineArc[];
  threads?: ThreadLayout;
  selectedBeatId: BeatId | null;
  onSelectBeat(beatId: BeatId): void;
  onUpdate(mutate: (current: ProjectFile) => ProjectFile): void;
  pixelsPerPage: number;
  onZoom(pixelsPerPage: number): void;
  /**
   * Where the board's playhead is while it plays, in seconds (addendum 05 §5).
   * Null or absent when nothing is playing, which is when there is no
   * playhead to draw. Short form only: a script's timeline has no clock.
   */
  playheadSeconds?: number | null;
  /**
   * The scene the writer has clicked into. Kept by the window rather than
   * derived from the selected beat, because an empty scene has no beat to
   * derive it from and is exactly the one you select before adding a beat.
   */
  selectedUnitId?: StructuralUnitId | null;
  onSelectUnit?(unitId: StructuralUnitId, trackId: TrackId): void;
  /** Clicking a track's header makes it the one a new scene lands in. */
  onSelectTrack?(trackId: TrackId): void;
  /**
   * **How tall a beat is drawn** (addendum 02 §4e). The vertical twin of
   * `pixelsPerPage`: beats build down a lane and never wrap, so this is the
   * axis that says how much of one you can read.
   */
  laneHeight?: number;
  /** Set by the host where the board has lanes to grow (§4e). */
  onLane?(height: number): void;
  /**
   * **How wide the beats are drawn in a scene** (§4f): one width for the
   * board, dragged from a scene's beat column. Never wider than the scene.
   */
  beatWidth?: number;
  onBeatWidth?(width: number): void;
  /** Null in a window that holds only the tracks: there is no inspector there. */
  inspectorOpen: boolean | null;
  onToggleInspector(): void;
  onAddScene(): void;
  onAddBeat(): void;
  onAddTrack(): void;
  onAddAct(): void;
  /** A collection's: a new story on a section of its own (addendum 22). */
  onAddStory?(): void;
  /** The track header was clicked: open the plot's summary and arc. */
  onOpenTrack(trackId: TrackId): void;
  /** A scene block's header was clicked: open the scene pop-up. */
  onOpenUnit?(unitId: StructuralUnitId): void;
  /** A beat row was double-clicked: open the beat pop-up. */
  onOpenBeat?(beatId: BeatId): void;
  /** *Go to the Outliner / the Sculptor* from a subsection or section's menu (from Ken, 14 November). */
  onGoToOutline?(beatId: BeatId): void;
  onGoToSculptor?(beatId: BeatId): void;
  /**
   * A link on the Links row was clicked (from Ken, December 2026: *you should
   * be able to click on the link in the track view and it open up the screen
   * for that*): a setup or payoff, or a story link.
   */
  onOpenArc?(kind: 'setup' | 'link' | 'theme'): void;
  /** A link's arc clicked: Research ▸ Links at that link. */
  onOpenLink?(linkId: string): void;
}

const HEAD_WIDTH = 168;
const LINKS_HEIGHT = 44;
/** A setup row is shorter than the links track: it carries marks, not curves. */
const SETUP_HEIGHT = 20;
/** A thematic row is the same height: a mark, not a curve. */
const THEMATIC_HEIGHT = 18;

/**
 * **Beats never wrap** (addendum 02 §4e).
 *
 * The beats-per-column default, the column width and the width it added are
 * gone rather than left as a second way to lay a scene out: they stacked beats
 * five deep and started a new column, paid for in **width**, so
 * a chapter of twelve beats drew three times wider than its pages and pushed
 * every track under it out to match. Ken's *it'll just keep building the
 * beats, the sections, the subsections down for each chapter. It won't wrap.*
 *
 * What replaces it is an axis rather than a count: `laneHeight` says how tall
 * a beat is drawn, and the lane is as tall as what is in it.
 */
const BLOCK_PADDING = 12;

/** The short-form board's height: the usual, and how far it goes either way. */
const BOARD_USUAL = 58;
const BOARD_LEAST = 40;
const BOARD_MOST = 420;
const clampBoard = (height: number): number => Math.round(Math.min(BOARD_MOST, Math.max(BOARD_LEAST, height)));
/**
 * The Down slider's lane scale onto the board's: the middle of the slider is
 * the usual height, the bottom the least, the top the most — so the slider
 * reads the same on a commercial as anywhere else.
 */
const laneAsBoard = (lane: number): number =>
  clampBoard(
    lane <= LANE_DEFAULT
      ? BOARD_LEAST + ((lane - LANE_SLIDER_FLOOR) / (LANE_DEFAULT - LANE_SLIDER_FLOOR)) * (BOARD_USUAL - BOARD_LEAST)
      : BOARD_USUAL + ((lane - LANE_DEFAULT) / (LANE_CEILING - LANE_DEFAULT)) * (BOARD_MOST - BOARD_USUAL),
  );
const boardAsLane = (height: number): number =>
  height <= BOARD_USUAL
    ? LANE_SLIDER_FLOOR + ((height - BOARD_LEAST) / (BOARD_USUAL - BOARD_LEAST)) * (LANE_DEFAULT - LANE_SLIDER_FLOOR)
    : LANE_DEFAULT + ((height - BOARD_USUAL) / (BOARD_MOST - BOARD_USUAL)) * (LANE_CEILING - LANE_DEFAULT);

/**
 * The master timeline (addendum 02 §4): the story in order across the top
 * of the workspace. One CSS grid holds every track — ruler, acts, links and
 * a row per plot track — with one column per scene, sized to the scene's
 * pages. Because every track shares the columns, blocks in different tracks
 * line up by story position with no measuring, and the playhead is nothing
 * more than a class on the selected scene's column.
 *
 * Reordering by drag and by keyboard both go through the same domain
 * mutations, and every draggable thing is a focusable element with a name
 * (§15): the timeline works with a keyboard alone.
 */
export function MasterTimeline({
  file,
  layout: givenLayout,
  arcs: givenArcs,
  threads: givenThreads,
  selectedBeatId,
  onSelectBeat,
  selectedUnitId: givenSelectedUnitId,
  onSelectUnit,
  onSelectTrack,
  laneHeight: lane = LANE_DEFAULT,
  onLane,
  beatWidth = BEAT_CHIP_MAX,
  onBeatWidth,
  onUpdate,
  pixelsPerPage,
  onZoom,
  playheadSeconds = null,
  inspectorOpen,
  onToggleInspector,
  onAddScene,
  onAddBeat,
  onAddTrack,
  onAddAct,
  onAddStory,
  onOpenTrack,
  onOpenUnit,
  onOpenBeat,
  onGoToOutline,
  onGoToSculptor,
  onOpenArc,
  onOpenLink,
}: MasterTimelineProps) {
  useLanguage();
  const drag = useDragDrop();
  const layout = useMemo(() => givenLayout ?? storyLayout(file), [givenLayout, file]);
  const arcs = useMemo(() => givenArcs ?? timelineArcs(file), [givenArcs, file]);
  const threads = useMemo(() => givenThreads ?? threadLayout(file, { layout, arcs }), [givenThreads, file, layout, arcs]);
  const { spans, tracks } = layout;
  const noun = nounsFor(file.project.format).unit.toLowerCase();
  /**
   * A commercial has no subplot to track, no acts to mark and nothing to link
   * across a thirty (addendum 05 §3). Those tracks and their buttons are
   * taken out rather than left there greyed.
   */
  const shortForm = file.project.format === 'short_form';
  // A row per payoff that has anything placed (the Setups & Payoffs spec §6).
  const setupRows = useMemo(() => (shortForm ? [] : setupTrack(file)), [file, shortForm]);
  /**
   * Themes and motifs, in two groups (addendum 12 §8).
   *
   * Never one track: a reader *meets* a motif and *understands* a theme, so nine
   * marks on a motif's row is recurrence working and nine on a theme's row is a
   * different claim entirely. Combining them would average the two into nothing.
   */
  const thematics = useMemo(() => (shortForm ? { themes: [], motifs: [] } : thematicTracks(file)), [file, shortForm]);
  /** Whole groups folded away. Per machine, like the Sculptor's filters. */
  const [foldedGroups, setFoldedGroups] = useState<ReadonlySet<'themes' | 'motifs'>>(new Set());
  const foldGroup = (group: 'themes' | 'motifs') =>
    setFoldedGroups((current) => {
      const next = new Set(current);
      if (next.has(group)) next.delete(group);
      else next.add(group);
      return next;
    });

  /** A book's passages: on the track inside their subsections, never boxes of their own. */
  const passages = useMemo(() => passageBeatIds(file), [file]);
  // A passage chosen in the page lights its subsection, which is what the track draws.
  const onTrackBeatId =
    selectedBeatId && passages.has(selectedBeatId as string)
      ? (subsectionOfPassage(file, selectedBeatId, passages)?.id ?? selectedBeatId)
      : selectedBeatId;
  /**
   * **A subsection folds out to its passages** (from Ken, 6 December: *we need
   * to add another layer on the track view to where you can fold out the
   * subsections … to see all the passages underneath it*). Folded by default;
   * which are open is kept on this computer. A passage chosen anywhere opens
   * its subsection, so the track shows the very thing being written.
   */
  const [openSubs, setOpenSubs] = useState<ReadonlySet<string>>(() => {
    try {
      return new Set(JSON.parse(window.localStorage.getItem('vcw-track-open-subsections') ?? '[]') as string[]);
    } catch {
      return new Set();
    }
  });
  const toggleSub = (beatId: string, open: boolean) =>
    setOpenSubs((current) => {
      const next = new Set(current);
      if (open) next.add(beatId);
      else next.delete(beatId);
      try {
        window.localStorage.setItem('vcw-track-open-subsections', JSON.stringify([...next]));
      } catch {
        // Kept for this visit only.
      }
      return next;
    });
  const passageOwner = selectedBeatId && passages.has(selectedBeatId as string) ? onTrackBeatId : null;
  useEffect(() => {
    if (!passageOwner || !selectedBeatId) return;
    // The subsection, and every passage above the chosen one.
    const chain = [passageOwner as string];
    for (let at = parentPassage(file, selectedBeatId); at; at = parentPassage(file, at)) chain.push(at);
    for (const id of chain) if (!openSubs.has(id)) toggleSub(id, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [passageOwner, selectedBeatId]);
  const selectedBeat = selectedBeatId ? file.beats.find((beat) => beat.id === selectedBeatId) : undefined;
  // What was clicked wins; otherwise the scene being written in.
  const selectedUnitId = givenSelectedUnitId ?? selectedBeat?.unitId ?? null;

  /**
   * How much room the blocks have: the scroller, less the sticky head and
   * whatever the grid reserves at the tail. Measured rather than assumed,
   * for `LinksTimeline`'s own stated reason — *whole story* is a promise
   * about the window and nothing else can keep it (addendum 02 §4d).
   */
  const [across, setAcross] = useState(900);
  const scrollNode = useRef<HTMLDivElement | null>(null);
  const scroller = useCallback((node: HTMLDivElement | null) => {
    scrollNode.current = node;
    if (!node) return;
    const read = () => setAcross(node.clientWidth - HEAD_WIDTH - 96);
    read();
    if (typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(read);
    watch.observe(node);
  }, []);

  /**
   * **The track goes to what is chosen** (from Ken, 11 November: *when you
   * select a section or any part of text over there, it goes directly to the
   * beat or the section in the track view, and vice versa*). A beat or a
   * section chosen in the script, or anywhere else, is scrolled into the
   * track's view — this scroller only, never the page around it — and nothing
   * moves when it is already in sight.
   */
  useEffect(() => {
    const node = scrollNode.current;
    if (!node) return;
    const target =
      (selectedBeatId ? node.querySelector<HTMLElement>(`[data-beat="${selectedBeatId as string}"]`) : null) ??
      (selectedUnitId ? node.querySelector<HTMLElement>(`[data-unit-block="${selectedUnitId as string}"]`) : null);
    if (!target) return;
    const view = node.getBoundingClientRect();
    const box = target.getBoundingClientRect();
    const left = view.left + HEAD_WIDTH;
    if (box.left < left || box.right > view.right) {
      node.scrollLeft += box.left - left - Math.max(0, (view.right - left - box.width) / 2);
    }
    if (box.top < view.top || box.bottom > view.bottom) {
      node.scrollTop += box.top - view.top - Math.max(0, (view.height - box.height) / 2);
    }
  }, [selectedBeatId, selectedUnitId]);

  /**
   * **Beats build down and never wrap** (§4e, Ken's own words). They stacked
   * five deep and then started a second column, which widened the block —
   * so a chapter of twelve beats was drawn three times wider than its pages
   * and every track below it was pushed out to match. A block's width is its
   * pages now and nothing else, which is what lines the tracks up by story
   * position at all, and the lane grows down to hold what is in it.
   */
  const laneAt = clampLane(lane);
  /**
   * **A beat is a chip while there is room for one and a tick when there is
   * not** (addendum 02 §4d) — read off the block's own page width, so a long
   * chapter shows its beats while a two-line scene beside it shows ticks.
   * Below it the block takes its page width alone, which is the floor that
   * made *everything on the screen* impossible: a scene with six beats could
   * not be drawn narrower than 408 pixels at any zoom, a number that did not
   * scale with the slider at all.
   */
  /**
   * **One chip width for the whole board** (from Ken: *the zoom zooms
   * sections and beats unevenly*). Chips scale with the zoom and are the same
   * in every scene; they are words while that width can be read and ticks
   * below it, everywhere at once rather than scene by scene.
   */
  const chip = chipWidthAt(pixelsPerPage, beatWidth);
  /**
   * **A book's board sizes the beat column, not the pages** (from Ken: *the
   * part with the beats in it is super narrow, and then it has a huge area
   * next to it … it'll stretch to a limit … and then it shrinks to a limit to
   * where it's narrow, but not a sliver*). A section of a novel or a story
   * can be forty pages and its beats only build down, so on a prose board a
   * section is as wide as its column and the zoom sizes the column, between
   * `BEAT_COLUMN_FLOOR` and `BEAT_COLUMN_CEILING`. A script keeps its pages.
   */
  const columnBoard = !shortForm && isProseFormat(file.project.format);
  const chipFor = (span: StorySpan): number => {
    if (columnBoard) return beatColumnWidthAt(pixelsPerPage, beatWidth);
    void span;
    return chip;
  };
  const chipsFor = (span: StorySpan): boolean => shortForm || columnBoard || chipFor(span) >= BEAT_CHIP_MIN;
  // A scene is as wide as its pages, or as wide as its beats need — whichever
  // is more. Past `rows` beats a second column starts and the block stretches
  // rather than growing a scrollbar; every track shares these columns, so the
  // tracks stay lined up by story position.
  /**
   * How wide each segment is drawn.
   *
   * A script is measured in pages, so a scene is as wide as its pages. A
   * commercial has no pages — it has seconds — so a segment is as wide as its
   * own running time (addendum 05 §4), which is what makes the board strip
   * above it read as a cut rather than as a row of stamps.
   */
  /**
   * The sheet's own arithmetic, where there is a sheet. A segment's seconds
   * are worked out in one place (addendum 05 §4, §4b) and read here, so the
   * strip and the sheet cannot disagree about how long anything is.
   */
  const sheet = useMemo(() => (shortForm ? avSheet(file) : null), [shortForm, file]);
  const secondsOf = (unitId: StructuralUnitId): number =>
    sheet?.segments.find((segment) => segment.unitId === unitId)?.seconds ?? 0;

  const widths = spans.map((span) => {
    const beats = trackBeatsForUnit(file, span.unit.id, passages);
    if (shortForm) {
      // **The floor scales with the zoom as well.** A fixed minimum swallowed
      // every short segment whole, so dragging the zoom moved nothing until it
      // was most of the way across — which is a zoom that does not work.
      const perSecond = pixelsPerPage / 6;
      return Math.round(Math.max(pixelsPerPage * 0.5, secondsOf(span.unit.id) * perSecond));
    }
    if (columnBoard) return columnBlockWidthAt(pixelsPerPage, beatWidth);
    // Its pages, and never narrower than its column of chips while chips are
    // drawn, so a scene with nothing written yet reads its beats like the rest.
    return blockWidthAt(span, pixelsPerPage, beatWidth, beats.length);
  });
  const columns = `${HEAD_WIDTH}px ${widths.map((width) => `${width}px`).join(' ')} minmax(96px, 1fr)`;

  /**
   * Where the playhead sits, in pixels across the grid (§5).
   *
   * The board's clock, turned into a distance: whole segments before it, plus
   * however far into the one it is on. Null while nothing is playing, which
   * is when there is no playhead to draw.
   */
  const playheadAt = (() => {
    if (!shortForm || playheadSeconds === null || playheadSeconds === undefined) return null;
    let left = HEAD_WIDTH;
    let remaining = playheadSeconds;
    for (const [index, span] of spans.entries()) {
      const seconds = secondsOf(span.unit.id);
      const width = widths[index] ?? 0;
      if (seconds <= 0) {
        left += width;
        continue;
      }
      if (remaining < seconds) return left + (remaining / seconds) * width;
      remaining -= seconds;
      left += width;
    }
    return left;
  })();
  const storyIndex = (unitId: StructuralUnitId) => spans.findIndex((span) => span.unit.id === unitId);

  // ----------------------------------------------------------------- drops

  const dropUnitAt = (toTrackId: TrackId, targetIndex: number) => {
    const payload = drag.payload;
    if (payload?.kind !== 'unit') return;
    const currentIndex = storyIndex(payload.id);
    onUpdate((current) =>
      moveUnit(current, {
        unitId: payload.id,
        toTrackId,
        index: adjustForSameList(targetIndex, currentIndex === -1 ? null : currentIndex),
      }),
    );
    drag.end();
  };

  const dropBeatAt = (toUnitId: StructuralUnitId, targetIndex: number) => {
    const payload = drag.payload;
    if (payload?.kind !== 'beat') return;
    const siblings = trackBeatsForUnit(file, toUnitId, passages);
    const currentIndex = payload.fromUnitId === toUnitId ? siblings.findIndex((beat) => beat.id === payload.id) : null;
    // A subsection takes its passages with it.
    onUpdate((current) =>
      moveTrackBeat(current, {
        beatId: payload.id,
        toUnitId,
        index: adjustForSameList(targetIndex, currentIndex === -1 ? null : currentIndex),
      }),
    );
    drag.end();
  };

  /**
   * A beat dropped where no scene of this track stands — another track's
   * slot, or past the last scene — becomes a scene of its own there
   * (from Ken: *drag a beat into a new lane and it creates a new scene*).
   */
  const dropBeatIntoNewUnit = (toTrackId: TrackId, storyIndex: number) => {
    const payload = drag.payload;
    if (payload?.kind !== 'beat') return;
    onUpdate((current) => beatIntoNewUnit(current, payload.id, { trackId: toTrackId, index: storyIndex }).file);
    drag.end();
  };

  const dropTrackAt = (targetIndex: number) => {
    const payload = drag.payload;
    if (payload?.kind !== 'track') return;
    const currentIndex = tracks.findIndex((track) => track.id === payload.id);
    onUpdate((current) => moveTrack(current, payload.id, adjustForSameList(targetIndex, currentIndex)));
    drag.end();
  };

  // -------------------------------------------------------------- keyboard

  const moveTrackByKeyboard = (trackId: TrackId, direction: -1 | 1) => {
    const position = tracks.findIndex((candidate) => candidate.id === trackId);
    const next = position + direction;
    if (position < 0 || next < 0 || next >= tracks.length) return;
    onUpdate((current) => moveTrack(current, trackId, next));
  };

  /** Alt+↑/↓ moves a scene earlier/later in the story; with Shift, to the neighbouring track. */
  const moveUnitByKeyboard = (unitId: StructuralUnitId, fromTrackId: TrackId, direction: -1 | 1, crossTrack: boolean) => {
    if (crossTrack) {
      const trackIndex = tracks.findIndex((candidate) => candidate.id === fromTrackId);
      const target = tracks[trackIndex + direction];
      if (!target) return;
      onUpdate((current) => moveUnit(current, { unitId, toTrackId: target.id, keepPosition: true }));
      return;
    }
    const position = storyIndex(unitId);
    const next = position + direction;
    if (position < 0 || next < 0 || next >= spans.length) return;
    onUpdate((current) => moveUnit(current, { unitId, toTrackId: fromTrackId, index: next }));
  };

  const moveBeatByKeyboard = (beat: Beat, direction: -1 | 1, crossContainer: boolean) => {
    const unitIndex = storyIndex(beat.unitId);
    const siblings = trackBeatsForUnit(file, beat.unitId, passages);
    const position = siblings.findIndex((candidate) => candidate.id === beat.id);
    if (crossContainer) {
      const target = spans[unitIndex + direction]?.unit;
      if (!target) return;
      const index = direction === 1 ? 0 : trackBeatsForUnit(file, target.id, passages).length;
      onUpdate((current) => moveTrackBeat(current, { beatId: beat.id, toUnitId: target.id, index }));
      return;
    }
    const nextPosition = position + direction;
    if (nextPosition < 0 || nextPosition >= siblings.length) return;
    onUpdate((current) => moveTrackBeat(current, { beatId: beat.id, toUnitId: beat.unitId, index: nextPosition }));
  };

  const reorderKeys =
    (handler: (direction: -1 | 1, shift: boolean) => void) => (event: React.KeyboardEvent) => {
      if (!event.altKey) return;
      if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
      event.preventDefault();
      handler(event.key === 'ArrowUp' ? -1 : 1, event.shiftKey);
    };

  // --------------------------------------------------------------- render

  const playhead = (unitId: string) => (unitId === selectedUnitId ? ' playhead' : '');
  /** How tall the short-form board is drawn: its divider, or the Down slider. */
  const [boardHeight, setBoardHeight] = usePreference('boardHeight', BOARD_USUAL);

  /**
   * **Words, not pages and time, on a book** (from Ken, 14 November: *in the
   * instructional book, novel, short story, we're not concerned with running
   * time… that will say word count instead of pages and time, which will give
   * you a running word count for each chapter and each section*). Each
   * section's own count, the running total to the end of it, and each
   * chapter's on its band. Only what is in the book counts.
   */
  const byWords = isProseFormat(file.project.format);
  const unitWords = spans.map((span) =>
    beatsForUnit(file, span.unit.id)
      .filter((beat) => beat.inScript !== false)
      .reduce((total, beat) => total + countWords(beat.manuscript), 0),
  );
  const runningWords = unitWords.reduce<number[]>((out, words) => [...out, (out.at(-1) ?? 0) + words], []);
  const wordsLabel = (count: number) => count.toLocaleString();

  return (
    <section className="timeline" aria-label={t('Master timeline')}>
      <div className="timeline-scroll" ref={scroller}>
        <div
          className="timeline-grid"
          style={{ gridTemplateColumns: columns, '--board-height': `${boardHeight}px` } as React.CSSProperties}
        >
          {/* Pages, and the time they play for: a page is a minute (§5).
              A commercial has no pages, so short form says Time and means it
              (addendum 05 §3a). */}
          <div className="row-head ruler-head">{shortForm ? t('Time') : byWords ? t('Word count') : t('Pages · time')}</div>
          {spans.map((span, index) => (
            <div
              // **The page number is the useful one** (addendum 02 §4d). A
              // narrow cell drew *9 8:3* — a page, a space and two thirds of
              // a timecode, which says less than the page alone; the time is
              // dropped rather than clipped, and the cell says both on hover.
              key={span.unit.id}
              className={`ruler-cell${beatsAreChips(widths[index] ?? 0) ? '' : ' compressed'}${playhead(span.unit.id)}`}
              title={
                shortForm
                  ? undefined
                  : byWords
                    ? t('{words} words in this {thing} · {running} to the end of it', {
                        words: wordsLabel(unitWords[index] ?? 0),
                        thing: t(nounsFor(file.project.format).unit).toLowerCase(),
                        running: wordsLabel(runningWords[index] ?? 0),
                      })
                    : t('Page {page} · {time}', { page: Math.floor(span.startPage) + 1, time: timecode(span.startPage) })
              }
            >
              {byWords ? (
                <>
                  <span>{wordsLabel(unitWords[index] ?? 0)}</span>
                  <span className="ruler-time muted">{wordsLabel(runningWords[index] ?? 0)}</span>
                </>
              ) : shortForm ? (
                <span className="ruler-time">
                  {formatRt(
                    spans.slice(0, index).reduce((total, before) => total + secondsOf(before.unit.id), 0),
                  )}
                </span>
              ) : (
                <>
                  <span>{Math.floor(span.startPage) + 1}</span>
                  <span className="ruler-time muted">{timecode(span.startPage)}</span>
                </>
              )}
            </div>
          ))}
          <div className="ruler-cell tail">
            <span className="muted">
              {shortForm
                ? formatRt(sheet?.seconds ?? 0)
                : byWords
                  ? t('{words} words', { words: wordsLabel(runningWords.at(-1) ?? 0) })
                  : layout.totalPages < 0.05
                  ? ''
                  : t('{pages} pp. · {time}', { pages: Math.ceil(layout.totalPages), time: timecode(layout.totalPages) })}
            </span>
          </div>

          {/* The storyboard, over the segments: each frame at the width of
              the time it holds, so running your eye along it is looking at
              the cut (addendum 05 §3a). */}
          {shortForm ? (
            <>
              {/* **Pull the board taller** (from Ken, 14 November: *the board
                  screen needs to be stretchable so you can make it taller*):
                  the grip under its name drags the whole row, remembered. */}
              <div className="row-head board-head">{t('Board')}</div>
              {spans.map((span) => (
                <FrameStrip
                  key={span.unit.id}
                  rows={sheet?.segments.find((segment) => segment.unitId === span.unit.id)?.rows ?? []}
                  onSelectBeat={onSelectBeat}
                />
              ))}
              <div className="board-cell tail" />
              {/* **The bar between the board and the segments, pulled down
                  to see the whole picture** (from Ken, 15 November). Across
                  the whole width, so it is found where the eye looks. */}
              <div
                className="board-divider"
                role="separator"
                aria-orientation="horizontal"
                aria-label={t('Drag to make the board taller or shorter')}
                title={t('Drag to make the board taller or shorter · double-click for the usual height')}
                style={{ gridColumn: '1 / -1' }}
                onPointerDown={(event) => {
                  event.preventDefault();
                  const from = event.clientY;
                  const start = boardHeight;
                  const move = (moved: PointerEvent) => setBoardHeight(clampBoard(start + moved.clientY - from));
                  const up = () => {
                    window.removeEventListener('pointermove', move);
                    window.removeEventListener('pointerup', up);
                  };
                  window.addEventListener('pointermove', move);
                  window.addEventListener('pointerup', up);
                }}
                onDoubleClick={() => setBoardHeight(BOARD_USUAL)}
              />
            </>
          ) : null}

          {/* The markers as bands: acts in a script, chapters in a book.
              A commercial has neither, and nothing is linked across a
              thirty, so short form has neither track (addendum 05 §3). */}
          {shortForm ? null : (
            <>
              <div className="row-head">
                {isCollection(file.project.format) ? t('Stories') : markersWord(markerNoun(defaultMarkerKind(file.project.format)))}
              </div>
              <ActsRow
                layout={layout}
                widths={widths}
                playheadUnitId={selectedUnitId}
                onUpdate={onUpdate}
                {...(byWords
                  ? { bandWords: (from: number, to: number) => unitWords.slice(from, to + 1).reduce((total, one) => total + one, 0) }
                  : {})}
              />
              <div className="acts-cell tail" />

              <div className="row-head">{t('Links')}</div>
              <LinksRow
                arcs={arcs}
                widths={widths}
                spans={spans}
                onPick={(index, kind, id) => {
                  const first = index === null ? undefined : beatsForUnit(file, spans[index]!.unit.id)[0];
                  if (first) onSelectBeat(first.id);
                  // A link opens Research ▸ Links at that very link (from Ken).
                  if (kind === 'link' && id && onOpenLink) onOpenLink(id);
                  else onOpenArc?.(kind);
                }}
              />
              <div className="links-cell tail" />

              {/* Themes and motifs: two groups, each foldable whole, each row
                  hideable on its own (addendum 12 §8). */}
              {(['themes', 'motifs'] as const).map((group) =>
                thematics[group].length === 0 ? null : (
                  <Fragment key={group}>
                    <button
                      type="button"
                      className="row-head thematic-group"
                      aria-expanded={!foldedGroups.has(group)}
                      onClick={() => foldGroup(group)}
                    >
                      <span className="fold-mark">{foldedGroups.has(group) ? '▸' : '▾'}</span>
                      {group === 'themes' ? t('Themes') : t('Motifs')}
                    </button>
                    <div className="thematic-group-cell" style={{ gridColumn: `span ${spans.length}` }} />
                    <div className="thematic-group-cell tail" />
                    {foldedGroups.has(group)
                      ? null
                      : thematics[group].map((row) => (
                          <Fragment key={`${row.kind}-${row.ownerId}`}>
                            <button
                              type="button"
                              className={`row-head thematic-head ${row.kind}`}
                              title={row.name}
                              onClick={() => onOpenArc?.('theme')}
                            >
                              <span className="thematic-head-name">{row.name}</span>
                              {row.detail ? <span className="muted small">{row.detail}</span> : null}
                            </button>
                            <ThematicRow
                              row={row}
                              widths={widths}
                              spans={spans}
                              onPick={(index) => {
                                const first = beatsForUnit(file, spans[index]!.unit.id)[0];
                                if (first) onSelectBeat(first.id);
                                onOpenArc?.('theme');
                              }}
                            />
                            <div className="thematic-cell tail" />
                          </Fragment>
                        ))}
                  </Fragment>
                ),
              )}

              {/* Setups & payoffs: a row per promise, so how far apart this
                  payoff's setups are is a thing you can see (the spec's §6). */}
              {setupRows.map((row) => (
                <Fragment key={row.recordId}>
                  <button
                    type="button"
                    className="row-head setup-head"
                    title={`${row.title} — ${row.count}`}
                    onClick={() => onOpenArc?.('setup')}
                  >
                    <span className={`setup-light ${row.light}`} aria-hidden="true" />
                    <span className="setup-head-name">{row.title}</span>
                  </button>
                  <SetupRow
                    row={row}
                    widths={widths}
                    spans={spans}
                    onPick={(index) => {
                      const first = beatsForUnit(file, spans[index]!.unit.id)[0];
                      if (first) onSelectBeat(first.id);
                      onOpenArc?.('setup');
                    }}
                  />
                  <div className="setup-cell tail" />
                </Fragment>
              ))}
            </>
          )}

          {/* One track per track */}
          {/* Short form has one track, not a track per plot (§3): the first
              track carries every segment, and the rest are not drawn. */}
          {(shortForm ? tracks.slice(0, 1) : tracks).map((track, trackIndex) => (
            <TrackRow
              key={track.id}
              file={file}
              track={track}
              trackIndex={trackIndex}
              trackCount={tracks.length}
              spans={spans}
              noun={noun}
              shortForm={shortForm}
              rowsFor={(unitId) => sheet?.segments.find((segment) => segment.unitId === unitId)?.rows ?? []}
              selectedBeatId={onTrackBeatId}
              chosenBeatId={selectedBeatId ?? null}
              openSubs={openSubs}
              onToggleSub={toggleSub}
              selectedUnitId={selectedUnitId}
              laneAt={laneAt}
              chipsFor={chipsFor}
              beatWidth={beatWidth}
              chipWidth={chip}
              chipWidthFor={chipFor}
              {...(onBeatWidth ? { onBeatWidth } : {})}
              onSelectUnit={onSelectUnit}
              onSelectTrack={onSelectTrack}
              drag={drag}
              speakers={threads.speakers}
              colours={threads.colours}
              onSelectBeat={onSelectBeat}
              onOpenTrack={onOpenTrack}
              onOpenUnit={onOpenUnit}
              onOpenBeat={onOpenBeat}
              {...(onGoToOutline ? { onGoToOutline } : {})}
              {...(onGoToSculptor ? { onGoToSculptor } : {})}
              onUpdate={onUpdate}
              onDropUnit={dropUnitAt}
              onDropBeat={dropBeatAt}
              onDropBeatIntoNewUnit={dropBeatIntoNewUnit}
              onDropTrack={dropTrackAt}
              onTrackKeys={reorderKeys((direction) => moveTrackByKeyboard(track.id, direction))}
              unitKeys={(unitId) => reorderKeys((direction, shift) => moveUnitByKeyboard(unitId, track.id, direction, shift))}
              beatKeys={(beat) => reorderKeys((direction, shift) => moveBeatByKeyboard(beat, direction, shift))}
            />
          ))}

          {/* One playhead through both tracks: the board's clock, drawn as a
              line, so playing on the sheet moves the timeline (§5). */}
          {playheadAt === null ? null : (
            <div className="board-playhead" style={{ left: `${playheadAt}px` }} aria-hidden="true" />
          )}
        </div>
      </div>

      <footer className="timeline-toolbar">
        {/* In short form the work happens on the sheet: a segment and a row
            are made there, and there is nothing to track or to mark (§3). */}
        {shortForm ? null : (
          <>
            <button type="button" className="tool" onClick={onAddScene}>
              + {t(nounsFor(file.project.format).unit)}
            </button>
            <button type="button" className="tool" onClick={onAddBeat} disabled={!selectedUnitId}>
              + {t(nounsFor(file.project.format).sub)}
            </button>
            <button type="button" className="tool" onClick={onAddTrack}>
              + {t('Track')}
            </button>
            {/* Always "Marker": in prose the scene button already says Chapter,
                and what kind of marker this one is — act, chapter, part — is
                chosen on the marker itself (addendum 02 §11). A collection is
                the exception: its marker is a story, and a story starts on a
                section of its own at the end rather than on the selected one
                (addendum 22 §3). */}
            {isCollection(file.project.format) ? (
              <button
                type="button"
                className="tool"
                onClick={onAddStory}
                title={t('A new story at the end of the collection, on a section of its own.')}
              >
                + {t('Story')}
              </button>
            ) : (
              <button
                type="button"
                className="tool"
                onClick={onAddAct}
                disabled={!selectedUnitId}
                title={t('A point in the story: an act in a script, a chapter in a book. Starts a {kind} here.', {
                  kind: t(markerNoun(defaultMarkerKind(file.project.format)).toLowerCase()),
                })}
              >
                + {t('Marker')}
              </button>
            )}
          </>
        )}
        <TimelineZoom
          format={file.project.format}
          zoom={pixelsPerPage}
          spans={spans}
          across={across}
          perSecond={shortForm}
          onZoom={onZoom}
          {...(columnBoard
            ? { fitTo: (room: number) => fitColumnZoom(spans.length, room, beatWidth) }
            : shortForm
              ? {}
              : {
                  // Fit measured on the real blocks, chip floors and all (from Ken: no jumps).
                  fitTo: (room: number) => {
                    const counts = spans.map((span) => trackBeatsForUnit(file, span.unit.id, passages).length);
                    return fitZoomFor((zoom) => spans.reduce((sum, span, index) => sum + blockWidthAt(span, zoom, beatWidth, counts[index] ?? 0), 0), room);
                  },
                })}
          {...(shortForm
            ? // **Down is the board's height on a commercial** (from Ken, 15
              // November: *the down one doesn't do anything*). Its shots are a
              // fixed row, so the lane height changed nothing there; what a
              // producer wants taller is the picture.
              { lane: boardAsLane(boardHeight), onLane: (lane: number) => setBoardHeight(laneAsBoard(lane)) }
            : onLane
              ? { lane: laneAt, onLane }
              : {})}
        />
        <span className="toolbar-spacer" />
        {inspectorOpen === null ? null : (
          <button
            type="button"
            className={inspectorOpen ? 'tool active' : 'tool'}
            aria-pressed={inspectorOpen}
            title={t('Inspector (Ctrl/Cmd+Alt+I)')}
            onClick={onToggleInspector}
          >
            {t('Inspector')}
          </button>
        )}
      </footer>
    </section>
  );
}

// ---------------------------------------------------------------------------

function ActsRow({
  layout,
  widths,
  playheadUnitId,
  onUpdate,
  bandWords,
}: {
  /** A book's chapter word count, across the sections a band covers. */
  bandWords?(fromIndex: number, toIndex: number): number;
  layout: ReturnType<typeof storyLayout>;
  /** What each scene column is drawn at, so a band knows how wide it is. */
  widths: readonly number[];
  playheadUnitId: string | null;
  onUpdate: MasterTimelineProps['onUpdate'];
}) {
  const cells: React.ReactNode[] = [];
  const { spans, acts } = layout;
  let index = 0;
  while (index < spans.length) {
    const band = acts.find((candidate) => candidate.fromIndex === index);
    const span = spans[index]!;
    if (band) {
      const count = band.toIndex - band.fromIndex + 1;
      /**
       * **A band too narrow for its name shows its colour and nothing else**
       * (addendum 02 §4d). At the compressed end these drew one clipped
       * letter each — *T, L, L, T, S* — which reads as a fault rather than
       * as a map; the name is in the hover, where it is of use.
       */
      const across = widths.slice(band.fromIndex, band.toIndex + 1).reduce((total, one) => total + one, 0);
      const narrow = !beatsAreChips(across);
      cells.push(
        <div
          key={band.marker.id}
          className={`acts-cell band${narrow ? ' compressed' : ''}${span.unit.id === playheadUnitId ? ' playhead' : ''}`}
          style={{ gridColumn: `span ${count}` }}
          title={narrow ? band.marker.title || band.marker.kind : undefined}
        >
          <InlineText
            value={band.marker.title}
            placeholder={band.marker.kind}
            ariaLabel={t('Act title')}
            className="act-title"
            onCommit={(title) => onUpdate((current) => updateMarker(current, band.marker.id, { title }))}
          />
          {bandWords && !narrow ? (
            <span className="band-words muted" title={t('Words in this chapter')}>
              {t('{words} words', { words: bandWords(band.fromIndex, band.toIndex).toLocaleString() })}
            </span>
          ) : null}
          <button
            type="button"
            className="ghost danger"
            title={t('Remove marker')}
            onClick={() => onUpdate((current) => removeMarker(current, band.marker.id))}
          >
            ×
          </button>
        </div>,
      );
      index += count;
    } else {
      cells.push(<div key={span.unit.id} className={`acts-cell${span.unit.id === playheadUnitId ? ' playhead' : ''}`} />);
      index += 1;
    }
  }
  return <>{cells}</>;
}

/**
 * The links track: setups, payoffs and story links as curves from the scene
 * they start in to the scene they land in. One SVG spans every scene column
 * (`grid-column: span n`), so the x of a column is the running sum of the
 * widths the grid was given — the same numbers, no measuring.
 */
function LinksRow({
  arcs,
  widths,
  spans,
  onPick,
}: {
  arcs: TimelineArc[];
  widths: number[];
  spans: StorySpan[];
  /** The landing scene, where there is one, and what kind of thing the arc is. */
  onPick(index: number | null, kind: 'setup' | 'link', id?: string): void;
}) {
  if (spans.length === 0) return null;
  const total = widths.reduce((sum, width) => sum + width, 0);
  const starts: number[] = [];
  let x = 0;
  for (const width of widths) {
    starts.push(x);
    x += width;
  }
  const centre = (index: number) => starts[index]! + Math.min(widths[index]! / 2, 60);
  const baseline = LINKS_HEIGHT - 6;

  return (
    <div className="links-cell" style={{ gridColumn: `span ${spans.length}` }}>
      <svg width={total} height={LINKS_HEIGHT} viewBox={`0 0 ${total} ${LINKS_HEIGHT}`} role="list" aria-label={t('Setups, payoffs and links')}>
        {arcs.map((arc) => {
          const from = centre(arc.fromIndex);
          if (arc.toIndex === null) {
            // An unpaid setup reaches forward and stops in the air.
            const reach = Math.min(90, total - from - 4);
            return (
              <g key={arc.id} className="arc open" role="listitem" onClick={() => onPick(null, 'setup')}>
                <path d={`M ${from} ${baseline} Q ${from + reach / 2} ${baseline - 22} ${from + reach} ${baseline - 18}`} />
                <path className="arc-hit" d={`M ${from} ${baseline} Q ${from + reach / 2} ${baseline - 22} ${from + reach} ${baseline - 18}`} />
                <circle cx={from} cy={baseline} r={3} />
                <title>{arc.label}</title>
              </g>
            );
          }
          const to = centre(arc.toIndex);
          const lift = Math.min(LINKS_HEIGHT - 8, 14 + Math.abs(to - from) / 12);
          return (
            <g key={arc.id} className={`arc ${arc.kind}`} role="listitem" onClick={() => onPick(arc.toIndex as number, arc.kind === 'link' ? 'link' : 'setup', arc.id as string)}>
              <path d={`M ${from} ${baseline} C ${from} ${baseline - lift}, ${to} ${baseline - lift}, ${to} ${baseline}`} />
              {/* A wide, unseen edge to click: the curve itself is a hairline. */}
              <path className="arc-hit" d={`M ${from} ${baseline} C ${from} ${baseline - lift}, ${to} ${baseline - lift}, ${to} ${baseline}`} />
              <circle cx={from} cy={baseline} r={3} />
              <circle cx={to} cy={baseline} r={3} className="land" />
              <title>{arc.label}</title>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

// ---------------------------------------------------------------------------

interface TrackRowProps {
  onGoToOutline?(beatId: BeatId): void;
  onGoToSculptor?(beatId: BeatId): void;
  file: ProjectFile;
  track: Track;
  trackIndex: number;
  trackCount: number;
  spans: StorySpan[];
  noun: string;
  /**
   * Short form: the track is not a plotline, a unit is a segment and a segment
   * has no beats drawn in it (addendum 05 §3, §3a).
   */
  shortForm: boolean;
  /** The sheet's rows for a segment, so a shot is the same width in both tracks. */
  rowsFor(unitId: StructuralUnitId): AvRow[];
  selectedBeatId: BeatId | null;
  /** The beat chosen anywhere, a passage included, where `selectedBeatId` is its subsection. */
  chosenBeatId?: BeatId | null;
  /** Subsections folded out to their passages (from Ken, 6 December). */
  openSubs?: ReadonlySet<string>;
  onToggleSub?(beatId: string, open: boolean): void;
  selectedUnitId: string | null;
  laneAt: number;
  /** How wide the beats are drawn, and the drag that sets it (§4f). */
  beatWidth: number;
  /** The chip width at this zoom: `beatWidth` scaled, the same in every scene. */
  chipWidth: number;
  /** The width a scene's chips are drawn at: the whole scene, never less than `chipWidth`. */
  chipWidthFor(span: StorySpan): number;
  onBeatWidth?(width: number): void;
  /**
   * Whether a beat is drawn as a chip or as a tick (addendum 02 §4d). It is
   * the board's answer rather than each block's: a row where some scenes drew
   * chips and others drew ticks would be a row with two vocabularies on it.
   */
  chipsFor(span: StorySpan): boolean;
  onSelectUnit: MasterTimelineProps['onSelectUnit'];
  onSelectTrack: MasterTimelineProps['onSelectTrack'];
  drag: ReturnType<typeof useDragDrop>;
  speakers: Map<BeatId, string[]>;
  colours: Map<string, string>;
  onSelectBeat(beatId: BeatId): void;
  onOpenTrack(trackId: TrackId): void;
  onOpenUnit: MasterTimelineProps['onOpenUnit'];
  onOpenBeat: MasterTimelineProps['onOpenBeat'];
  onUpdate: MasterTimelineProps['onUpdate'];
  onDropUnit(toTrackId: TrackId, index: number): void;
  onDropBeat(toUnitId: StructuralUnitId, index: number): void;
  onDropBeatIntoNewUnit(toTrackId: TrackId, storyIndex: number): void;
  onDropTrack(index: number): void;
  onTrackKeys(event: React.KeyboardEvent): void;
  unitKeys(unitId: StructuralUnitId): (event: React.KeyboardEvent) => void;
  beatKeys(beat: Beat): (event: React.KeyboardEvent) => void;
}

function TrackRow({
  file,
  track,
  trackIndex,
  trackCount,
  spans,
  noun,
  shortForm,
  rowsFor,
  selectedBeatId,
  chosenBeatId = null,
  openSubs = new Set<string>(),
  onToggleSub,
  selectedUnitId,
  laneAt,
  chipsFor,
  beatWidth,
  chipWidth,
  chipWidthFor,
  onBeatWidth,
  onSelectUnit,
  onSelectTrack,
  drag,
  speakers,
  colours,
  onSelectBeat,
  onOpenTrack,
  onOpenUnit,
  onOpenBeat,
  onGoToOutline,
  onGoToSculptor,
  onUpdate,
  onDropUnit,
  onDropBeat,
  onDropBeatIntoNewUnit,
  onDropTrack,
  onTrackKeys,
  unitKeys,
  beatKeys,
}: TrackRowProps) {
  /**
   * **Removing asks first, and keeps the writing** (from Ken: *you can't just
   * simply erase it … it goes in the research section under archive … if you
   * accidentally hit the X button, it'll ask you, are you sure*). Nothing
   * written: it simply goes.
   */
  const removeWithAsk = (what: { unitId?: StructuralUnitId; beatId?: BeatId }, name: string) => {
    const remove = () => onUpdate((current) => (what.unitId ? archiveUnit(current, what.unitId) : what.beatId ? archiveBeat(current, what.beatId) : current));
    if (!hasWriting(file, what)) {
      remove();
      return;
    }
    void ask(t('Remove “{name}” and everything written in it?', { name }), {
      detail: t('It goes to Research ▸ Archive, where you can put it back.'),
      yes: t('Remove'),
      no: t('Cancel'),
    }).then((sure) => {
      if (sure) remove();
    });
  };
  /**
   * **Renamed where it stands** (from Ken, December 2026: *you should be able to
   * double click it and rename it. It's a simple function*): a double-click on
   * a scene's or a beat's name on the track edits the name in place. A
   * double-click beside the name still opens the scene or the beat, and the
   * right-click menu still has Open.
   */
  const [renaming, setRenaming] = useState<{ kind: 'unit' | 'beat'; id: string } | null>(null);
  const units = unitsForTrack(file, track.id);
  // §14 again: the rail below is full of a format's own nouns.
  const nouns = nounsFor(file.project.format);
  // And, on a book that numbers them, the numbers each card would print
  // (addendum 16 §15) — counted, so dragging a card across renumbers both.
  const numbers = structureNumbers(file);
  const passages = numbers.passages;
  /** The right-click on a scene or a beat (addendum 02 §6a): one menu for both, at the pointer. */
  const [menu, setMenu] = useState<{ x: number; y: number; label: string; entries: MenuEntry[] } | null>(null);
  const [askingRemove, setAskingRemove] = useState(false);
  /** The far end of a run picked with shift (§6b); the near end is the selection. */
  const [markedTo, setMarkedTo] = useState<BeatId | null>(null);
  const [markedUnitTo, setMarkedUnitTo] = useState<StructuralUnitId | null>(null);
  const removal = trackRemoval(file, track.id);
  const unitWord = t(nouns.unit).toLowerCase();
  const subWord = t(nouns.sub).toLowerCase();
  const subsWord = t(nouns.subPlural).toLowerCase();
  const unitsWord = t(nouns.unitPlural).toLowerCase();

  /**
   * **Words while the lane is tall enough to carry them** (§4e's
   * `laneCarriesWords`, written and never asked here). Below it the rows kept
   * their words at full size in a lane a few pixels tall, so the titles ran
   * over each other — Ken's *it starts to overlap the beats*. A lane too short
   * for words draws ticks, the answer a scene too narrow for them already
   * gets; the scene's own head is left alone, its width being what decides it.
   */
  const wordsFor = (span: StorySpan): boolean => chipsFor(span) && laneCarriesWords(laneAt);

  /**
   * **Dragging the beats wider** (§4f). The grip on a scene's beat column
   * sets one width for the board, live as it moves; it starts from the width
   * the column is actually drawn at, so a drag in a scene narrower than the
   * setting does not jump. A double-click goes back to the default.
   */
  const startBeatResize = (event: React.PointerEvent<HTMLLIElement>) => {
    if (!onBeatWidth) return;
    event.preventDefault();
    event.stopPropagation();
    const column = event.currentTarget.parentElement;
    const from = column?.getBoundingClientRect().width ?? beatWidth;
    const x0 = event.clientX;
    const grip = event.currentTarget;
    grip.setPointerCapture?.(event.pointerId);
    // The setting is the width at the board's starting zoom, so a drag made
    // zoomed out is scaled back up to it and the chip follows the pointer.
    // Read off the column as drawn, so the same holds on a book's board,
    // where the zoom sizes the column rather than scaling the chip.
    const scale = from > 0 ? from / clampBeatWidth(beatWidth) : chipWidth > 0 ? chipWidth / clampBeatWidth(beatWidth) : 1;
    const move = (moved: PointerEvent) => onBeatWidth(clampBeatWidth((from + moved.clientX - x0) / (scale || 1)));
    const done = () => {
      grip.removeEventListener('pointermove', move);
      grip.removeEventListener('pointerup', done);
      grip.removeEventListener('pointercancel', done);
    };
    grip.addEventListener('pointermove', move);
    grip.addEventListener('pointerup', done);
    grip.addEventListener('pointercancel', done);
  };
  /**
   * The run picked with shift (addendum 02 §6b, from Ken: *you should be able
   * to shift click several beats… and in this one it'll be merge*).
   *
   * It is held here rather than beside the project's own selection because it
   * is a **range from** that selection: one end is always the selected beat,
   * so an ordinary click clears it and the two can never disagree.
   */
  const markedRun = (unitId: StructuralUnitId): BeatId[] => {
    if (!markedTo || !selectedBeatId) return [];
    const order = beatsForUnit(file, unitId);
    const from = order.findIndex((one) => one.id === selectedBeatId);
    const to = order.findIndex((one) => one.id === markedTo);
    // Either end elsewhere means there is no run on this unit, which is what
    // keeps a stale mark from lighting up a scene the writer has left.
    if (from < 0 || to < 0) return [];
    return order.slice(Math.min(from, to), Math.max(from, to) + 1).map((one) => one.id);
  };
  /** The run where this beat is in it, and this beat alone where it is not. */
  const marked = (beat: Beat, unitId: StructuralUnitId): BeatId[] => {
    const run = markedRun(unitId);
    return run.includes(beat.id) ? run : [beat.id];
  };

  /**
   * The same gesture one level up (§6b, from Ken: *we need to be able to do
   * the same with sections… we need to be able to click the two sections and
   * re-merge them*).
   *
   * The far end is held here and the near end is the project's chosen unit, so
   * a plain click clears it exactly as a beat's does. The run is taken along
   * **this track** rather than along the story, because the story order runs
   * across the tracks and a run picked through a subplot would offer to join
   * scenes that are not neighbours on the screen.
   */
  const unitsHere = (): StructuralUnit[] => unitsInStoryOrder(file).filter((one) => one.trackId === track.id);
  const markedUnits = (): StructuralUnitId[] => {
    if (!markedUnitTo || !selectedUnitId) return [];
    const order = unitsHere();
    const from = order.findIndex((one) => one.id === selectedUnitId);
    const to = order.findIndex((one) => one.id === markedUnitTo);
    if (from < 0 || to < 0) return [];
    return order.slice(Math.min(from, to), Math.max(from, to) + 1).map((one) => one.id);
  };
  const unitRunFor = (unitId: StructuralUnitId): StructuralUnitId[] => {
    const run = markedUnits();
    return run.includes(unitId) ? run : [unitId];
  };

  /** Go to where this is in the Outliner and the Sculptor; greyed where it is in neither yet. */
  const goEntries = (beatId: BeatId): MenuEntry[] => [
    ...(onGoToOutline
      ? [
          {
            label: t('Go to the Outliner'),
            disabled: outlineRowForBeat(file, beatId) ? null : t('Not in the outline yet'),
            onPick: () => onGoToOutline(beatId),
          },
        ]
      : []),
    ...(onGoToSculptor
      ? [
          {
            label: t('Go to the Sculptor'),
            disabled: sculptorNodeForBeat(file, beatId) ? null : t('Not in the Sculptor yet'),
            onPick: () => onGoToSculptor(beatId),
          },
        ]
      : []),
  ];
  const beatMenu = (unitId: StructuralUnitId, beat: Beat, index: number): MenuEntry[] => {
    const run = marked(beat, unitId);
    const offer = beatsJoin(file, run, subWord, t(nouns.subPlural).toLowerCase());
    return [
      ...(onOpenBeat ? [{ label: t('Open the {thing}', { thing: subWord }), onPick: () => onOpenBeat(beat.id) }] : []),
      ...goEntries(beat.id),
      'rule' as const,
      {
        label: t('Split the {unit} before this {sub}', { unit: unitWord, sub: subWord }),
        disabled: index === 0 ? t('It is the first {subWord} of the {unitWord} already', { subWord, unitWord }) : null,
        onPick: () => onUpdate((current) => splitUnit(current, unitId, beat.id).file),
      },
      { label: t('Carry it into a new {thing}', { thing: unitWord }), onPick: () => onUpdate((current) => beatIntoNewUnit(current, beat.id).file) },
      // Joining what is marked. Greyed with the reason rather than absent: the
      // writer has just picked something, and *why not* is what they need.
      {
        label: offer.may ? t('Merge {count} {things}', { count: run.length, things: subsWord }) : t('Merge {things}', { things: subsWord }),
        disabled: offer.may ? null : offer.why,
        note: offer.may ? offer.says : null,
        onPick: () =>
          onUpdate((current) => {
            const joined = joinBeats(current, run);
            return typeof joined === 'string' ? current : joined;
          }),
      },
      'rule',
      { label: t('Remove the {thing}', { thing: subWord }), danger: true, onPick: () => void removeWithAsk({ beatId: beat.id }, beat.title || subWord) },
    ];
  };
  const unitMenu = (unitId: StructuralUnitId, collapsed: boolean): MenuEntry[] => {
    // The one before it in the story, which is what *join these* means at this
    // level: a section absorbed into the section above it (§6b, from Ken:
    // *in the subsections, you should be able to either join those*).
    const order = unitsHere();
    const at = order.findIndex((one) => one.id === unitId);
    const before = at > 0 ? order[at - 1]! : null;
    // What was picked with shift, or — where nothing was — this one and the
    // one before it, which is what *join this in* means with a single click.
    const run = unitRunFor(unitId);
    const pair = run.length > 1 ? run : before ? [before.id, unitId] : [];
    const offer =
      pair.length > 1
        ? unitsJoin(file, pair, unitWord, t(nouns.unitPlural).toLowerCase())
        : { may: false as const, why: t('It is the first {unitWord} on the track.', { unitWord }) };
    return [
      ...(onOpenUnit ? [{ label: t('Open the {thing}', { thing: unitWord }), onPick: () => onOpenUnit(unitId) }] : []),
      ...(beatsForUnit(file, unitId)[0] ? [...goEntries(beatsForUnit(file, unitId)[0]!.id), 'rule' as const] : []),
      { label: t('Add a {thing}', { thing: subWord }), onPick: () => onUpdate((current) => addBeat(current, { unitId, title: t('New {thing}', { thing: subWord }) }).file) },
      { label: collapsed ? t('Expand') : t('Collapse'), onPick: () => onUpdate((current) => updateUnit(current, unitId, { collapsed: !collapsed })) },
      {
        label: run.length > 1 ? t('Merge {count} {things}', { count: run.length, things: unitsWord }) : t('Join it into the {thing} before', { thing: unitWord }),
        disabled: offer.may ? null : offer.why,
        note: offer.may ? offer.says : null,
        onPick: () =>
          onUpdate((current) => {
            const joined = pair.length > 1 ? joinUnits(current, pair) : current;
            return typeof joined === 'string' ? current : joined;
          }),
      },
      'rule',
      { label: t('Remove the {unit} and its {subs}', { unit: unitWord, subs: subsWord }), danger: true, onPick: () => void removeWithAsk({ unitId }, file.units.find((one) => one.id === unitId)?.title || unitWord) },
    ];
  };
  const openMenu = (event: React.MouseEvent, label: string, entries: MenuEntry[]) => {
    event.preventDefault();
    event.stopPropagation();
    setMenu({ x: event.clientX, y: event.clientY, label, entries });
  };
  const takingBeat = drag.payload?.kind === 'beat';
  const unitDragOver = (event: React.DragEvent, overId: string, orientation: 'horizontal' | 'vertical' = 'horizontal') => {
    if (drag.payload?.kind !== 'unit') return false;
    event.preventDefault();
    event.stopPropagation();
    drag.hover(overId, edgeFor(event, orientation));
    return true;
  };
  const dropWithEdge = (event: React.DragEvent, storyPosition: number) => {
    if (drag.payload?.kind !== 'unit') return;
    event.preventDefault();
    event.stopPropagation();
    const edge: DropEdge = edgeFor(event, 'horizontal');
    onDropUnit(track.id, indexForDrop(storyPosition, edge));
  };

  return (
    <>
      <header
        className={`row-head track-head${track.collapsed ? ' collapsed' : ''}${dropClass(drag.dropTarget, track.id)}`}
        style={{ borderLeftColor: track.color }}
        draggable
        // Clicking anywhere in the header makes this the track a new scene
        // lands in, so "add a chapter" means "here" rather than "somewhere".
        onClick={() => onSelectTrack?.(track.id)}
        onDragStart={(event) => drag.begin({ kind: 'track', id: track.id }, event)}
        onDragEnd={drag.end}
        onDragOver={(event) => {
          if (drag.payload?.kind !== 'track') return;
          event.preventDefault();
          drag.hover(track.id, edgeFor(event));
        }}
        onDragLeave={() => drag.clearHover(track.id)}
        onDrop={(event) => {
          event.preventDefault();
          onDropTrack(indexForDrop(trackIndex, edgeFor(event)));
        }}
      >
        <button
          type="button"
          className="ghost grip"
          aria-label={t('Reorder track {name}. Alt with up or down arrow.', { name: track.name })}
          title={t('Alt+↑/↓ to reorder this track')}
          onKeyDown={onTrackKeys}
        >
          ⠿
        </button>
        <button
          type="button"
          className="ghost twisty"
          aria-expanded={!track.collapsed}
          aria-label={track.collapsed ? `Expand ${track.name}` : `Collapse ${track.name}`}
          onClick={() => onUpdate((current) => updateTrack(current, track.id, { collapsed: !track.collapsed }))}
        >
          {track.collapsed ? '▸' : '▾'}
        </button>
        {/* The track's code, the way an editor labels V1, V2: click it to
            open the plot's summary and arc. Short form has no plot to open —
            the one track is the board, and it is not a plotline (§3). */}
        {shortForm ? (
          <span className="track-name muted">{t('Segments')}</span>
        ) : (
          <>
            <button
              type="button"
              className="track-code"
              style={{ borderColor: track.color, color: track.color }}
              title={t('Open {name}: summary and arc', { name: track.name })}
              aria-label={t('Open plot {name}', { name: track.name })}
              onClick={() => onOpenTrack(track.id)}
            >
              P{trackIndex + 1}
            </button>
            <InlineText
              value={track.name}
              ariaLabel="Track name"
              className="track-name"
              onCommit={(name) => onUpdate((current) => updateTrack(current, track.id, { name: name || t('Track') }))}
            />
          </>
        )}
        <span className="count muted">{units.length}</span>
        {/* It **asks** now (addendum 24 §5e). It used to delete the plot and
            every scene on it on one click, with the whole warning in a
            `title`, which is the most destructive control in the product
            behaving like the least. The question is the domain's, so this and
            the Research list cannot promise different things. */}
        {trackCount > 1 && !shortForm ? (
          <button
            type="button"
            className="ghost danger"
            aria-label={t('Delete plot {name}', { name: track.name })}
            title={t('Delete {name}', { name: track.name })}
            onClick={(event) => {
              event.stopPropagation();
              setAskingRemove(true);
            }}
          >
            ×
          </button>
        ) : null}
        {askingRemove ? (
          <div className="row-ask track-ask" onClick={(event) => event.stopPropagation()}>
            <span className="muted small">{removal.sentence}</span>
            <span className="row-ask-buttons">
              {removal.sceneCount > 0 && removal.moveTo ? (
                <>
                  <button
                    type="button"
                    className="small"
                    onClick={() => {
                      onUpdate((current) => dissolveTrack(current, track.id));
                      setAskingRemove(false);
                    }}
                  >
                    {t('Move them')}
                  </button>
                  <button
                    type="button"
                    className="ghost small danger"
                    onClick={() => {
                      // The writing is kept in Research's Archive, to be put back (from Ken).
                      onUpdate((current) => archiveTrack(current, track.id));
                      setAskingRemove(false);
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
                    setAskingRemove(false);
                  }}
                >
                  {t('Delete')}
                </button>
              )}
              <button type="button" className="ghost small" onClick={() => setAskingRemove(false)}>
                {t('Keep')}
              </button>
            </span>
          </div>
        ) : null}
      </header>

      {spans.map((span) => {
        const unit = span.unit;
        const atPlayhead = unit.id === selectedUnitId ? ' playhead' : '';
        if (!shortForm && unit.trackId !== track.id) {
          // Another track's scene occupies this story position; the empty
          // slot is where a scene can be dropped to take that position here.
          return (
            <div
              key={unit.id}
              className={`slot${atPlayhead}${takingBeat ? ' takes-beat' : ''}${dropClass(drag.dropTarget, `${track.id}:${unit.id}`)}`}
              onDragOver={(event) => {
                if (takingBeat) {
                  event.preventDefault();
                  event.stopPropagation();
                  drag.hover(`${track.id}:${unit.id}`, 'before');
                  return;
                }
                unitDragOver(event, `${track.id}:${unit.id}`);
              }}
              onDragLeave={() => drag.clearHover(`${track.id}:${unit.id}`)}
              onDrop={(event) => {
                if (takingBeat) {
                  event.preventDefault();
                  event.stopPropagation();
                  onDropBeatIntoNewUnit(track.id, span.index);
                  return;
                }
                dropWithEdge(event, span.index);
              }}
            >
              {takingBeat ? <span className="slot-hint">+ {unitWord}</span> : null}
            </div>
          );
        }
        // Subsections only: a book's passages run on inside them, off the track (from Ken, 15 November).
        const beats = trackBeatsForUnit(file, unit.id, passages);
        const collapsed = unit.collapsed || track.collapsed;
        const off = unit.inScript ? '' : ' off';
        const chosen = unit.id === selectedUnitId ? ' selected' : '';
        return (
          <article
            key={unit.id}
            className={`block${chipsFor(span) ? '' : ' compressed'}${collapsed ? ' collapsed' : ''}${atPlayhead}${chosen}${off}${
              markedUnits().includes(unit.id) ? ' marked' : ''
            }${dropClass(drag.dropTarget, unit.id)}`}
            style={{ borderTopColor: track.color }}
            data-unit-block={unit.id}
            title={unit.inScript ? undefined : t('Switched off: not in the script')}
            onDragOver={(event) => unitDragOver(event, unit.id)}
            onDragLeave={() => drag.clearHover(unit.id)}
            onDrop={(event) => dropWithEdge(event, span.index)}
          >
            {/* One click selects it — highlighted, and the thing a new beat
                goes into. Two opens it, the way a clip opens in an editor. */}
            <header
              className="block-head"
              draggable
              /**
               * **What this is, and then how to click it** (addendum 02 §4d,
               * from Ken: *if it's too compressed to see it, if you hover
               * over it, it will give you that chapter heading*).
               *
               * It said how to click and nothing about what it was, which is
               * of no use at all on a compressed board — where the name is
               * two pixels wide and the hover is the only way to read it.
               * One tooltip, the chapter first (§4c's *one hover, one
               * answer*).
               */
              title={describeSpanAt(
                file,
                unit.id as string,
                onOpenUnit ? t('Click to select, double-click to open') : undefined,
              )}
              onClick={(event) => {
                if (event.shiftKey && selectedUnitId && selectedUnitId !== unit.id) {
                  setMarkedUnitTo(unit.id);
                  return;
                }
                setMarkedUnitTo(null);
                onSelectUnit?.(unit.id, track.id);
                const first = beats[0];
                if (first) onSelectBeat(first.id);
              }}
              onDoubleClick={() => onOpenUnit?.(unit.id)}
              onContextMenu={(event) => {
                // A right-click inside the run leaves it alone, as a beat's does.
                if (!unitRunFor(unit.id).includes(unit.id) || markedUnits().length === 0) {
                  if (!markedUnits().includes(unit.id)) {
                    setMarkedUnitTo(null);
                    onSelectUnit?.(unit.id, track.id);
                  }
                }
                openMenu(event, t('What to do with this {unitWord}', { unitWord }), unitMenu(unit.id, Boolean(collapsed)));
              }}
              onDragStart={(event) => {
                event.stopPropagation();
                drag.begin({ kind: 'unit', id: unit.id, fromTrackId: track.id }, event);
              }}
              onDragEnd={drag.end}
            >
              <button
                type="button"
                className="ghost grip"
                aria-label={t('Reorder {name}. Alt with up or down arrow moves it in the story; add shift to move it between tracks.', { name: unit.title || t('Untitled {thing}', { thing: t(unit.kind) }) })}
                title={t('Alt+↑/↓ earlier or later · Alt+Shift+↑/↓ between tracks')}
                onKeyDown={unitKeys(unit.id)}
                onClick={(event) => event.stopPropagation()}
              >
                ⠿
              </button>
              <button
                type="button"
                className="ghost twisty"
                aria-expanded={!collapsed}
                aria-label={
                  collapsed
                    ? `Expand ${unit.title || nouns.unit.toLowerCase()}`
                    : `Collapse ${unit.title || nouns.unit.toLowerCase()}`
                }
                onClick={(event) => {
                  event.stopPropagation();
                  onUpdate((current) => updateUnit(current, unit.id, { collapsed: !unit.collapsed }));
                }}
              >
                {collapsed ? '▸' : '▾'}
              </button>
              {/* A commercial's parts are segments, numbered where they fall
                  and named beside the number (addendum 05 §3a). */}
              <span className="block-label">
                {shortForm
                  ? `Segment ${spans.findIndex((span) => span.unit.id === unit.id) + 1}`
                  : numbers.units.get(unit.id as string) || unit.sequenceLabel}
              </span>
              {renaming?.kind === 'unit' && renaming.id === (unit.id as string) ? (
                <TrackRename
                  value={unit.title}
                  placeholder={t('Untitled {thing}', { thing: t(nouns.unit).toLowerCase() })}
                  ariaLabel={t('{thing} name', { thing: t(nouns.unit) })}
                  onCommit={(title) => onUpdate((current) => updateUnit(current, unit.id, { title }))}
                  onDone={() => setRenaming(null)}
                />
              ) : (
                <span
                  className="block-title"
                  title={t('Double-click to rename')}
                  onDoubleClick={(event) => {
                    event.stopPropagation();
                    setRenaming({ kind: 'unit', id: unit.id as string });
                  }}
                >
                  {shortForm
                    ? unit.title
                      ? `— ${unit.title}`
                      : ''
                    : unit.title || t('Untitled {thing}', { thing: t(nouns.unit).toLowerCase() })}
                </span>
              )}
              <button
                type="button"
                className="ghost danger block-remove"
                title={t('Remove this {unit} and its {subs}', { unit: t(nouns.unit).toLowerCase(), subs: t(nouns.subPlural).toLowerCase() })}
                onClick={(event) => {
                  event.stopPropagation();
                  void removeWithAsk({ unitId: unit.id }, unit.title || t(nouns.unit).toLowerCase());
                }}
              >
                ×
              </button>
            </header>

            {/* A segment has no beats drawn in it: what is drawn is the
                dialogue, stretched along the time it takes (addendum 05
                §3a). That is the thing being timed. */}
            {shortForm ? (
              collapsed ? null : (
                <SegmentDialogue
                  rows={rowsFor(unit.id)}
                  selectedBeatId={selectedBeatId}
                  onSelectBeat={onSelectBeat}
                  onOpenBeat={onOpenBeat}
                />
              )
            ) : collapsed ? null : (
              <ul
                className={wordsFor(span) ? 'block-beats' : 'block-beats ticks'}
                /* `--beat-cols` caps how wide the chips may run (§4d): a block
                   scales with its pages because that is the axis, and a chip
                   is a chip — measured at the top of the slider a single beat
                   was 2,089 pixels across. */
                style={
                  {
                    // One column, as tall as the beats in it (§4e), as wide
                    // as the writer has dragged it and never wider than the
                    // scene (§4f).
                    '--beat-h': `${laneAt}px`,
                    '--beat-w': `${chipWidthFor(span)}px`,
                  } as React.CSSProperties
                }
                onDragOver={(event) => {
                  if (drag.payload?.kind !== 'beat') return;
                  event.preventDefault();
                  event.stopPropagation();
                }}
                onDrop={(event) => {
                  if (drag.payload?.kind !== 'beat') return;
                  event.preventDefault();
                  event.stopPropagation();
                  onDropBeat(unit.id, beats.length);
                }}
              >
                {beats.map((beat, beatIndex) => {
                  const under = passagesOf(file, beat.id, passages);
                  const unfolded = under.length > 0 && openSubs.has(beat.id as string);
                  return (
                  <Fragment key={beat.id}>
                  <li
                    className={dropClass(drag.dropTarget, beat.id).trim()}
                    draggable
                    onDragStart={(event) => {
                      event.stopPropagation();
                      drag.begin({ kind: 'beat', id: beat.id, fromUnitId: unit.id }, event);
                    }}
                    onDragEnd={drag.end}
                    onDragOver={(event) => {
                      if (drag.payload?.kind !== 'beat') return;
                      event.preventDefault();
                      event.stopPropagation();
                      drag.hover(beat.id, edgeFor(event));
                    }}
                    onDragLeave={() => drag.clearHover(beat.id)}
                    onDrop={(event) => {
                      if (drag.payload?.kind !== 'beat') return;
                      event.preventDefault();
                      event.stopPropagation();
                      onDropBeat(unit.id, indexForDrop(beatIndex, edgeFor(event)));
                    }}
                    onContextMenu={(event) => {
                      // A right-click inside the marked run leaves it alone —
                      // collapsing it to one would throw away what the writer
                      // just picked, which is the thing they are about to act
                      // on. Outside it, it chooses this beat as any click does.
                      if (!marked(beat, unit.id).includes(beat.id)) {
                        setMarkedTo(null);
                        onSelectBeat(beat.id);
                      }
                      openMenu(event, t('What to do with this {subWord}', { subWord }), beatMenu(unit.id, beat, beatIndex));
                    }}
                  >
                    {under.length > 0 ? (
                      <button
                        type="button"
                        className="ghost passage-fold"
                        aria-expanded={unfolded}
                        aria-label={
                          unfolded
                            ? t('Fold away the passages of {title}', { title: beat.title || t('this subsection') })
                            : t('Show the {count} passages of {title}', { count: under.length, title: beat.title || t('this subsection') })
                        }
                        title={unfolded ? t('Fold the passages away') : t('Show the passages written under this subsection')}
                        onClick={(event) => {
                          event.stopPropagation();
                          onToggleSub?.(beat.id as string, !unfolded);
                        }}
                      >
                        {unfolded ? '▾' : '▸'}
                        <span className="passage-count">{under.length}</span>
                      </button>
                    ) : null}
                    {renaming?.kind === 'beat' && renaming.id === (beat.id as string) ? (
                      <TrackRename
                        value={beat.title}
                        placeholder={t('Untitled {thing}', { thing: t(nouns.sub).toLowerCase() })}
                        ariaLabel={t('{thing} name', { thing: t(nouns.sub) })}
                        className="beat-row renaming"
                        onCommit={(title) => onUpdate((current) => updateBeat(current, beat.id, { title }))}
                        onDone={() => setRenaming(null)}
                      />
                    ) : (
                    <button
                      type="button"
                      className={`beat-row${beat.id === selectedBeatId ? ' selected' : ''}${
                        markedRun(unit.id).includes(beat.id) ? ' marked' : ''
                      }${beat.color ? ' coloured' : ''}${beat.inScript ? '' : ' off'}`}
                      style={beat.color ? ({ '--beat-colour': beat.color } as React.CSSProperties) : undefined}
                      aria-current={beat.id === selectedBeatId ? 'true' : undefined}
                      /* What is in it is the hover's (§4c); the native title
                         is left to say what the keys do, which a card about
                         the writing has no business carrying. */
                      /* **One hover, one answer.** The native `title` used to
                         say the status and the keys; left beside the card it
                         would be a second tooltip over the same row, so the
                         keys moved into the card and this carries nothing. */
                      data-beat={beat.id}
                      data-keys={t('Double-click to open · Alt+↑/↓ to reorder · Alt+Shift+↑/↓ to move between {nouns}', { nouns: noun + 's' })}
                      onClick={(event) => {
                        // Shift takes the run from the one already chosen to
                        // this one; an ordinary click is one beat and clears
                        // the run, so what is marked is never a surprise.
                        if (event.shiftKey && selectedBeatId && selectedBeatId !== beat.id) setMarkedTo(beat.id);
                        else {
                          setMarkedTo(null);
                          onSelectBeat(beat.id);
                        }
                      }}
                      onDoubleClick={() => onOpenBeat?.(beat.id)}
                      onKeyDown={beatKeys(beat)}
                    >
                      <span className={`glyph status-${beat.status}`} aria-hidden="true">
                        {STATUS_GLYPH[beat.status]}
                      </span>
                      {/* The internal beat title is an authoring reference only (§5.3). */}
                      <span
                        className={isSectionText(file, beat) && !beat.title.trim() ? 'beat-row-title section-text' : 'beat-row-title'}
                        onDoubleClick={(event) => {
                          event.stopPropagation();
                          setRenaming({ kind: 'beat', id: beat.id as string });
                        }}
                      >
                        {/* A book's section text is the section's own words, under its heading (from Ken, 21 November). */}
                        {/* Its own name always (from Ken, 21 November), the number only where its heading prints. */}
                        {isSectionText(file, beat) && !beat.title.trim()
                          ? t('Section text')
                          : numberedTitle(numbers.subs.get(beat.id as string) ?? '', beat.title, t('Untitled {thing}', { thing: t(nouns.sub).toLowerCase() }))}
                      </span>
                      {/* Who speaks in the beat, as the cast's colours (addendum 02 §6). */}
                      <span className="cast" aria-hidden="true">
                        {(speakers.get(beat.id) ?? []).slice(0, 3).map((name) => (
                          <span key={name} className="cast-dot" style={{ background: colours.get(name) }} title={name} />
                        ))}
                      </span>
                    </button>
                    )}
                    <button
                      type="button"
                      className="ghost danger beat-remove"
                      title={t('Remove {thing}', { thing: t(nouns.sub).toLowerCase() })}
                      onClick={() => void removeWithAsk({ beatId: beat.id }, beat.title || t(nouns.sub).toLowerCase())}
                    >
                      ×
                    </button>
                  </li>
                  {unfolded
                    ? (() => {
                        // Each level folds on its own, as in the outline: a passage shows
                        // when every passage above it is open too.
                        const parentOf = new Map(under.map((one) => [one.id as string, parentPassage(file, one.id)]));
                        const hasChildren = new Set([...parentOf.values()].filter((one): one is string => one !== null));
                        const shown = (id: string): boolean => {
                          for (let at = parentOf.get(id) ?? null; at; at = parentOf.get(at) ?? null) {
                            if (!openSubs.has(at)) return false;
                          }
                          return true;
                        };
                        return under
                          .filter((passage) => shown(passage.id as string))
                          .map((passage) => {
                            const open = openSubs.has(passage.id as string);
                            const inner = hasChildren.has(passage.id as string);
                            return (
                              <li key={passage.id} className="passage-chip" style={{ paddingLeft: 14 + passageDepth(file, passage.id) * 12 }}>
                                {inner ? (
                                  <button
                                    type="button"
                                    className="ghost passage-fold"
                                    aria-expanded={open}
                                    aria-label={open ? t('Fold away what is under {title}', { title: passage.title || t('this passage') }) : t('Show what is under {title}', { title: passage.title || t('this passage') })}
                                    onClick={(event) => {
                                      event.stopPropagation();
                                      onToggleSub?.(passage.id as string, !open);
                                    }}
                                  >
                                    {open ? '▾' : '▸'}
                                  </button>
                                ) : (
                                  <span className="passage-fold-space" aria-hidden="true" />
                                )}
                                <button
                                  type="button"
                                  className={`beat-row passage${passage.id === chosenBeatId ? ' selected' : ''}${passage.inScript ? '' : ' off'}`}
                                  aria-current={passage.id === chosenBeatId ? 'true' : undefined}
                                  data-beat={passage.id}
                                  title={t('A passage of {title}: printed under it with its name in bold and no number. Double-click to write it.', { title: beat.title || t('this subsection') })}
                                  onClick={() => onSelectBeat(passage.id)}
                                  onDoubleClick={() => onOpenBeat?.(passage.id)}
                                >
                                  <span className={`glyph status-${passage.status}`} aria-hidden="true">
                                    {STATUS_GLYPH[passage.status]}
                                  </span>
                                  <span className="beat-row-title">{passage.title.trim() || t('Untitled passage')}</span>
                                </button>
                              </li>
                            );
                          });
                      })()
                    : null}
                  </Fragment>
                  );
                })}
                {onBeatWidth && wordsFor(span) ? (
                  <li
                    className="beat-resize"
                    role="separator"
                    aria-orientation="vertical"
                    aria-label={t('Width of the {things}', { things: t(nouns.subPlural).toLowerCase() })}
                    title={t('Drag to make the {things} wider or narrower · double-click for the usual width', { things: t(nouns.subPlural).toLowerCase() })}
                    onPointerDown={startBeatResize}
                    onDoubleClick={(event) => {
                      event.stopPropagation();
                      onBeatWidth(BEAT_CHIP_MAX);
                    }}
                  />
                ) : null}
                {isInstructional(file.project.format) && !beats.some((one) => isSectionText(file, one)) ? (
                  <li className="block-add">
                    <button
                      type="button"
                      className="ghost"
                      title={t('Write straight under the section\'s heading, with no subsection')}
                      onClick={() => {
                        const made = writeSectionText(file, unit.id);
                        onUpdate((current) => (current === file ? made.file : writeSectionText(current, unit.id).file));
                        onOpenBeat?.(made.beatId);
                      }}
                    >
                      + section text
                    </button>
                  </li>
                ) : null}
                <li className="block-add">
                  <button
                    type="button"
                    className="ghost"
                    title={t('Add {thing}', { thing: t(nouns.sub).toLowerCase() })}
                    onClick={() => onUpdate((current) => addBeat(current, { unitId: unit.id, title: `New ${nouns.sub.toLowerCase()}` }).file)}
                  >
                    + {t(nouns.sub).toLowerCase()}
                  </button>
                </li>
              </ul>
            )}
          </article>
        );
      })}

      {/* Dropping past the last scene appends to the story, in this track. */}
      <div
        className={`slot tail${takingBeat ? ' takes-beat' : ''}${dropClass(drag.dropTarget, `${track.id}:tail`)}`}
        onDragOver={(event) => {
          if (drag.payload?.kind !== 'unit' && !takingBeat) return;
          event.preventDefault();
          drag.hover(`${track.id}:tail`, 'after');
        }}
        onDragLeave={() => drag.clearHover(`${track.id}:tail`)}
        onDrop={(event) => {
          if (takingBeat) {
            event.preventDefault();
            onDropBeatIntoNewUnit(track.id, spans.length);
            return;
          }
          if (drag.payload?.kind !== 'unit') return;
          event.preventDefault();
          onDropUnit(track.id, spans.length);
        }}
      >
        {takingBeat && !shortForm ? <span className="slot-hint">+ new {unitWord}</span> : null}
      </div>
      {menu ? <ContextMenu x={menu.x} y={menu.y} label={menu.label} entries={menu.entries} onClose={() => setMenu(null)} /> : null}
    </>
  );
}


/**
 * A segment's dialogue, laid along the time it takes (addendum 05 §3a).
 *
 * The short-form timeline draws no beats: a commercial is not built out of
 * cards, it is built out of seconds. Each row takes the width of its own
 * duration, so the strip under a segment *is* the read — long lines look
 * long, and a row nobody has timed takes an even share until somebody says.
 */
/**
 * A segment's dialogue, stretched along the time it takes (addendum 05 §3a).
 *
 * Read off the sheet's own rows rather than off the beats, so a shot is the
 * same width here as its frame is in the strip above it — head, line, tail
 * and clip all counted the once, in one place (§4, §4b).
 */
function SegmentDialogue({
  rows,
  selectedBeatId,
  onSelectBeat,
  onOpenBeat,
}: {
  rows: AvRow[];
  selectedBeatId: BeatId | null;
  onSelectBeat(beatId: BeatId): void;
  onOpenBeat: MasterTimelineProps['onOpenBeat'];
}) {
  if (rows.length === 0) return <p className="segment-empty muted">{t('No rows yet.')}</p>;
  return (
    <div className="segment-dialogue" role="list">
      {rows.map((row) => {
        const said = row.audio.split('\n').filter((line) => line.trim().length > 0).join(' ');
        return (
          <button
            type="button"
            role="listitem"
            key={row.beatId}
            className={`segment-line${row.beatId === selectedBeatId ? ' selected' : ''}`}
            style={{ flexGrow: Math.max(1, row.seconds) }}
            title={said || t('Nothing said yet')}
            aria-label={`${formatRt(row.seconds)} — ${said || 'nothing said yet'}`}
            onClick={() => onSelectBeat(row.beatId)}
            onDoubleClick={() => onOpenBeat?.(row.beatId)}
          >
            <span className="segment-said">{said || '—'}</span>
            <span className="segment-rt muted">{formatRt(row.seconds)}</span>
          </button>
        );
      })}
    </div>
  );
}


/**
 * One segment's frames, in order, along the width it runs (addendum 05 §3a).
 *
 * The storyboard is the track above the timeline, the way an edit suite puts
 * the picture over the time. A shot with no frame yet keeps its place — the
 * gap in the strip is the shot that has not been drawn, which is a thing
 * worth seeing.
 */
function FrameStrip({ rows, onSelectBeat }: { rows: AvRow[]; onSelectBeat(beatId: BeatId): void }) {
  return (
    <div className="board-cell">
      {rows.map((row) => (
        <button
          type="button"
          key={row.beatId}
          className={row.frame ? 'board-frame' : 'board-frame empty'}
          // Each frame at the width of the time it holds, so running an eye
          // along the strip is looking at the cut (addendum 05 §3a).
          style={{ flexGrow: Math.max(1, row.seconds) }}
          title={row.frame ? row.frame.name || (row.moving ? t('A clip') : t('A frame')) : t('No frame yet')}
          aria-label={
            row.frame
              ? row.moving
                ? t('Clip: {name}', { name: row.frame.name || t('untitled') })
                : t('Frame: {name}', { name: row.frame.name || t('untitled') })
              : t('A shot with no frame yet')
          }
          onClick={() => onSelectBeat(row.beatId)}
        >
          {row.frame ? (
            row.moving ? (
              <video src={row.frame.data} muted playsInline preload="metadata" />
            ) : (
              <img src={row.frame.data} alt="" />
            )
          ) : null}
        </button>
      ))}
    </div>
  );
}

/**
 * One payoff's row on the timeline (the Setups & Payoffs spec §6).
 *
 * Setups are rings and the payoff is a filled diamond, joined by a rule that
 * runs from the first setup to the payoff — so *how far apart they are* and
 * *where it lands* are the two things the row says at a glance, which is what
 * §6 asks of it.
 *
 * **A setup that falls after the payoff is drawn where it is, in the colour of
 * something that does not count.** Hiding it would make the row agree with the
 * count and lie about the script.
 */
function SetupRow({
  row,
  widths,
  spans,
  onPick,
}: {
  row: SetupTrackRow;
  widths: number[];
  spans: StorySpan[];
  onPick(index: number): void;
}) {
  if (spans.length === 0) return null;
  const total = widths.reduce((sum, width) => sum + width, 0);
  const starts: number[] = [];
  let x = 0;
  for (const width of widths) {
    starts.push(x);
    x += width;
  }
  const centre = (index: number) => starts[index]! + Math.min(widths[index]! / 2, 60);
  const mid = SETUP_HEIGHT / 2;
  const placed = row.marks.filter((mark) => mark.unitIndex < widths.length);
  const from = placed.length > 0 ? centre(placed[0]!.unitIndex) : 0;
  const to = placed.length > 0 ? centre(placed[placed.length - 1]!.unitIndex) : 0;

  return (
    <div className="setup-cell" style={{ gridColumn: `span ${spans.length}` }}>
      <svg
        width={total}
        height={SETUP_HEIGHT}
        viewBox={`0 0 ${total} ${SETUP_HEIGHT}`}
        role="list"
        aria-label={`${row.title} — ${row.count}`}
      >
        {placed.length > 1 ? <line className="setup-run" x1={from} y1={mid} x2={to} y2={mid} /> : null}
        {placed.map((mark) => {
          const at = centre(mark.unitIndex);
          const className = `setup-mark ${mark.kind}${mark.counts ? '' : ' spent'}`;
          return (
            <g key={mark.id} className={className} role="listitem" onClick={() => onPick(mark.unitIndex)}>
              {mark.kind === 'payoff' ? (
                <path d={`M ${at} ${mid - 5} L ${at + 5} ${mid} L ${at} ${mid + 5} L ${at - 5} ${mid} Z`} />
              ) : (
                <circle cx={at} cy={mid} r={4} />
              )}
              <title>{mark.label}</title>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/**
 * One theme's or one motif's row (addendum 12 §8).
 *
 * A mark per tagged moment, at the scene it falls in — several at one position
 * where the writer met it several times in one scene, which §8 asks for and
 * which a row that collapsed them would hide.
 *
 * A theme's marks and a motif's marks are drawn differently: §8's requirement
 * that the two remain distinguishable even before anybody colours them. An
 * orphaned occurrence is not here at all, having no position to be drawn at.
 */
function ThematicRow({
  row,
  widths,
  spans,
  onPick,
}: {
  row: ThematicTrackRow;
  widths: number[];
  spans: StorySpan[];
  onPick(index: number): void;
}) {
  if (spans.length === 0) return null;
  const total = widths.reduce((sum, width) => sum + width, 0);
  const starts: number[] = [];
  let x = 0;
  for (const width of widths) {
    starts.push(x);
    x += width;
  }
  const mid = THEMATIC_HEIGHT / 2;
  /** Several marks in one scene fan out rather than stacking invisibly. */
  const seen = new Map<number, number>();

  return (
    <div className="thematic-cell" style={{ gridColumn: `span ${spans.length}` }}>
      <svg
        width={total}
        height={THEMATIC_HEIGHT}
        viewBox={`0 0 ${total} ${THEMATIC_HEIGHT}`}
        role="list"
        aria-label={row.name}
      >
        {row.marks.map((mark) => {
          if (mark.unitIndex >= widths.length) return null;
          const already = seen.get(mark.unitIndex) ?? 0;
          seen.set(mark.unitIndex, already + 1);
          const at = starts[mark.unitIndex]! + Math.min(widths[mark.unitIndex]! / 2, 60) + already * 7;
          return (
            <g key={mark.linkId} className={`thematic-mark ${row.kind}`} role="listitem" onClick={() => onPick(mark.unitIndex)}>
              {row.kind === 'theme' ? (
                <rect x={at - 3} y={mid - 3} width={6} height={6} />
              ) : (
                <circle cx={at} cy={mid} r={3.5} />
              )}
              <title>{mark.label}</title>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/** The markers' band heading, the plural of the marker's noun as a whole word. */
const MARKER_PLURALS: Record<string, string> = {
  Act: N_('Acts'),
  Chapter: N_('Chapters'),
  Episode: N_('Episodes'),
  Part: N_('Parts'),
  Sequence: N_('Sequences'),
};
const markersWord = (noun: string): string => (MARKER_PLURALS[noun] ? t(MARKER_PLURALS[noun]) : `${noun}s`);

/**
 * A name typed in place on the track (from Ken, December 2026). The draft is
 * the box's own until Return or leaving it commits it, as `InlineText` does,
 * so a rename is one act in the history; Escape leaves the name as it was.
 */
function TrackRename({
  value,
  placeholder,
  ariaLabel,
  className,
  onCommit,
  onDone,
}: {
  value: string;
  placeholder: string;
  ariaLabel: string;
  className?: string;
  onCommit(value: string): void;
  onDone(): void;
}) {
  const [draft, setDraft] = useState(value);
  const box = useRef<HTMLInputElement>(null);
  const finished = useRef(false);
  useEffect(() => {
    box.current?.focus();
    box.current?.select();
  }, []);
  const finish = (keep: boolean) => {
    if (finished.current) return;
    finished.current = true;
    if (keep && draft.trim() !== value.trim()) onCommit(draft.trim());
    onDone();
  };
  return (
    <input
      ref={box}
      className={`track-rename ${className ?? ''}`}
      aria-label={ariaLabel}
      placeholder={placeholder}
      value={draft}
      onChange={(event) => setDraft(event.target.value)}
      onClick={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
      onMouseDown={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === 'Enter') finish(true);
        else if (event.key === 'Escape') finish(false);
      }}
      onBlur={() => finish(true)}
    />
  );
}
