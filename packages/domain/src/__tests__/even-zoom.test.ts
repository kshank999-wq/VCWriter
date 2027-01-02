import { describe, expect, it } from 'vitest';
import { BEAT_CHIP_MIN, CHIP_FULL_ZOOM, ZOOM_FLOOR, blockWidthAt, chipWidthAt, fitZoomFor, spanWidth, type StorySpan } from '../index.js';

/**
 * The zoom scales sections and beats evenly (from Ken: *the zoom is still
 * wonky and zooms sections and beats unevenly*).
 */
const span = (pages: number) => ({ pages }) as unknown as StorySpan;

describe('an even zoom', () => {
  it('draws a chip at the writer’s width at the starting zoom and above, smaller below', () => {
    expect(chipWidthAt(CHIP_FULL_ZOOM, 180)).toBe(180);
    expect(chipWidthAt(400, 180)).toBe(180);
    expect(chipWidthAt(CHIP_FULL_ZOOM / 2, 180)).toBe(90);
  });

  it('gives an unwritten section room for its chips, the same as a written one', () => {
    const zoom = 120;
    const chip = chipWidthAt(zoom, 180);
    expect(chip).toBeGreaterThanOrEqual(BEAT_CHIP_MIN);
    // Half a page of nothing would be 60px; it has room for its chip column.
    expect(blockWidthAt(span(0), zoom, 180, 4)).toBeGreaterThanOrEqual(chip);
    // Three pages are wider than a chip column, so the pages decide.
    expect(blockWidthAt(span(3), zoom, 180, 3)).toBe(spanWidth(span(3), zoom));
  });

  it('narrows to almost nothing at the floor, so the book still fits', () => {
    expect(blockWidthAt(span(0), ZOOM_FLOOR, 180, 4)).toBeLessThan(10);
  });

  it('keeps growing once the chips are full size, so no stretch of the slider does nothing', () => {
    expect(blockWidthAt(span(0), CHIP_FULL_ZOOM * 2, 180, 4)).toBeGreaterThan(blockWidthAt(span(0), CHIP_FULL_ZOOM, 180, 4) + 100);
  });

  it('narrows every scene smoothly as the zoom falls, with no jump where chips give way to ticks', () => {
    const total = (zoom: number) => [0, 0.25, 0.5, 1, 3].reduce((sum, pages) => sum + blockWidthAt(span(pages), zoom, 180, 3), 0);
    let before = total(ZOOM_FLOOR);
    for (let zoom = ZOOM_FLOOR + 1; zoom <= 600; zoom += 1) {
      const now = total(zoom);
      expect(now).toBeGreaterThan(before);
      // One step of the zoom never moves the board by more than a few pixels a scene.
      expect(now - before).toBeLessThanOrEqual(5 * 8);
      before = now;
    }
  });

  it('fits by measuring the real board', () => {
    const spans = Array.from({ length: 24 }, () => span(0.25));
    const widthAt = (zoom: number) => spans.reduce((sum, one) => sum + blockWidthAt(one, zoom, 180, 3), 0);
    const fit = fitZoomFor(widthAt, 1400);
    expect(widthAt(fit)).toBeLessThanOrEqual(1400);
    expect(widthAt(fit + 1)).toBeGreaterThan(1400);
  });
});
