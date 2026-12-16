import { N_, t, useLanguage } from '../i18n';
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ReadAloud } from '../read-aloud';
import {
  layoutForFile,
  beatsForUnit,
  carveBeat,
  elementAfter,
  carveUnit,
  isProseFormat,
  nounsFor,
  numbersDivisions,
  pageBreaks,
  pinUsage,
  storyLayout,
  structureNumbers,
  updateBeat,
  updateUnit,
  type Beat,
  type BeatId,
  type ProjectFile,
  type StoryLayout,
  type StructuralUnit,
  type StructuralUnitId,
  printsBookHeadings,
  sectionHeading,
  subsectionHeading,
  isSectionText,
  linesInScope,
} from '@vcwriter/domain';
import { BookHeadingLine } from './BookHeadingLine';
import { BeatBody } from './BeatBody';
import { carryingWork, workCarried } from '../carry-work';
import { DEFAULT_PAGE_STYLE, IMPORTED_FACE, PAPER_FACES, ScriptOptions, type PageStyle } from './ScriptOptions';
import { ManuscriptDataLists } from './ManuscriptDataLists';
import { useAsk, useMark, useRoom, useTalk } from '../room';
import { AssignedMark } from './AssignedMark';
import { ContributorMark } from './ContributorMark';
import { TalkMark } from './TalkMark';

/** What the Script shows besides the manuscript itself (addendum 02 §6). */
export interface ScriptDisplay {
  /** Scene headings — the sluglines. A script has them; a novel has none. */
  headings: boolean;
  /** The scene's own name and number: structure, not manuscript. */
  sceneNames: boolean;
  /** The beat names: authoring labels, never printed. */
  beatNames: boolean;
  /** Act breaks where a marker starts. */
  acts: boolean;
  /** Rules where the printed pages break, numbered. Continuous view only. */
  pages: boolean;
}

export const DEFAULT_SCRIPT_DISPLAY: ScriptDisplay = {
  headings: true,
  sceneNames: false,
  beatNames: false,
  acts: true,
  pages: true,
};

/**
 * How the page is laid out under the writing (addendum 02 §6.1).
 *
 * `flow` is one continuous column with the printed page breaks ruled across
 * it. `pages` is the script as sheets of paper: 8½ by 11, one after another,
 * scrolled through.
 */
export type ScriptLayout = 'flow' | 'pages';

/**
 * What the page can be scaled to, as a fraction of its true printed size.
 * Zero is *fit the width there is*, which is what the Script's own column
 * usually wants — a page is 8½ inches and a quarter of a screen is not.
 */
const FIT = 0;
const ZOOMS = [FIT, 0.6, 0.75, 0.85, 1, 1.15, 1.35];
const PAGE_PX = 816; // 8.5in at 96dpi, the size the sheet is drawn at zoom 1.

interface StoryViewProps {
  file: ProjectFile;
  /** Precomputed by the workspace; computed here only when absent (tests). */
  layout?: StoryLayout;
  selectedBeatId: BeatId | null;
  onSelectBeat(beatId: BeatId): void;
  onUpdate(mutate: (current: ProjectFile) => ProjectFile): void;
  focusMode: boolean;
  /** A beat whose title should take focus once it appears — a beat just added. */
  focusTitleBeatId: BeatId | null;
  onTitleFocused(): void;
  dictationShortcut: string | null;
  /** Held by the workspace so the choice survives a restart; local if absent. */
  display?: ScriptDisplay;
  onDisplay?(next: ScriptDisplay): void;
  /** Flow or pages, likewise held by the workspace when it cares. */
  scriptLayout?: ScriptLayout;
  onScriptLayout?(next: ScriptLayout): void;
  pageZoom?: number;
  onPageZoom?(next: number): void;
  /** Paper, ink and face — the writer's, not the program's (§6.3). */
  pageStyle?: PageStyle;
  onPageStyle?(next: PageStyle): void;
  /** A scene name was double-clicked: open the scene pop-up. */
  onOpenUnit?(unitId: StructuralUnitId): void;
  /** A beat name was double-clicked: open the beat in the writing screen. */
  onOpenBeat?(beatId: BeatId): void;
  /** Bumped by Read back on the bar: start reading aloud (a book). */
  readAloudAsk?: number;
}

/**
 * The Script: the manuscript as it will be delivered (addendum 02 §6).
 *
 * This is the view where the work comes together, so it is the finished
 * thing — the page geometry, the indents and the capitals of a shooting
 * script or a manuscript, on paper, with the page breaks where the printed
 * pages actually break. What is *about* the story rather than in it — scene
 * names, beat names, act breaks — is off by default and comes back one
 * toggle at a time, because a writer reading for flow and a writer working
 * on structure want different amounts of scaffolding.
 *
 * It is written in, not only read: putting the cursor in a line and typing
 * is the same edit the beat's writing screen makes, through the same
 * mutations and with the same keys.
 */
export function StoryView({
  file,
  layout: givenLayout,
  selectedBeatId,
  onSelectBeat,
  onUpdate,
  focusMode,
  focusTitleBeatId,
  onTitleFocused,
  dictationShortcut,
  display: givenDisplay,
  onDisplay,
  scriptLayout: givenScriptLayout,
  onScriptLayout,
  pageZoom: givenZoom,
  onPageZoom,
  pageStyle: givenStyle,
  onPageStyle,
  onOpenUnit,
  onOpenBeat,
  readAloudAsk = 0,
}: StoryViewProps) {
  useLanguage();
  const layout = useMemo(() => givenLayout ?? storyLayout(file), [givenLayout, file]);
  const prose = isProseFormat(file.project.format);
  const storyRoot = useRef<HTMLDivElement | null>(null);
  const readScope = useCallback(() => storyRoot.current, []);
  const latestFile = useRef(file);
  latestFile.current = file;
  const readLines = useCallback(
    () => linesInScope(latestFile.current, { kind: 'all' }).map((line) => ({ id: line.elementId, type: line.type, text: line.text })),
    [],
  );
  /**
   * How the printed page spaces its lines, said to the sheet as classes: a
   * manuscript is double spaced, and where its paragraphs run on (the
   * five-space indent marks them) there is no blank line between them. The
   * screen draws what the paginator counts.
   */
  const pageSpec = layoutForFile(file);
  const spacing = `${pageSpec.doubleSpaced ? ' double-spaced' : ''}${pageSpec.runOn?.has('paragraph') ? ' run-on' : ''}`;
  // §14: no screen names a unit itself. Every label below reads the table.
  const nouns = nounsFor(file.project.format);
  /**
   * The decimal numbers, where this book has them (addendum 16 §15).
   *
   * Counted from where each division falls, so there is nothing to keep in
   * step — and, below, nowhere to type one.
   */
  const numbered = numbersDivisions(file);
  const numbers = useMemo(() => structureNumbers(file), [file]);
  /** A book shows its section and subsection headings in the manuscript, as it prints them. */
  const headed = printsBookHeadings(file);
  const [ownDisplay, setOwnDisplay] = useState<ScriptDisplay>(DEFAULT_SCRIPT_DISPLAY);
  const [ownLayout, setOwnLayout] = useState<ScriptLayout>('flow');
  const [ownZoom, setOwnZoom] = useState(1);
  const [ownStyle, setOwnStyle] = useState<PageStyle>(DEFAULT_PAGE_STYLE);
  const [optionsOpen, setOptionsOpen] = useState(false);
  /**
   * Dividing the manuscript where the writer points (addendum 21 §10): a
   * chapter or a passage from two clicks, *where it starts* and *where it
   * ends*. Held here because the clicks land on element rows drawn by
   * every beat body, and the range crosses them. `from` is the start once
   * chosen; the second click ends it, the story is cut, and the tool
   * resets — Ken's words. Escape puts it down.
   */
  const [divide, setDivide] = useState<{ kind: 'unit' | 'beat'; from: string | null } | null>(null);
  const [divideNote, setDivideNote] = useState<string | null>(null);
  useEffect(() => {
    if (!divide) return undefined;
    const keys = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setDivide(null);
        setDivideNote(null);
      }
    };
    window.addEventListener('keydown', keys);
    return () => window.removeEventListener('keydown', keys);
  }, [divide]);
  // The chosen start is lit on the page with a line drawn above it. A rule
  // naming the row rather than a class on the node, because the cut that
  // sets the next start also redraws the beat bodies that hold the row.
  const divideStartRule =
    divide?.from && /^[\w-]+$/.test(divide.from)
      ? `.script-view [data-element-id="${divide.from}"] { outline: 2px solid var(--gold); outline-offset: 2px; background: rgba(214, 178, 94, 0.12); box-shadow: 0 -6px 0 -3px var(--gold); }`
      : null;
  const pickForDivide = (event: React.MouseEvent) => {
    if (!divide) return;
    const row = (event.target as HTMLElement).closest('[data-element-id]');
    if (!row) return;
    event.preventDefault();
    event.stopPropagation();
    const elementId = row.getAttribute('data-element-id') ?? '';
    if (!divide.from) {
      setDivide({ ...divide, from: elementId });
      return;
    }
    const kind = divide.kind;
    const from = divide.from;
    onUpdate((current) => {
      const made = kind === 'unit' ? carveUnit(current, from, elementId) : carveBeat(current, from, elementId);
      if (typeof made === 'string') {
        setDivideNote(made);
        setDivide({ kind, from: null });
        return current;
      }
      const noun = kind === 'unit' ? nouns.unit : nouns.sub;
      setDivideNote(
        made.elements === 1
          ? t('{thing} made from 1 paragraph.', { thing: t(noun) })
          : t('{thing} made from {count} paragraphs.', { thing: t(noun), count: made.elements }),
      );
      // The tool stays in hand and the next piece starts on the paragraph
      // after this one, so a chapter or a scene is divided in order with one
      // click a piece (from Ken: *in order, it'll just keep dividing it up*).
      setDivide({ kind, from: elementAfter(made.file, from, elementId) });
      return made.file;
    });
  };
  /**
   * The beat a piece of on-deck work is hovering over (addendum 08 §13).
   *
   * Held here rather than on each block so exactly one is ever lit: a beat can
   * be drawn on two sheets in the page view, and two of them glowing at once
   * would say the drop was about to happen twice.
   */
  const [landingOn, setLandingOn] = useState<string | null>(null);
  const display = givenDisplay ?? ownDisplay;
  const setDisplay = onDisplay ?? setOwnDisplay;
  const scriptLayout = givenScriptLayout ?? ownLayout;
  const setScriptLayout = onScriptLayout ?? setOwnLayout;
  const zoom = givenZoom ?? ownZoom;
  const setZoom = onPageZoom ?? setOwnZoom;
  const style = givenStyle ?? ownStyle;
  const setStyle = onPageStyle ?? setOwnStyle;
  const paged = scriptLayout === 'pages';
  const blocks = useRef(new Map<string, HTMLElement>());
  const titles = useRef(new Map<string, HTMLInputElement>());


  // Where the printed pages break, from the one paginator the exports use.
  // The page view needs them to know what goes on which sheet; the
  // continuous view only when the writer asks for the rules.
  const breaks = useMemo(
    () => (paged || display.pages ? pageBreaks(file) : null),
    [file, paged, display.pages],
  );
  const sheets = useMemo(
    () => (paged ? toPages(file, layout, display, breaks ?? new Map()) : null),
    [paged, file, layout, display, breaks],
  );

  /**
   * The stack of sheets is laid out at its true size and then scaled, so the
   * page's geometry never depends on the size it is being looked at. That
   * costs two measurements: the room there is, for fitting the width, and
   * the stack's own height, because a scaled element still takes up its
   * unscaled room unless it is told otherwise.
   */
  const shell = useRef<HTMLDivElement>(null);
  const stack = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(PAGE_PX);
  const [tall, setTall] = useState(0);
  useEffect(() => {
    const scroller = shell.current;
    const sheets = stack.current;
    if (!paged || !scroller || !sheets || typeof ResizeObserver !== 'function') return;
    const measure = () => {
      if (scroller.clientWidth > 0) setRoom(scroller.clientWidth - 40);
      setTall(sheets.offsetHeight);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(scroller);
    observer.observe(sheets);
    return () => observer.disconnect();
  }, [paged, sheets?.length, display, file]);
  const scale = zoom === FIT ? Math.max(0.25, Math.min(1.6, room / PAGE_PX)) : zoom;

  /**
   * **The continuous page is a sheet too** (from Ken: *the script or
   * manuscript on the left … needs to be like a regular 8.5 by 11 sheet of
   * paper; on the screen they look smashed*). It is laid out at the printed
   * width — 8½ inches, the print margins, 12pt type — and scaled to fit the
   * column, the same way the page view is, so every line turns where it turns
   * on paper however narrow the column is. It runs on without page breaks;
   * that is what makes it continuous.
   */
  const sheetShell = useRef<HTMLDivElement>(null);
  const sheetPaper = useRef<HTMLDivElement>(null);
  const [sheetRoom, setSheetRoom] = useState(PAGE_PX);
  const [sheetTall, setSheetTall] = useState(0);
  useEffect(() => {
    const scroller = sheetShell.current;
    const paper = sheetPaper.current;
    if (paged || !scroller || !paper || typeof ResizeObserver !== 'function') return;
    const measure = () => {
      if (scroller.clientWidth > 0) setSheetRoom(scroller.clientWidth - 32);
      setSheetTall(paper.offsetHeight);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(scroller);
    observer.observe(paper);
    return () => observer.disconnect();
  }, [paged, display, file]);
  const sheetScale = Math.max(0.3, Math.min(1.6, sheetRoom / PAGE_PX));

  // A selection made in the tracks or the inspector brings the beat into view.
  // One made here — the cursor is already in it — must not yank the page.
  /** A choice made by a click in this page: the track follows it, and the page stays put. */
  const pickedHere = useRef(false);
  /**
   * **Found at a glance** (from Ken, 15 November: *it needs to not just pop to
   * it, but highlight in the manuscript… or have that little side left hand
   * gold line*). A beat chosen elsewhere — the plot tracks, the inspector —
   * is not only scrolled to: it flashes gold as it arrives, and keeps a gold
   * bar in the margin and a faint gold wash while it is the one selected. The
   * rest of its scene keeps a thinner line, so the scene's extent shows too.
   */
  const [arrived, setArrived] = useState<BeatId | null>(null);
  useEffect(() => {
    if (!selectedBeatId) return;
    if (pickedHere.current) {
      pickedHere.current = false;
      return;
    }
    const block = blocks.current.get(selectedBeatId);
    if (!block || block.contains(document.activeElement)) return;
    if (typeof block.scrollIntoView === 'function') block.scrollIntoView({ block: 'center' });
    setArrived(selectedBeatId);
    const done = window.setTimeout(() => setArrived(null), 1600);
    return () => window.clearTimeout(done);
  }, [selectedBeatId, paged]);
  const selectedUnitId = selectedBeatId ? file.beats.find((one) => one.id === selectedBeatId)?.unitId ?? null : null;

  useEffect(() => {
    if (!focusTitleBeatId) return;
    const input = titles.current.get(focusTitleBeatId);
    if (!input) return;
    input.focus();
    input.select();
    onTitleFocused();
  }, [focusTitleBeatId, onTitleFocused, display.beatNames]);

  // Whose work a record is, where this window is in a Writers Room and is
  // drawing colour at all; nothing outside one (addendum 07 §6).
  const mark = useMark();
  // And who the room is *expecting* it from, which is a different question
  // from whose it is — and never a lock (addendum 07 §8).
  const ask = useAsk();
  // And whether the room is talking about it, which is neither of those and
  // also not a bar to writing (addendum 07 §14).
  const talk = useTalk();
  const roomId = useRoom().identity?.roomId ?? null;

  const toggle = (key: keyof ScriptDisplay) => setDisplay({ ...display, [key]: !display[key] });

  const registerBlock = (beatId: string) => (node: HTMLElement | null) => {
    // In the page view a beat can be drawn on two sheets; the first one is
    // the one worth scrolling to.
    if (node) {
      if (!blocks.current.has(beatId)) blocks.current.set(beatId, node);
    } else {
      blocks.current.delete(beatId);
    }
  };
  const registerTitle = (beatId: string) => (node: HTMLInputElement | null) => {
    if (node) titles.current.set(beatId, node);
    else titles.current.delete(beatId);
  };

  const sceneHeader = (unit: StructuralUnit) => (
    <header
      className="scene-name"
      title={onOpenUnit ? t('Double-click to open this {unit}', { unit: nouns.unit.toLowerCase() }) : undefined}
      onDoubleClick={() => onOpenUnit?.(unit.id)}
    >
      {numbered ? (
        // Read rather than typed: the number is where this one falls, so a
        // box to correct it in would be a box that could be wrong.
        <span className="bar-number" title={t('{thing} number, worked out from where it falls', { thing: t(nouns.unit) })}>
          {numbers.units.get(unit.id as string) ?? ''}
        </span>
      ) : (
        <input
          className="bar-label"
          aria-label={t('Sequence label')}
          placeholder={prose ? t('Ch.') : t('Sc.')}
          value={unit.sequenceLabel}
          onChange={(event) =>
            onUpdate((current) => updateUnit(current, unit.id, { sequenceLabel: event.target.value }))
          }
        />
      )}
      <input
        className="bar-title"
        aria-label={t('{thing} title', { thing: t(nouns.unit) })}
        placeholder={t('Untitled {thing}', { thing: t(nouns.unit).toLowerCase() })}
        value={unit.title}
        onChange={(event) => onUpdate((current) => updateUnit(current, unit.id, { title: event.target.value }))}
      />
      <ContributorMark who={mark(unit.origin)} />
      <AssignedMark {...(ask({ kind: 'scene', id: unit.id as string }) ?? { assignment: null, who: null })} />
      <TalkMark count={talk({ kind: 'scene', id: unit.id as string })} roomId={roomId} />
    </header>
  );

  const beatHeader = (beat: Beat) => (
    <header
      className="beat-name"
      data-beat={beat.id}
      data-keys={onOpenBeat ? t('Double-click to open this {thing}', { thing: t(nouns.sub).toLowerCase() }) : undefined}
      onClick={() => onSelectBeat(beat.id)}
      onDoubleClick={() => onOpenBeat?.(beat.id)}
    >
      {numbered ? (
        <span className="bar-number" title={t('{thing} number, worked out from where it falls', { thing: t(nouns.sub) })}>
          {numbers.subs.get(beat.id as string) ?? ''}
        </span>
      ) : null}
      <input
        ref={registerTitle(beat.id)}
        aria-label={t('{sub} title (not printed)', { sub: nouns.sub })}
        placeholder={t('What happens in this {thing}', { thing: t(nouns.sub).toLowerCase() })}
        value={beat.title}
        onFocus={() => onSelectBeat(beat.id)}
        onChange={(event) => onUpdate((current) => updateBeat(current, beat.id, { title: event.target.value }))}
        onClick={(event) => event.stopPropagation()}
      />
      {beat.revisions.length > 0 ? <span className="revision-chip muted">{beat.revisionName}</span> : null}
    </header>
  );

  const beatBody = (beat: Beat, only: ReadonlySet<number> | null, lead: boolean) => (
    <article
      ref={lead ? registerBlock(beat.id) : undefined}
      className={[
        'beat-block',
        beat.id === selectedBeatId ? 'selected' : '',
        beat.id !== selectedBeatId && selectedUnitId !== null && beat.unitId === selectedUnitId ? 'in-selected-scene' : '',
        beat.id === arrived ? 'arrived' : '',
        beat.color ? 'coloured' : '',
        landingOn === (beat.id as string) ? 'taking-work' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      style={beat.color ? ({ '--beat-colour': beat.color } as React.CSSProperties) : undefined}
      aria-current={beat.id === selectedBeatId ? 'true' : undefined}
      // A piece of somebody's plan, carried here from the Inspector's on-deck
      // queue (addendum 08 §13). **Claimed by type**: a drag that is not ours
      // is left entirely alone, so dragging a line of dialogue inside the
      // manuscript still does what it has always done.
      onDragOver={(event) => {
        if (!carryingWork(event.dataTransfer)) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'copy';
        if (landingOn !== (beat.id as string)) setLandingOn(beat.id as string);
      }}
      onDragLeave={(event) => {
        // Only when the pointer has actually left the block, rather than moved
        // onto a line inside it.
        if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
        if (landingOn === (beat.id as string)) setLandingOn(null);
      }}
      onDrop={(event) => {
        const carried = workCarried(event.dataTransfer);
        setLandingOn(null);
        if (!carried) return;
        event.preventDefault();
        event.stopPropagation();
        onSelectBeat(beat.id);
        onUpdate((current) =>
          pinUsage(current, {
            ownerKind: carried.ownerKind,
            ownerId: carried.ownerId,
            beatId: beat.id,
          }).file,
        );
      }}
    >
      {/* The writing is done here as well as in the beat's own screen; this
          is the way to that screen without taking double-click away from
          selecting a word. */}
      {/* Whose beat this is, in a room (addendum 07 §6.2), on the block
          itself rather than on the name row — the names are an authoring
          annotation the writer turns off, and whose words these are is not.
          It sits opposite the ✎, outside the page's own column. */}
      {lead ? <ContributorMark who={mark(beat.origin)} /> : null}
      {lead ? (
        <AssignedMark {...(ask({ kind: 'beat', id: beat.id as string }) ?? { assignment: null, who: null })} />
      ) : null}
      {lead ? <TalkMark count={talk({ kind: 'beat', id: beat.id as string })} roomId={roomId} /> : null}
      {onOpenBeat && lead ? (
        <button
          type="button"
          className="beat-open"
          aria-label={t('Write in this {thing}', { thing: t(nouns.sub).toLowerCase() })}
          title={t('Write in this {thing}', { thing: t(nouns.sub).toLowerCase() })}
          onClick={() => onOpenBeat(beat.id)}
        >
          ✎
        </button>
      ) : null}
      <BeatBody
        file={file}
        beat={beat}
        // A book's editing view is the manuscript, not the printed page: its
        // page rules read as numbered paragraphs (from Ken: *I'm not sure why
        // each paragraph is numbered and there is a line between it*), so
        // pages are drawn only in the page view, Preview and Layout.
        breaks={paged || prose ? null : breaks}
        only={only}
        emptyLabel={null}
        onUpdate={onUpdate}
        onActivate={() => onSelectBeat(beat.id)}
      />
    </article>
  );

  return (
    <div
      ref={storyRoot}
      onClickCapture={divide ? pickForDivide : undefined}
      className={[
        'story script-view',
        focusMode ? 'focus' : '',
        paged ? 'paged' : '',
        divide ? 'dividing' : '',
        divide?.from ? 'divide-has-start' : '',
        style.on ? 'own-paper' : '',
        // Each imported paragraph in its own face and size (addendum 21 §3).
        style.face === IMPORTED_FACE ? 'as-imported' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      style={
        style.on
          ? // Names of their own rather than the paper preference's: the
            // sheet re-declares those locally, and a variable cannot be
            // inherited past a declaration on the element itself.
            ({
              '--own-paper': style.paper,
              '--own-ink': style.ink,
              '--own-face': style.face === IMPORTED_FACE ? PAPER_FACES[0]!.value : style.face,
            } as React.CSSProperties)
          : undefined
      }
    >
      <ManuscriptDataLists file={file} />
      {divideStartRule ? <style>{divideStartRule}</style> : null}

      {focusMode ? null : (
        <div className="script-options" role="group" aria-label={t('{thing} display', { thing: t(nouns.manuscript) })}>
          {/* Everything about how the page looks is behind the gear now: the
              bar above the page should be the page's, not a control panel. */}
          <button
            type="button"
            className={optionsOpen ? 'chip on gear' : 'chip gear'}
            aria-label={t('Page options')}
            aria-haspopup="dialog"
            aria-expanded={optionsOpen}
            title={t('Paper, ink, typeface and what shows')}
            onClick={() => setOptionsOpen((current) => !current)}
          >
            ⚙
          </button>
          <span className="muted">{paged ? t('Pages') : t('Continuous')}</span>
          {/* Read aloud from the page itself (from Ken, 22 November): a book's
              read back is a play button here, not a window of its own. */}
          {prose ? <ReadAloud lines={readLines} scope={readScope} autoStart={readAloudAsk} /> : null}
          {/* Dividing where the writer points (addendum 21 §10): an imported
              book's chapters and passages, and a script's beats. A script's
              scenes are its sluglines, so a script is offered the beat alone. */}
            <span className="divide-tools" role="group" aria-label={t('Divide the manuscript')}>
              {prose ? (
                <button
                  type="button"
                  className={divide?.kind === 'unit' ? 'chip on' : 'chip'}
                  aria-pressed={divide?.kind === 'unit'}
                  title={t('Make a {thing} from a stretch of the manuscript: click where it starts, then where it ends', { thing: t(nouns.unit).toLowerCase() })}
                  onClick={() => {
                    setDivideNote(null);
                    setDivide(divide?.kind === 'unit' ? null : { kind: 'unit', from: null });
                  }}
                >
                  {nouns.unit}
                </button>
              ) : null}
              <button
                type="button"
                className={divide?.kind === 'beat' ? 'chip on' : 'chip'}
                aria-pressed={divide?.kind === 'beat'}
                title={t('Make a {thing} from a stretch of the manuscript: click where it starts, then where it ends', { thing: t(nouns.sub).toLowerCase() })}
                onClick={() => {
                  setDivideNote(null);
                  setDivide(divide?.kind === 'beat' ? null : { kind: 'beat', from: null });
                }}
              >
                {nouns.sub}
              </button>
              {divide ? (
                <span className="divide-note" role="status">
                  {divide.from
                    ? t('Now click the paragraph where the {thing} ends. Esc to stop.', { thing: t(divide.kind === 'unit' ? nouns.unit : nouns.sub).toLowerCase() })
                    : t('Click the paragraph where the {thing} starts.', { thing: t(divide.kind === 'unit' ? nouns.unit : nouns.sub).toLowerCase() })}
                  {divideNote ? <span className="muted"> {divideNote}</span> : null}
                  {divide.from ? (
                    <button type="button" className="link" onClick={() => setDivide({ kind: divide.kind, from: null })}>
                      {t('Start somewhere else')}
                    </button>
                  ) : null}
                </span>
              ) : divideNote ? (
                <span className="divide-note muted" role="status">
                  {divideNote}
                </span>
              ) : null}
            </span>
          {paged ? (
            <label className="script-zoom">
              <span className="muted">{t('Page')}</span>
              <select aria-label={t('Page size')} value={zoom} onChange={(event) => setZoom(Number(event.target.value))}>
                {ZOOMS.map((step) => (
                  <option key={step} value={step}>
                    {step === FIT ? t('Fit width') : `${Math.round(step * 100)}%`}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <ScriptOptions
            open={optionsOpen}
            onClose={() => setOptionsOpen(false)}
            style={style}
            onStyle={setStyle}
            display={display}
            onDisplay={setDisplay}
            scriptLayout={scriptLayout}
            onScriptLayout={setScriptLayout}
            format={file.project.format}
          />
        </div>
      )}

      {paged && sheets ? (
        <div className="script-pages" ref={shell} style={{ '--page-zoom': scale } as React.CSSProperties}>
          {/* The frame takes the room the scaled stack looks like it takes;
              the stack itself is laid out at the page's true size. */}
          <div
            className="page-frame"
            style={{ width: PAGE_PX * scale, height: tall > 0 ? tall * scale : undefined }}
          >
            <div className="page-stack" ref={stack}>
              {sheets.map((items, index) => (
            <section
              key={index}
              className={`${display.headings ? 'page-sheet' : 'page-sheet no-headings'}${spacing}`}
              aria-label={t('Page {number}', { number: index + 1 })}
            >
              <span className="page-sheet-number" aria-hidden="true">
                {index + 1}.
              </span>
              {/* No title block. The title page is a page of the document,
                  printed when the writer asks for it in Page setup — not a
                  heading over the work (§6.1). Page one is page one. */}
              {/* Fragments rather than wrappers: the sheet's own children must
                  be the blocks themselves, so the blank line the paginator
                  puts between two of them is a rule between siblings. */}
              {items.map((item) => (
                <Fragment key={item.key}>
                  {item.kind === 'act' ? (
                    <div className="act-bar">
                      <span>{item.title}</span>
                    </div>
                  ) : item.kind === 'scene' ? (
                    sceneHeader(item.unit)
                  ) : item.kind === 'beatName' ? (
                    // A passage runs on from its subsection, unnamed (from Ken, 15 November).
                    numbers.passages.has(item.beat.id as string) ? null : beatHeader(item.beat)
                  ) : (
                    beatBody(item.beat, item.only, item.lead)
                  )}
                </Fragment>
              ))}
                </section>
              ))}
            </div>
          </div>
          {sheets.length === 0 ? (
            <p className="muted empty-state">
              Add a {nouns.unit.toLowerCase()} from the tracks toolbar to start writing.
            </p>
          ) : null}
        </div>
      ) : (
        <div
          className={display.headings ? 'script-sheet' : 'script-sheet no-headings'}
          ref={sheetShell}
          style={{ '--sheet-zoom': sheetScale } as React.CSSProperties}
        >
          {/* The room the scaled sheet looks like it takes; the paper inside
              is laid out at its true printed size. */}
          <div className="sheet-frame" style={{ width: PAGE_PX * sheetScale, height: sheetTall > 0 ? sheetTall * sheetScale : undefined }}>
          <div className={`sheet-paper${spacing}`} ref={sheetPaper}>
          {layout.spans.map((span) => {
            const unit = span.unit;
            // A scene switched off leaves the script and stays on the timeline.
            if (!unit.inScript) return null;
            const beats = beatsForUnit(file, unit.id).filter((beat) => beat.inScript);
            return (
              <section key={unit.id} className="scene" aria-label={`${unit.kind} ${unit.title || 'untitled'}`}>
                {display.acts && span.marker ? (
                  <div className="act-bar">
                    <span>{span.marker.title || span.marker.kind}</span>
                  </div>
                ) : null}

                {/* **A section's heading chooses it** (from Ken, 11 November: *when
                    you select a section or any part of text over there, it goes
                    directly to the beat or the section in the track view*): its
                    first subsection is chosen, and the track brings the section
                    into view. */}
                <div
                  className="scene-heading-pick"
                  onClick={() => {
                    if (!beats[0]) return;
                    pickedHere.current = beats[0].id !== selectedBeatId;
                    onSelectBeat(beats[0].id);
                  }}
                >
                  {display.sceneNames ? sceneHeader(unit) : null}

                  {headed ? (
                    <BookHeadingLine
                      heading={sectionHeading(file, unit, numbers)}
                      untitled={t('Untitled {thing}', { thing: t(nouns.unit).toLowerCase() })}
                      onToggle={(shown) => onUpdate((current) => updateUnit(current, unit.id, { headingShown: shown }))}
                    />
                  ) : null}
                </div>

                {beats.map((beat) => (
                  <div
                    key={beat.id}
                    onMouseDown={() => {
                      pickedHere.current = beat.id !== selectedBeatId;
                      onSelectBeat(beat.id);
                    }}
                  >
                    {display.beatNames && !numbers.passages.has(beat.id as string) ? beatHeader(beat) : null}
                    {/* A section's own text has no heading of its own (from Ken, 21 November). */}
                    {headed && !isSectionText(file, beat) ? (
                      <BookHeadingLine
                        heading={subsectionHeading(file, beat, numbers)}
                        untitled={t('Untitled {thing}', { thing: t(nouns.sub).toLowerCase() })}
                        onToggle={(shown) => onUpdate((current) => updateBeat(current, beat.id, { headingShown: shown }))}
                      />
                    ) : null}
                    {beatBody(beat, null, true)}
                  </div>
                ))}

                {/* The noun table's words, not the unit's kind: a book's unit
                    is a `chapter` by kind and a Section by name. */}
                {beats.length === 0 ? (
                  <p className="muted collapsed-note">
                    {t('Nothing in this {unit} is in the {manuscript}.', { unit: nouns.unit.toLowerCase(), manuscript: nouns.manuscript.toLowerCase() })}
                  </p>
                ) : null}
              </section>
            );
          })}

          {layout.spans.length === 0 ? (
            <p className="muted empty-state">
              Add a {nouns.unit.toLowerCase()} from the tracks toolbar to start writing.
            </p>
          ) : null}
          </div>
          </div>
        </div>
      )}

      {focusMode ? null : (
        <footer className="script-foot muted">
          {/* The page is not a preview of the writing: it *is* the writing,
              with the same keys and the same formatting as the beat's own
              screen. Saying so is the difference between a writer using it
              and a writer double-clicking their way around it. */}
          {t('The whole {manuscript} in story order · type straight into the page, or double-click a {thing} to open it on its own · Return for the next element, Tab to change its type', {
            manuscript: t(nouns.manuscript).toLowerCase(),
            thing: t(nouns.sub).toLowerCase(),
          })}
          {dictationShortcut ? ` · ${t('to dictate, {keys}', { keys: dictationShortcut })}` : ''}
        </footer>
      )}
    </div>
  );
}

function Chip({ label, on, onClick }: { label: string; on: boolean; onClick(): void }) {
  return (
    <button type="button" className={on ? 'chip on' : 'chip'} aria-pressed={on} aria-label={label} onClick={onClick}>
      {label}
    </button>
  );
}

// ------------------------------------------------------------- the sheets

type PageItem =
  | { kind: 'act'; key: string; title: string }
  | { kind: 'scene'; key: string; unit: StructuralUnit }
  | { kind: 'beatName'; key: string; beat: Beat }
  /** A run of one beat's elements: all of it, or the part that is on this sheet. */
  | { kind: 'body'; key: string; beat: Beat; only: ReadonlySet<number>; lead: boolean };

/**
 * The script dealt out onto sheets of paper (addendum 02 §6.1).
 *
 * The pages are the paginator's, not a guess: `pageBreaks` says which
 * element opens each printed page, and a beat whose elements straddle one is
 * drawn in two runs, on the sheet each run belongs to.
 *
 * Act bars, scene names and beat names print nothing and take up no printed
 * lines, so they are held until the first manuscript run after them and go
 * onto whichever sheet that lands on. Otherwise a scene name could end up
 * alone at the foot of a page while its first line is over the leaf.
 */
const toPages = (
  file: ProjectFile,
  layout: StoryLayout,
  display: ScriptDisplay,
  breaks: Map<string, number>,
): PageItem[][] => {
  const sheets: PageItem[][] = [[]];
  const sheet = (number: number): PageItem[] => {
    while (sheets.length < number) sheets.push([]);
    return sheets[number - 1] as PageItem[];
  };

  let page = 1;
  let waiting: PageItem[] = [];
  const settle = (number: number) => {
    if (waiting.length === 0) return;
    sheet(number).push(...waiting);
    waiting = [];
  };

  for (const span of layout.spans) {
    const unit = span.unit;
    // A scene switched off leaves the script and stays on the timeline.
    if (!unit.inScript) continue;

    if (display.acts && span.marker) {
      waiting.push({ kind: 'act', key: `act-${unit.id}`, title: span.marker.title || span.marker.kind });
    }
    if (display.sceneNames) waiting.push({ kind: 'scene', key: `scene-${unit.id}`, unit });

    for (const beat of beatsForUnit(file, unit.id).filter((candidate) => candidate.inScript)) {
      if (display.beatNames) waiting.push({ kind: 'beatName', key: `name-${beat.id}`, beat });

      const elements = beat.manuscript.elements;
      if (elements.length === 0) {
        settle(page);
        continue;
      }

      let runPage = page;
      let run: number[] = [];
      let lead = true;
      const emit = () => {
        if (run.length === 0) return;
        settle(runPage);
        sheet(runPage).push({ kind: 'body', key: `${beat.id}-${runPage}`, beat, only: new Set(run), lead });
        run = [];
        lead = false;
      };

      elements.forEach((element, index) => {
        const opens = breaks.get(element.id);
        if (opens !== undefined && opens !== runPage) {
          emit();
          runPage = opens;
        }
        run.push(index);
      });
      emit();
      page = runPage;
    }
  }

  settle(page);
  return sheets;
};
