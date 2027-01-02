import { N_, t, useLanguage } from '../i18n';
import { subWords } from '../nouns';
import {
  LANE_CEILING,
  LANE_FLOOR,
  ZOOM_CEILING,
  ZOOM_FLOOR,
  clampLane,
  clampZoom,
  fitZoom,
  fitsAt,
  sliderAt,
  valueAt,
  LANE_DEFAULT,
  LANE_SLIDER_FLOOR,
  SLIDER_STEPS,
  TRACK_ZOOM_DEFAULT,
  ZOOM_SLIDER_FLOOR,
  type ProjectFormat,
  type StorySpan,
} from '@vcwriter/domain';

/**
 * **The zoom, and the press that fits the whole story** (addendum 02 §4d,
 * from Ken: *the zoom needs to be able to compress it even more… all the way
 * down to where you can see everything on the screen*).
 *
 * One control for the plot tracks and the timeline viewer alike, because they
 * are two readings of the same axis and **two sliders with two ranges would
 * be two answers to how far a story may be compressed** — which is what they
 * were, each carrying its own `min={40} max={600}` written out by hand.
 *
 * *Fit* is a **reading** rather than a stored size (addendum 20 §9e in a
 * fourth room): what fits depends on the book and on the window, so widening
 * the pane or writing another chapter makes it mean something else with
 * nothing run. It is **a statement while it holds and a press once it does
 * not**, which is that section's own rule — the same word drawn the same way
 * in both states would be two states that look alike.
 */

export interface TimelineZoomProps {
  zoom: number;
  /** Whose word the lanes are drawn in: a novel's passages, a script's beats. */
  format?: ProjectFormat;
  spans: readonly StorySpan[];
  /**
   * How much room the **blocks** have, in pixels.
   *
   * The parent measures it and hands it over rather than this component
   * looking for a scroller of its own, because the grid, its sticky head and
   * whatever it reserves at the tail are the parent's own layout — a control
   * in the toolbar guessing at them would be a second answer to how wide the
   * board is, free to disagree the first time either changed.
   */
  across: number;
  /** Pixels per second rather than per page, on a short-form board. */
  perSecond?: boolean;
  onZoom(zoom: number): void;
  /**
   * **The other axis** (§4e): how tall a beat is drawn. Beats build down a
   * lane and never wrap, so this says how much of one can be read — Ken's
   * *zoom fat and zoom flat*. Absent where a board has no lanes to grow.
   */
  lane?: number;
  onLane?(height: number): void;
  /** The default zoom, which stands at the slider's centre (from Ken). */
  centre?: number;
  /**
   * What *Fit* means on a board that does not draw by pages (a book's board,
   * where the zoom sizes the beat column): the zoom that fits the room.
   */
  fitTo?(room: number): number;
}

export function TimelineZoom({ zoom, spans, across, perSecond = false, onZoom, lane, onLane, centre = TRACK_ZOOM_DEFAULT, fitTo, format }: TimelineZoomProps) {
  const words = subWords(format);
  useLanguage();
  const room = Math.max(120, across);
  const fitted = fitTo ? fitTo(room) : fitZoom(spans, room);
  // The slider's left end reaches the fit, so dragging all the way left
  // draws the whole story (from Ken) rather than stopping short of it.
  const low = Math.max(ZOOM_FLOOR, Math.min(ZOOM_SLIDER_FLOOR, fitted));
  const fits = fitTo ? Math.abs(clampZoom(zoom) - fitted) <= 1 : fitsAt(zoom, spans, room);

  return (
    <label className="zoom">
      <span className="muted">{t('Zoom')}</span>
      <input
        type="range"
        // **The default view at the centre** (from Ken): the left half runs
        // from a readable floor to the default, the right half on to the
        // ceiling. Fit may go smaller; the thumb then rests at the left end.
        min={0}
        max={SLIDER_STEPS}
        step={1}
        value={sliderAt(clampZoom(zoom), low, centre, ZOOM_CEILING)}
        aria-label={perSecond ? t('Timeline zoom, pixels per second') : t('Timeline zoom, pixels per page')}
        aria-valuetext={`${clampZoom(zoom)} ${perSecond ? 'pixels a second' : 'pixels a page'}`}
        title={t('Drag to stretch or compress the board; the middle is the usual view. Double-click to go back to it.')}
        onDoubleClick={() => onZoom(centre)}
        onChange={(event) => onZoom(clampZoom(valueAt(Number(event.target.value), low, centre, ZOOM_CEILING)))}
      />
      {/* A statement while it holds, a press once it does not — raised rather
          than flat, because pressing it does something here (addendum 20 §9). */}
      {fits ? (
        <span className="muted zoom-fits">{t('Fit')}</span>
      ) : (
        <button type="button" className="zoom-fit" title={t('Draw the whole story in the room there is')} onClick={() => onZoom(fitted)}>
          {t('Fit')}
        </button>
      )}
      {/* The vertical zoom, beside the one it is the twin of rather than in a
          dialog on another screen. **Absent rather than greyed** where the
          host hands nothing down, which is this program's idiom for *this
          board has no lanes*. */}
      {lane !== undefined && onLane ? (
        <>
          <span className="muted zoom-down">{t('Down')}</span>
          <input
            type="range"
            min={0}
            max={SLIDER_STEPS}
            step={1}
            value={sliderAt(clampLane(lane), LANE_SLIDER_FLOOR, LANE_DEFAULT, LANE_CEILING)}
            aria-label={t('Lane zoom, how tall a {sub} is drawn', { sub: words.sub })}
            aria-valuetext={`${clampLane(lane)} pixels`}
            title={t('How tall a {sub} is drawn; the middle is the usual view. Double-click to go back to it.', { sub: words.sub })}
            onDoubleClick={() => onLane(LANE_DEFAULT)}
            onChange={(event) => onLane(clampLane(valueAt(Number(event.target.value), LANE_SLIDER_FLOOR, LANE_DEFAULT, LANE_CEILING)))}
          />
        </>
      ) : null}
    </label>
  );
}
