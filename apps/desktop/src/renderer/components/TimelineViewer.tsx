import { tr } from '../i18n/rich';
import { N_, t, useLanguage } from '../i18n';
import { useCallback, useMemo, useState } from 'react';
import { usePreference } from '../use-split';
import { TimelineZoom } from './TimelineZoom';
import {
  beatsForUnit,
  hasChapterPages,
  placedMarkers,
  spanWidth,
  describeSpanAt,
  threadLayout,
  timecode,
  unlink,
  type BeatId,
  type ProjectFile,
  type StoryMarkerId,
  type StorySpan,
  type ThreadLayout,
  type TimelineArc,
  nounsFor,
  isProseFormat,
  VIEWER_ZOOM_DEFAULT,
} from '@vcwriter/domain';

interface TimelineViewerProps {
  file: ProjectFile;
  threads?: ThreadLayout;
  selectedBeatId: BeatId | null;
  onSelectBeat(beatId: BeatId): void;
  onUpdate(mutate: (current: ProjectFile) => ProjectFile): void;
  /** Pixels per page — the same unit the tracks below are zoomed in. */
  zoom: number;
  onZoom(zoom: number): void;
  /** A character's name, or '' for all of them. */
  isolated: string;
  onIsolate(name: string): void;
  /** A marker was clicked: open it (addendum 02 §11). */
  onOpenMarker?(markerId: StoryMarkerId): void;
  /** A link's arc clicked: open Research ▸ Links at it. */
  onOpenLink?(linkId: string): void;
}

const HEAD = 132;
const LINKS_HEIGHT = 52;

/**
 * The Timeline & Viewer screen (addendum 02 §5).
 *
 * The story along the top as a strip of scenes, measured in time: a page of
 * script is a minute of screen time, so the ruler above the scenes is a
 * running time and the length of a block is how long it plays. That is what
 * makes this an editing bay rather than an outline — the writer can see how
 * long the thing is, and where the weight of it falls.
 *
 * Under the strip, the threads that run through the story: a row per
 * **character**, filled in the scenes they speak in, and a row per **theme**,
 * filled in the scenes it is linked to. Choosing a character isolates them —
 * their row alone, and every scene without them dimmed — which answers
 * "where is she in this script, and what does she touch". The **links** the
 * writer has drawn between objects (§7.4) arc across the columns underneath.
 *
 * The strip and the ruler stay put while the rows scroll, so the scene a row
 * is filled in is always readable off the top of the screen.
 */
export function TimelineViewer({
  file,
  threads,
  selectedBeatId,
  onSelectBeat,
  onUpdate,
  zoom,
  onZoom,
  isolated,
  onIsolate,
  onOpenMarker,
  onOpenLink,
}: TimelineViewerProps) {
  useLanguage();
  const layout = useMemo(() => threads ?? threadLayout(file), [threads, file]);
  const { spans, characters, themes, arcs } = layout;
  // Folded or not, remembered per machine: a writer with a cast of thirty
  // wants them away, and one with four wants them there.
  const [castOpen, setCastOpen] = usePreference('viewerCast', true);
  /**
   * What the story's parts are called here. A commercial's are segments, and
   * short form drops the tracks a script needs and a spot does not: no
   * markers to place, no threads to follow, no links to draw (addendum 05
   * §3). What is left is the segments and their time.
   */
  const shortForm = file.project.format === 'short_form';
  const noun = shortForm ? t('Segments') : t(nounsFor(file.project.format).unitPlural);

  const selectedUnitId = useMemo(() => {
    const beat = selectedBeatId ? file.beats.find((candidate) => candidate.id === selectedBeatId) : undefined;
    return beat?.unitId ?? null;
  }, [file.beats, selectedBeatId]);

  // The markers, by the column they fall in. An editing program puts these
  // along the top of the timeline and this is the same thing: a labelled
  // point in the story, at the moment it happens (addendum 02 §11).
  const marks = useMemo(() => {
    const byUnit = new Map<string, ReturnType<typeof placedMarkers>[number]>();
    for (const placed of placedMarkers(file)) byUnit.set(placed.marker.unitId as string, placed);
    return byUnit;
  }, [file]);
  const leaves = hasChapterPages(file.project.format);

  const widths = spans.map((span) => spanWidth(span, zoom));
  /**
   * How much room the blocks have: the scroller, less the sticky head and
   * whatever the grid reserves at the tail. Measured rather than assumed,
   * for `LinksTimeline`'s own stated reason — *whole story* is a promise
   * about the window and nothing else can keep it (addendum 02 §4d).
   */
  const [across, setAcross] = useState(900);
  const scroller = useCallback((node: HTMLDivElement | null) => {
    if (!node) return;
    const read = () => setAcross(node.clientWidth - HEAD - 40);
    read();
    if (typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(read);
    watch.observe(node);
  }, []);

  const columns = `${HEAD}px ${widths.map((width) => `${width}px`).join(' ')} minmax(40px, 1fr)`;
  const runtime = timecode(spans.reduce((total, span) => total + span.pages, 0));

  // Which scenes the isolated character is in, so the rest can step back.
  const isolatedScenes = useMemo(() => {
    if (isolated.length === 0) return null;
    const thread = characters.find((candidate) => candidate.name === isolated);
    return new Set((thread?.appearances ?? []).map((appearance) => appearance.index));
  }, [characters, isolated]);

  const pick = (span: StorySpan) => {
    const first = beatsForUnit(file, span.unit.id)[0];
    if (first) onSelectBeat(first.id);
  };

  const castRows = characters
    .filter((character) => isolated.length === 0 || character.name === isolated)
    .map((character) => ({
      key: `character:${character.name}`,
      kind: 'character' as const,
      name: character.name,
      color: character.color,
      indexes: new Set(character.appearances.map((appearance) => appearance.index)),
    }));

  const themeRows = themes.map((theme) => ({
    key: `theme:${theme.id}`,
    kind: 'theme' as const,
    name: theme.name,
    color: theme.color,
    indexes: new Set(theme.appearances.map((appearance) => appearance.index)),
  }));

  const rows = [...castRows, ...themeRows];

  return (
    <section className="viewer" aria-label={t('Timeline and viewer')}>
      <header className="viewer-head">
        <span className="viewer-name">{t('Timeline & Viewer')}</span>
        <label className="viewer-isolate">
          <span className="muted">{t('Character')}</span>
          <select aria-label={t('Isolate character')} value={isolated} onChange={(event) => onIsolate(event.target.value)}>
            <option value="">{t('All characters')}</option>
            {characters.map((character) => (
              <option key={character.name} value={character.name}>
                {character.name}
              </option>
            ))}
          </select>
        </label>
        {/* A page of script is a minute of screen time. A page of a textbook
            is not a minute of anything, so a book is not shown a runtime —
            absent rather than a figure that means nothing (§14). */}
        {isProseFormat(file.project.format) ? null : (
          <span className="viewer-runtime" title={t('A page of script is a minute of screen time')}>
            {runtime}
          </span>
        )}
        <TimelineZoom zoom={zoom} spans={spans} across={across} onZoom={onZoom} centre={VIEWER_ZOOM_DEFAULT} />
      </header>

      <div className="viewer-scroll" ref={scroller}>
        <div className="viewer-grid" style={{ gridTemplateColumns: columns }}>
          {/* Time, and the scenes: these stay while the threads scroll. */}
          <div className="row-head viewer-sticky time">{t('Time')}</div>
          {spans.map((span) => (
            <div key={span.unit.id} className="viewer-time viewer-sticky">
              {timecode(span.startPage)}
            </div>
          ))}
          <div className="viewer-time viewer-sticky tail" />

          {/* The markers, above the scenes: acts in a script, chapters in a
              book, each at the point it starts. A commercial has neither. */}
          {shortForm ? null : (
            <>
          <div className="row-head viewer-sticky marks">{t('Markers')}</div>
          {spans.map((span) => {
            const placed = marks.get(span.unit.id as string);
            if (!placed) return <div key={span.unit.id} className="viewer-mark viewer-sticky" />;
            const leaf = leaves && placed.marker.page.include;
            return (
              <button
                type="button"
                key={span.unit.id}
                className={`viewer-mark viewer-sticky set${leaf ? ' has-page' : ''}`}
                aria-label={`Marker: ${[placed.label, placed.marker.title].filter(Boolean).join(' — ')}`}
                title={
                  leaves
                    ? t('{title} — open it to design the page it starts with', { title: placed.label || placed.marker.title })
                    : t('{title} — open it for its notes', { title: placed.label || placed.marker.title })
                }
                onClick={() => onOpenMarker?.(placed.marker.id)}
              >
                <span className="viewer-mark-flag">
                  {/* A story in a collection has no label of its own, only a
                      title (addendum 22 §2), so the parts are joined rather
                      than the title hung off a label that may be empty. */}
                  {[placed.label, placed.marker.title].filter(Boolean).join(' · ')}
                  {leaf ? ' ◲' : ''}
                </span>
              </button>
            );
          })}
          <div className="viewer-mark viewer-sticky tail" />
            </>
          )}

          <div className="row-head viewer-sticky scenes">{noun}</div>
          {spans.map((span) => {
            const dim = isolatedScenes && !isolatedScenes.has(span.index) ? ' dim' : '';
            const here = span.unit.id === selectedUnitId ? ' playhead' : '';
            const off = span.unit.inScript ? '' : ' off';
            return (
              <button
                type="button"
                key={span.unit.id}
                className={`viewer-scene viewer-sticky${dim}${here}${off}`}
                /**
                 * **The chapter first** (addendum 02 §4d, Ken's *same in the
                 * timeline and viewer*). On a compressed board the label is
                 * a few pixels wide and the hover is the only way to read
                 * what a block is, so it says where in the book this falls
                 * before it says how long it is.
                 */
                title={describeSpanAt(file, span.unit.id as string, timecode(span.pages))}
                onClick={() => pick(span)}
              >
                <span className="viewer-scene-label muted">{span.unit.sequenceLabel || span.index + 1}</span>
                <span className="viewer-scene-title">{span.unit.title || t('Untitled')}</span>
              </button>
            );
          })}
          <div className="viewer-scene viewer-sticky tail" />

          {/*
            Every character, one track each in their own colour, filled in the
            scenes they speak in — who is in what, in one look. Under a
            heading that folds them away, because a large cast is a lot of
            rows and the scenes above them are what most of the work is about.
          */}
          {castRows.length > 0 ? (
            <>
              <div className="row-head viewer-sticky viewer-cast-head">
                <button
                  type="button"
                  className="ghost twisty"
                  aria-expanded={castOpen}
                  aria-label={castOpen ? t('Hide the characters') : t('Show the characters')}
                  onClick={() => setCastOpen(!castOpen)}
                >
                  {castOpen ? '▾' : '▸'}
                </button>
                <span>{t('Characters')}</span>
                <span className="count muted">{castRows.length}</span>
              </div>
              <div className="viewer-cast-rule" style={{ gridColumn: `span ${spans.length + 1}` }} />
              {castOpen ? castRows.map((row) => <Row key={row.key} row={row} spans={spans} onPick={pick} />) : null}
            </>
          ) : null}

          {themeRows.map((row) => (
            <Row key={row.key} row={row} spans={spans} onPick={pick} />
          ))}

          {rows.length === 0 && !shortForm ? (
            <>
              <div className="row-head">{t('Threads')}</div>
              <p className="muted viewer-empty" style={{ gridColumn: `span ${spans.length + 1}` }}>
                {tr('Characters appear here as they speak, and themes as they are linked to {nounsFor}.', { nounsFor: nounsFor(file.project.format).unitPlural.toLowerCase() })}
              </p>
            </>
          ) : null}

          {/* Nobody tracks a character's arc across a thirty (addendum 05 §3). */}
          {shortForm ? null : (
            <>
              <div className="row-head">{t('Links')}</div>
              <LinksRow arcs={arcs} widths={widths} spans={spans} onOpenLink={onOpenLink} />
              <div className="viewer-links tail" />
            </>
          )}
        </div>
      </div>
    </section>
  );
}

function Row({
  row,
  spans,
  onPick,
}: {
  row: { kind: 'character' | 'theme'; name: string; color: string; indexes: Set<number> };
  spans: StorySpan[];
  onPick(span: StorySpan): void;
}) {
  return (
    <>
      <div className={`row-head viewer-thread-head ${row.kind}`} style={{ borderLeftColor: row.color }} title={row.name}>
        <span className="dot" style={{ background: row.color }} aria-hidden="true" />
        <span className="viewer-thread-name">{row.name}</span>
      </div>
      {spans.map((span) => {
        const present = row.indexes.has(span.index);
        return (
          <div key={span.unit.id} className={present ? 'viewer-cell on' : 'viewer-cell'}>
            {present ? (
              <button
                type="button"
                className="viewer-bar"
                style={{ background: row.color }}
                aria-label={span.unit.title ? t('{name} in {title}', { name: row.name, title: span.unit.title }) : t('{name} in untitled', { name: row.name })}
                title={`${row.name} · ${span.unit.title || t('Untitled')}`}
                onClick={() => onPick(span)}
              />
            ) : null}
          </div>
        );
      })}
      <div className="viewer-cell tail" />
    </>
  );
}

/**
 * The links the writer has drawn between objects, as curves from the scene
 * one end falls in to the scene the other does. Clicking one opens Research
 * ▸ Links at that link (from Ken: *instead of removing it when you click it,
 * it needs to take you to the research page*); removing is done there.
 */
function LinksRow({
  arcs,
  widths,
  spans,
  onOpenLink,
}: {
  arcs: TimelineArc[];
  widths: number[];
  spans: StorySpan[];
  onOpenLink?: ((linkId: string) => void) | undefined;
}) {
  if (spans.length === 0) return <div className="viewer-links" />;
  const links = arcs.filter((arc) => arc.kind === 'link');
  const total = widths.reduce((sum, width) => sum + width, 0);
  const starts: number[] = [];
  let x = 0;
  for (const width of widths) {
    starts.push(x);
    x += width;
  }
  const centre = (index: number) => (starts[index] ?? 0) + Math.min((widths[index] ?? 0) / 2, 60);
  const baseline = LINKS_HEIGHT - 8;

  return (
    <div className="viewer-links" style={{ gridColumn: `span ${spans.length}` }}>
      <svg width={total} height={LINKS_HEIGHT} viewBox={`0 0 ${total} ${LINKS_HEIGHT}`} role="list" aria-label={t('Links between objects')}>
        {links.map((arc) => {
          const from = centre(arc.fromIndex);
          const to = centre(arc.toIndex as number);
          const lift = Math.min(LINKS_HEIGHT - 10, 16 + Math.abs(to - from) / 12);
          return (
            <g key={arc.id} className="arc link" role="listitem" onClick={() => onOpenLink?.(arc.id as string)} style={{ cursor: 'pointer' }}>
              <path d={`M ${from} ${baseline} C ${from} ${baseline - lift}, ${to} ${baseline - lift}, ${to} ${baseline}`} />
              <circle cx={from} cy={baseline} r={3} />
              <circle cx={to} cy={baseline} r={3} className="land" />
              <title>{t('{label} — click to see it in Research ▸ Links', { label: arc.label })}</title>
            </g>
          );
        })}
        {links.length === 0 ? (
          <text x={8} y={baseline - 4} className="thread-label">
            {t('Nothing linked yet')}
          </text>
        ) : null}
      </svg>
    </div>
  );
}
