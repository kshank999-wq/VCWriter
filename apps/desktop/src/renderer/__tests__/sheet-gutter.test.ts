import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * **A page scaled to its column keeps its scrollbar's room** (from Ken,
 * December 2026: the manuscript flickered and would not take a click). The
 * sheet is scaled to the column's width, so a scrollbar that appears narrows
 * the column, shrinks the sheet until it fits, disappears, and widens it
 * again — every frame, on a computer that shows its scrollbars. Read from the
 * source because the failure is an absence, and jsdom draws no scrollbars.
 */
const css = readFileSync(join(__dirname, '..', 'workspace.css'), 'utf8');

const rule = (selector: string): string => {
  const at = css.indexOf(`\n${selector} {`);
  expect(at).toBeGreaterThan(-1);
  return css.slice(at, css.indexOf('}', at));
};

describe('the scaled page', () => {
  it('keeps the scrollbar gutter on the continuous sheet and the page view', () => {
    expect(rule('.script-sheet')).toMatch(/scrollbar-gutter:\s*stable/);
    expect(rule('.script-pages')).toMatch(/scrollbar-gutter:\s*stable/);
  });
});
