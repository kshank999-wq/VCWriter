import { nounsFor } from './formats.js';
import { placedMarkers } from './markers.js';
import type { ProjectFile } from './project-file.js';
import { unitsInStoryOrder } from './selectors.js';
import type { StorySpan } from './story-layout.js';
import { spanWidth } from './story-layout.js';

/**
 * **How far the timeline and the tracks zoom, and what a block says when it
 * is too small to read** (addendum 02 §4d, from Ken: *the zoom needs to be
 * able to compress it even more… all the way down to where you can see
 * everything on the screen. And then you can zoom it all the way out to where
 * it's really big, to where you can see all the beats. Right now, you can
 * make the beats stretch way out, which is not needed… And when you hover
 * over, it'll give you the chapter*).
 *
 * ## What was measured
 *
 * The slider ran **40 to 600 pixels a page** at both ends of the workspace,
 * and three things made the compressed end useless:
 *
 * - `spanWidth` put a **fixed 40-pixel floor** under every scene, so forty
 *   chapters could not be drawn in less than 1,600 pixels however far the
 *   slider went — in a 773-pixel stage, *everything on the screen* was
 *   arithmetically impossible.
 * - the tracks widened a scene to hold its **beat columns at 132 pixels
 *   each**, a floor that did not scale with the zoom at all, so a scene with
 *   six beats could not be drawn narrower than 408 pixels at any zoom.
 * - and 600 a page is a scene two screens wide, which is the stretch he says
 *   is not needed.
 *
 * So this is not a new mechanism; it is the **range being wrong at both
 * ends** and two floors that do not belong at the compressed one.
 */

// ---------------------------------------------------------------------------
// The range
// ---------------------------------------------------------------------------

/**
 * **The compressed end is a map rather than a reading.** Four pixels a page
 * draws a four-hundred-page novel in sixteen hundred, which is a long book on
 * one screen — nothing on it is legible and nothing is meant to be, which is
 * what the hover is for.
 */
export const ZOOM_FLOOR = 4;

/**
 * **The expanded end, corrected** (§4e, from Ken after tech-checking the stage
 * play: *the Zoom feature needs to be corrected in all of them… you can zoom
 * out and make it wide, or you can zoom in and make it to where it's flat, to
 * where you can barely see it*).
 *
 * §4d put this at 240 and the measurement says why that read as a zoom that
 * only shrinks: **the default sits at 160–180**, so dragging left ran forty
 * times smaller and dragging right moved barely half as big again. A range is
 * not a range if one end is where you already are.
 *
 * And §4d's reason for 240 was **protecting the wrong thing**. Its argument
 * was that past there *the block is stretched beyond what its beats need and
 * the extra is white* — which is about **beats**, and a beat is already held
 * by `BEAT_CHIP_MAX`: a chip is a chip whatever room the block has, measured
 * at 2,089 pixels across before that cap existed. So the cap on the whole axis
 * was belt and braces, and what it cost is the only end a writer reads words
 * at. The block may be as wide as the writer wants it; the chips in it stay
 * the size they can be read at.
 *
 * It is one number in the domain, so **every module is corrected at once** —
 * the screenplay, the stage play, the series, the novel and the book all read
 * this, which is what *check all the modules* asks for and the reason there is
 * one constant rather than a slider per board (§4d's own argument).
 */
export const ZOOM_CEILING = 1200;

export const clampZoom = (zoom: number): number =>
  Math.min(ZOOM_CEILING, Math.max(ZOOM_FLOOR, Math.round(zoom)));

/**
 * **The size that fits is a reading** (addendum 20 §9e, in a fourth room; and
 * addendum 15 §15's *whole story means the whole story fits*).
 *
 * What fits depends on the book and on the window, so it is worked out from
 * the measured stage every time rather than stored — widen the pane, or
 * write another chapter, and *Fit* means something else with nothing run.
 *
 * `across` is the room left for the blocks once the sticky head and whatever
 * the stage reserves are taken off. A book too long to fit even at the floor
 * lands on the floor, which is as near as the screen can come and is still
 * the most of it anybody can be shown.
 */
export const fitZoom = (spans: readonly StorySpan[], across: number): number => {
  if (spans.length === 0 || across <= 0) return ZOOM_CEILING;
  const pages = spans.reduce((total, span) => total + Math.max(span.pages, 0.5), 0);
  if (pages <= 0) return ZOOM_CEILING;
  return clampZoom(Math.floor(across / pages));
};

/** Whether a zoom is the one that fits, within the rounding. */
export const fitsAt = (zoom: number, spans: readonly StorySpan[], across: number): boolean =>
  Math.abs(clampZoom(zoom) - fitZoom(spans, across)) <= 1;

// ---------------------------------------------------------------------------
// When the beats stop being chips
// ---------------------------------------------------------------------------

/**
 * **A beat is a chip while there is room for one and a tick when there is
 * not.**
 *
 * The tracks widened a scene to hold its beat columns, which is right while a
 * writer is reading beats and is exactly what stopped the board compressing.
 * Below this the block takes its page width alone and the beats are drawn as
 * marks — still every beat, still in order, still carrying its colour and its
 * status, and still answering the hover (§4c), which is the half that makes a
 * compressed board usable rather than merely small.
 *
 * **It is read off the block's own width rather than off the zoom**, which
 * the first draft got wrong and driving the real board caught: a global
 * threshold is a claim that every scene is the same length, and on a novel
 * imported a chapter to a section an 8-page block drew ticks at a zoom where
 * it had three hundred pixels to spare. A long chapter showing its beats
 * beside a two-line scene showing ticks is not two vocabularies, it is the
 * truth about the two of them.
 *
 * The width it asks about is the scene's **page** width, before the tracks'
 * own beat floor is applied — or the question would answer itself.
 */
export const BEAT_CHIP_MIN = 90;

export const beatsAreChips = (spanPixels: number): boolean => spanPixels >= BEAT_CHIP_MIN;

/**
 * How wide a beat chip may be drawn, whatever room the block has.
 *
 * Ken's *right now, you can make the beats stretch way out, which is not
 * needed. You just need to be able to read them*: measured at the top of the
 * slider a single beat was **2,089 pixels** across, one chip filling a
 * chapter. A block scales with its pages because that is the axis; **a chip
 * is a chip**, and past a couple of hundred pixels there is nothing more of
 * it to read.
 */
export const BEAT_CHIP_MAX = 180;

// ---------------------------------------------------------------------------
// What it is, when you cannot read it
// ---------------------------------------------------------------------------

/**
 * Which division a scene falls in — *the chapter*, in Ken's words — read as
 * the marker at or before it in the story order, which is `divisionSpan`'s
 * own rule seen from the other end. Null before the first marker, a scene
 * standing in front of chapter one being in no chapter rather than in a
 * made-up one.
 */
export const divisionAt = (file: ProjectFile, unitId: string): string | null => {
  const order = unitsInStoryOrder(file);
  const index = order.findIndex((unit) => (unit.id as string) === unitId);
  if (index === -1) return null;
  const marked = placedMarkers(file).filter((one) => one.unitIndex <= index);
  const nearest = marked[marked.length - 1];
  if (!nearest) return null;
  const title = nearest.marker.title.trim();
  if (nearest.label && title) return `${nearest.label} — ${title}`;
  return nearest.label || title || null;
};

/**
 * **What this block is, for a hover** (Ken: *if it's too compressed to see
 * it, if you hover over it, it will give you that chapter heading*).
 *
 * The chapter first, because that is what he asked for and what a compressed
 * board loses first; then what the scene is called, in the format's own noun.
 * The keys follow, because §4c's rule is **one hover, one answer** — the
 * block's title said how to click it and nothing about what it was, so a
 * second tooltip beside this one would be the fault that section removed.
 */
export const describeSpanAt = (file: ProjectFile, unitId: string, keys?: string): string => {
  const nouns = nounsFor(file.project.format);
  const unit = unitsInStoryOrder(file).find((one) => (one.id as string) === unitId);
  const name = unit?.title.trim() ?? '';
  const where = divisionAt(file, unitId);
  /**
   * **Not the same name twice.** On a novel a chapter marker sits on the
   * unit the chapter opens with, and that unit is called what the chapter is
   * called — so the first draft read *Chapter 3 — Lantern · Chapter:
   * Lantern*, one answer said twice on one line, which is addendum 28 §4a's
   * fault in a tooltip. Where the division already names it, the division
   * line is the whole of it.
   */
  const named = name.length > 0 ? name : 'Untitled';
  const repeats = Boolean(where) && name.length > 0 && where!.toLowerCase().endsWith(name.toLowerCase());
  const said = [where, repeats ? null : `${nouns.unit}: ${named}`]
    .filter((part): part is string => Boolean(part))
    .join(' · ');
  return keys ? `${said} · ${keys}` : said;
};

/** How wide a scene is drawn at a zoom, before the tracks' own beat floor. */
export const spanAt = (span: StorySpan, zoom: number): number => spanWidth(span, zoom);

// ---------------------------------------------------------------------------
// Down the lane
// ---------------------------------------------------------------------------

/**
 * **The vertical zoom** (addendum 02 §4e, from Ken: *we need a vertical zoom
 * for the chapter lanes. basically it'll just keep building the beats, the
 * sections, the subsections down for each chapter. It won't wrap*).
 *
 * The horizontal zoom says how many pixels a **page** is worth, and until now
 * that was the only axis there was: a scene's beats stacked five deep and then
 * **wrapped into a second column**, which widened the block
 * (`DEFAULT_BEATS_PER_COLUMN`, and `beatsWidth` added 132 pixels for each
 * column past the first). So a chapter with twelve beats was drawn three times
 * wider than its pages, every track below it was pushed out to match, and the
 * one thing a writer could not do was read the beats down.
 *
 * **A lane grows down, never across.** Wrapping is gone rather than made
 * optional — a block's width is its pages and nothing else, which is what
 * makes the tracks line up by story position at all — and this is the number
 * that says how tall each beat is drawn. It is the vertical twin of
 * `pixelsPerPage`, and the two together are Ken's *zoom fat and zoom flat*.
 *
 * The floor is a **tick you can still count** and the ceiling is a row with
 * room for a line of type under its name; past that a beat is not more
 * readable, it is only taller, which is `BEAT_CHIP_MAX`'s own argument turned
 * on its side.
 */
export const LANE_FLOOR = 6;
export const LANE_CEILING = 64;
export const LANE_DEFAULT = 36;

export const clampLane = (height: number): number =>
  Math.min(LANE_CEILING, Math.max(LANE_FLOOR, Math.round(height)));

/**
 * Whether a beat drawn this tall can carry its name.
 *
 * `beatsAreChips` asks the same question of the width, and both are read off
 * the drawn size rather than off the slider for its reason: what a beat can
 * say is a fact about the box it is in.
 */
export const LANE_READABLE = 14;

export const laneCarriesWords = (height: number): boolean => clampLane(height) >= LANE_READABLE;

/**
 * **How wide the beats are drawn in a scene** (addendum 02 §4f, from Ken:
 * *we need to be able to drag the beat out wider to read it. There's plenty
 * of room in the scene to do it*).
 *
 * `BEAT_CHIP_MAX` capped every beat at 180 pixels because a chip that filled
 * a whole chapter at the top of the zoom was 2,089 pixels of nothing (§4d).
 * That cap was a constant, so a long beat title stayed cut off however much
 * room its scene had. It is the **default** now, and the writer drags it wider
 * or narrower; one width for every scene on the board, like the lane height,
 * so the beats stay lined up down the tracks.
 *
 * It never runs past its scene: the block is the limit, which is what *fit
 * the box* asks. So the ceiling only says how far a drag may go, and in a
 * scene narrower than it the beats simply fill the scene.
 */
export const BEAT_WIDTH_FLOOR = 90;
export const BEAT_WIDTH_CEILING = 1200;

export const clampBeatWidth = (width: number): number =>
  Math.min(BEAT_WIDTH_CEILING, Math.max(BEAT_WIDTH_FLOOR, Math.round(width)));

/**
 * The zoom at which a beat chip is drawn at the full width the writer set.
 * It is the board's own starting zoom, so nothing changes at the default.
 */
export const CHIP_FULL_ZOOM = 160;

/**
 * **How wide a beat chip is drawn at a zoom: the same in every scene**
 * (from Ken: *the zoom is still wonky and zooms sections and beats
 * unevenly*).
 *
 * A chip was the writer's width, cut down to whatever room its scene had, and
 * a scene was as wide as its pages. So zooming out squeezed an unwritten
 * section's chips to *1…* while a written one beside it kept *1.1.1 You want
 * to…*: two sizes of one thing on one board. Now a chip scales with the zoom
 * like everything else — the writer's width at the board's starting zoom and
 * above, proportionally smaller below — and is the same width wherever it is.
 */
export const chipWidthAt = (zoom: number, beatWidth: number): number =>
  Math.round(clampBeatWidth(beatWidth) * Math.min(1, clampZoom(zoom) / CHIP_FULL_ZOOM));

/**
 * How wide a scene is drawn: its pages, and never narrower than one column of
 * its beat chips while chips are being drawn — so every scene's beats read
 * the same. Once the chips are too small to read they become ticks, and the
 * scene takes its page width alone, which is what lets *Fit* draw the whole
 * book.
 */
export const blockWidthAt = (span: StorySpan, zoom: number, beatWidth: number, beatCount: number): number => {
  const pages = spanWidth(span, zoom);
  if (beatCount <= 0) return pages;
  return Math.max(pages, Math.round(chipFloorAt(zoom, beatWidth)));
};

/**
 * **The chip column's floor grows with the zoom, all the way** (from Ken: *when
 * you try to make it small enough to fit on the screen, it snaps really small
 * and then snaps at a point where it's just multiple screens… you should be
 * able to smoothly zoom it in and out without any jumps*).
 *
 * A scene was as wide as its chip column while chips were drawn and its page
 * width alone once they were not, so at one zoom every short scene jumped
 * together; and with the chips at full size the floor stopped growing, so a
 * stretch of the slider changed nothing. The floor is now in proportion to the
 * zoom everywhere — a column at `CHIP_FULL_ZOOM`, half one at half of it, and
 * wider than the chips beyond — so the board follows the slider evenly, and
 * always has room for the chips it draws.
 */
export const chipFloorAt = (zoom: number, beatWidth: number): number =>
  ((clampBeatWidth(beatWidth) + BLOCK_BEAT_PADDING) * clampZoom(zoom)) / CHIP_FULL_ZOOM;

/**
 * **The zoom that fits, measured rather than assumed** (same request). The
 * widest zoom at which `widthAt` — the board's real width at a zoom, floors
 * and all — still fits `across`. Width only grows with the zoom, so halving
 * the range finds it; a board too long to fit even at the floor gets the floor.
 */
export const fitZoomFor = (widthAt: (zoom: number) => number, across: number): number => {
  if (across <= 0) return ZOOM_FLOOR;
  let low = ZOOM_FLOOR;
  let high = ZOOM_CEILING;
  if (widthAt(high) <= across) return high;
  if (widthAt(low) > across) return low;
  while (high - low > 1) {
    const mid = Math.floor((low + high) / 2);
    if (widthAt(mid) <= across) low = mid;
    else high = mid;
  }
  return low;
};

/** The block's own padding either side of its beat column, in pixels. */
export const BLOCK_BEAT_PADDING = 10;

/**
 * How tall a scene's block stands, given its beats.
 *
 * **The lane is as tall as what is in it**, so a chapter of twenty beats is a
 * tall lane and a two-beat scene beside it is short — which is the truth about
 * the two of them, and the same argument §4d made about width. Nothing is
 * stored: adding a beat makes the lane taller with nothing run.
 */
export const laneHeight = (beats: number, height: number, floor = 0): number =>
  Math.max(floor, beats * clampLane(height));

// ---------------------------------------------------------------------------
// The sliders, centred on the default view
// ---------------------------------------------------------------------------

/**
 * **The default view sits in the middle of every zoom slider** (from Ken:
 * *this should be the default view. The zooms should be centred at this view,
 * not to one end or the other… it can stretch one way or the other, collapse
 * it, and it doesn't need to collapse all the way to where it's so skinny you
 * can't see it*).
 *
 * A slider is drawn over `SLIDER_STEPS`; its left half runs from a readable
 * floor up to the default, its right half from the default up to the
 * ceiling. So the default is always the centre whatever the two ranges are,
 * and the slider's far left is still something you can read. *Fit* may go
 * smaller than the slider's floor; the thumb then rests at the left end.
 */
export const SLIDER_STEPS = 1000;

/** The plot tracks' default zoom, pixels a page, and its readable floor on the slider. */
export const TRACK_ZOOM_DEFAULT = 400;
export const VIEWER_ZOOM_DEFAULT = 360;
export const ZOOM_SLIDER_FLOOR = 40;
/** The lane slider's readable floor: below it a beat is a sliver. */
export const LANE_SLIDER_FLOOR = 12;

/** Where a value stands on a slider centred on `centre`. */
export const sliderAt = (value: number, low: number, centre: number, high: number): number => {
  const half = SLIDER_STEPS / 2;
  if (value <= centre) return Math.max(0, Math.round((half * (value - low)) / Math.max(1, centre - low)));
  return Math.min(SLIDER_STEPS, Math.round(half + (half * (value - centre)) / Math.max(1, high - centre)));
};

/** The value a slider position stands for. */
export const valueAt = (position: number, low: number, centre: number, high: number): number => {
  const half = SLIDER_STEPS / 2;
  const at = Math.max(0, Math.min(SLIDER_STEPS, position));
  return at <= half ? low + ((centre - low) * at) / half : centre + ((high - centre) * (at - half)) / half;
};

// ---------------------------------------------------------------------------
// A board of long sections: the column is the scene
// ---------------------------------------------------------------------------

/**
 * **On a book's board, a section is as wide as its beats** (from Ken, on a
 * short-story collection: *the part with the beats in it is super narrow,
 * and then it has a huge area next to it … it'll stretch to a limit to where
 * you see more of the beat. And then it shrinks to a limit to where it's
 * narrow, but not a sliver*).
 *
 * A script's scene is a page or two, so drawing it as wide as its pages
 * costs nothing and shows its length. A book's section can be forty pages,
 * and its beats only ever build down, so the width the pages asked for was
 * empty board. On a prose board the zoom therefore sizes the beat column
 * itself: the writer's beat width at the default zoom, wider as it zooms in
 * up to a limit, narrower as it zooms out down to a floor that still holds a
 * word or two. The hover card carries the rest of a beat.
 */
export const BEAT_COLUMN_FLOOR = 100;
export const BEAT_COLUMN_CEILING = 420;

export const beatColumnWidthAt = (zoom: number, beatWidth: number): number => {
  const base = clampBeatWidth(beatWidth);
  const ceiling = Math.max(BEAT_COLUMN_CEILING, base);
  return Math.min(ceiling, Math.max(BEAT_COLUMN_FLOOR, Math.round((base * clampZoom(zoom)) / TRACK_ZOOM_DEFAULT)));
};

/** The section's block: its column and the block's padding. */
export const columnBlockWidthAt = (zoom: number, beatWidth: number): number =>
  beatColumnWidthAt(zoom, beatWidth) + BLOCK_BEAT_PADDING;

/**
 * *Fit* on such a board: the zoom at which every section's column fits the
 * room, or the floor where that many sections cannot fit at all (the board
 * then scrolls, at its narrowest readable width).
 */
export const fitColumnZoom = (sections: number, across: number, beatWidth: number): number => {
  if (sections <= 0 || across <= 0) return TRACK_ZOOM_DEFAULT;
  const column = Math.max(BEAT_COLUMN_FLOOR, Math.floor(across / sections) - BLOCK_BEAT_PADDING);
  return clampZoom(Math.floor((column * TRACK_ZOOM_DEFAULT) / clampBeatWidth(beatWidth)));
};
