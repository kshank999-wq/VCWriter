import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * **Rooms and the beat's writer are windows over the program** (from Ken,
 * December 2026: the Mac's red, yellow and green buttons sat over the beat
 * screen and the rooms, so closing them closed VC Writer). Read from the
 * source: the failure is a rule absent, and jsdom lays nothing out.
 */
const css = readFileSync(join(__dirname, '..', 'workspace.css'), 'utf8');

describe('windows over the program', () => {
  it('insets every room below the title bar, except in a window of its own', () => {
    const at = css.indexOf(":root:not([data-window='pane']) :is(.sculptor, .outliner:not(.as-page), .layout-room, .narrmap, .ns-room, .research-room) {");
    expect(at).toBeGreaterThan(-1);
    const rule = css.slice(at, css.indexOf('}', at));
    expect(rule).toMatch(/top:\s*50px/);
    expect(rule).toMatch(/left:\s*40px/);
    expect(rule).toMatch(/border-radius/);
  });

  it('keeps the beat writer smaller than the window', () => {
    const at = css.indexOf('dialog.writer-dialog {\n  /* **A window over the program');
    expect(at).toBeGreaterThan(-1);
    const rule = css.slice(at, css.indexOf('}', at));
    expect(rule).toMatch(/width:\s*min\(1180px, calc\(100vw - 120px\)\)/);
    expect(rule).toMatch(/height:\s*calc\(100vh - 120px\)/);
  });

  it('says no open dialog is part of the title bar’s drag region', () => {
    expect(css).toMatch(/dialog\[open\] \{\s*-webkit-app-region: no-drag;/);
  });
});
