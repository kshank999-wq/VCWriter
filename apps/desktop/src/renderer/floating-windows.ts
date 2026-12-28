/**
 * **Every window can be moved and stretched** (from Ken, December 2026: *all
 * windows need to be draggable so you can see more of what you're doing*).
 *
 * The rooms over the program (Research, Sculptor, Outliner, Layout, the
 * Narrative map, the Note Sorter, the Adaptation page), the beat writer and
 * the adaptation's dialogs and side panels:
 *
 * - **Move**: drag the top bar, anywhere that is not a button or a field.
 * - **Stretch**: drag any edge or corner.
 * - Each kind of window remembers where it was put; double-click the top bar
 *   to put it back where it started.
 *
 * Done once for the whole program, on the windows as they appear, so no
 * component has to know: nothing is added inside them, only their place and
 * size are set. A room popped out to a window of its own fills that window and
 * is left alone.
 */

const KINDS: ReadonlyArray<{ selector: string; key: string }> = [
  { selector: '.adapt-room', key: 'adaptation' },
  { selector: '.research-room', key: 'research' },
  { selector: '.sculptor', key: 'sculptor' },
  { selector: '.outliner:not(.as-page)', key: 'outliner' },
  { selector: '.layout-room', key: 'layout' },
  { selector: '.narrmap', key: 'narrative' },
  { selector: '.ns-room', key: 'sorter' },
  { selector: 'dialog.writer-dialog', key: 'writer' },
  { selector: '.il-panel', key: 'panel' },
  { selector: '.adapt-dialog', key: 'dialog' },
];
const SELECTOR = KINDS.map((one) => one.selector).join(', ');
const EDGE = 6;
/** The edges also catch a few pixels outside the window: the rounded corners are not there to be hit. */
const OUTSIDE = 5;
const BAR = 34;
const MIN_W = 320;
const MIN_H = 220;
const STORE = 'vcwriter.window.';

type Edge = { n: boolean; s: boolean; e: boolean; w: boolean };

const keyOf = (el: Element) => KINDS.find((one) => el.matches(one.selector))?.key ?? 'window';
const interactive = (target: Element) =>
  Boolean(target.closest('button, input, select, textarea, a, label, option, [contenteditable="true"], [role="tab"], [role="button"], [draggable="true"], summary'));

const edgeAt = (el: HTMLElement, x: number, y: number): Edge | null => {
  const box = el.getBoundingClientRect();
  if (x < box.left - OUTSIDE || x > box.right + OUTSIDE || y < box.top - OUTSIDE || y > box.bottom + OUTSIDE) return null;
  // A corner takes a wider square, the rounding included.
  const corner = 14;
  const nearW = x - box.left < EDGE;
  const nearE = box.right - x < EDGE;
  const nearN = y - box.top < EDGE;
  const nearS = box.bottom - y < EDGE;
  const edge = {
    n: nearN || ((nearW || nearE || x - box.left < corner || box.right - x < corner) && y - box.top < corner && (nearW || nearE || nearN)),
    s: nearS || ((x - box.left < corner || box.right - x < corner) && box.bottom - y < corner && (nearW || nearE || nearS)),
    w: nearW || (x - box.left < corner && (y - box.top < corner || box.bottom - y < corner) && (nearN || nearS || nearW)),
    e: nearE || (box.right - x < corner && (y - box.top < corner || box.bottom - y < corner) && (nearN || nearS || nearE)),
  };
  return edge.n || edge.s || edge.e || edge.w ? edge : null;
};

/** The window under the pointer, or whose edge it is just outside: the innermost when one sits in another. */
const windowAt = (target: Element | null, x: number, y: number): HTMLElement | null => {
  const inside = target?.closest<HTMLElement>('[data-floating]');
  if (inside) return inside;
  const all = [...document.querySelectorAll<HTMLElement>('[data-floating]')].filter((one) => {
    const box = one.getBoundingClientRect();
    return box.width > 0 && x >= box.left - OUTSIDE && x <= box.right + OUTSIDE && y >= box.top - OUTSIDE && y <= box.bottom + OUTSIDE;
  });
  return all[all.length - 1] ?? null;
};
const cursorFor = (edge: Edge) =>
  (edge.n && edge.w) || (edge.s && edge.e) ? 'nwse-resize' : (edge.n && edge.e) || (edge.s && edge.w) ? 'nesw-resize' : edge.n || edge.s ? 'ns-resize' : 'ew-resize';

const clamp = (box: { left: number; top: number; width: number; height: number }) => {
  const width = Math.min(Math.max(MIN_W, box.width), window.innerWidth - 8);
  const height = Math.min(Math.max(MIN_H, box.height), window.innerHeight - 8);
  // Always leave the top bar on screen, so it can be got hold of again.
  const left = Math.min(Math.max(box.left, 8 - width + 80), window.innerWidth - 80);
  const top = Math.min(Math.max(box.top, 0), window.innerHeight - BAR);
  return { left, top, width, height };
};

const place = (el: HTMLElement, box: { left: number; top: number; width: number; height: number }) => {
  const { left, top, width, height } = clamp(box);
  Object.assign(el.style, {
    position: 'fixed',
    left: `${left}px`,
    top: `${top}px`,
    width: `${width}px`,
    height: `${height}px`,
    right: 'auto',
    bottom: 'auto',
    margin: '0',
    transform: 'none',
    maxWidth: 'none',
    maxHeight: 'none',
  });
};

const forget = (el: HTMLElement) => {
  for (const prop of ['position', 'left', 'top', 'width', 'height', 'right', 'bottom', 'margin', 'transform', 'maxWidth', 'maxHeight'] as const) el.style[prop] = '';
};

const restore = (el: HTMLElement) => {
  try {
    const saved = window.localStorage.getItem(STORE + keyOf(el));
    if (saved) place(el, JSON.parse(saved));
  } catch {
    // A preference that cannot be read is no reason to stop.
  }
};

const save = (el: HTMLElement) => {
  const box = el.getBoundingClientRect();
  try {
    window.localStorage.setItem(STORE + keyOf(el), JSON.stringify({ left: box.left, top: box.top, width: box.width, height: box.height }));
  } catch {
    // Not remembered, still moved.
  }
};

/** Start watching. Returns the way to stop. */
export const installFloatingWindows = (): (() => void) => {
  if (typeof document === 'undefined' || document.documentElement.dataset.window === 'pane') return () => undefined;
  const seen = new WeakSet<Element>();
  const adopt = () => {
    for (const el of document.querySelectorAll<HTMLElement>(SELECTOR)) {
      if (seen.has(el) || el.closest('[data-window="pane"]')) continue;
      seen.add(el);
      el.dataset.floating = keyOf(el);
      restore(el);
    }
  };
  const observer = new MutationObserver(adopt);
  observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['open', 'class'] });
  adopt();

  let drag: { el: HTMLElement; mode: 'move' | Edge; x: number; y: number; box: DOMRect; id: number } | null = null;

  const hover = (event: PointerEvent) => {
    if (drag) return;
    const target = event.target as Element | null;
    const el = windowAt(target, event.clientX, event.clientY);
    document.querySelectorAll<HTMLElement>('[data-floating]').forEach((one) => {
      if (one !== el && one.style.cursor) one.style.cursor = '';
    });
    if (!el) return;
    const edge = edgeAt(el, event.clientX, event.clientY);
    el.style.cursor = edge ? cursorFor(edge) : '';
    // Just outside the window the cursor belongs to what is under it: say so there too.
    if (target && !el.contains(target)) document.body.style.cursor = edge ? cursorFor(edge) : '';
    else if (document.body.style.cursor) document.body.style.cursor = '';
  };

  const down = (event: PointerEvent) => {
    if (event.button !== 0) return;
    const target = event.target as Element | null;
    const el = windowAt(target, event.clientX, event.clientY);
    if (!el) return;
    const edge = edgeAt(el, event.clientX, event.clientY);
    const box = el.getBoundingClientRect();
    const inBar = el.contains(target) && event.clientY - box.top < BAR && !interactive(target!);
    if (!edge && !inBar) return;
    event.preventDefault();
    event.stopPropagation();
    drag = { el, mode: edge ?? 'move', x: event.clientX, y: event.clientY, box, id: event.pointerId };
    document.body.classList.add('fw-dragging');
  };

  const move = (event: PointerEvent) => {
    if (!drag || event.pointerId !== drag.id) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    const { box } = drag;
    if (drag.mode === 'move') {
      place(drag.el, { left: box.left + dx, top: box.top + dy, width: box.width, height: box.height });
      return;
    }
    const edge = drag.mode;
    let { left, top, width, height } = box;
    if (edge.e) width = box.width + dx;
    if (edge.s) height = box.height + dy;
    if (edge.w) {
      width = Math.max(MIN_W, box.width - dx);
      left = box.right - width;
    }
    if (edge.n) {
      height = Math.max(MIN_H, box.height - dy);
      top = box.bottom - height;
    }
    place(drag.el, { left, top, width, height });
  };

  const up = (event: PointerEvent) => {
    if (!drag || event.pointerId !== drag.id) return;
    save(drag.el);
    drag = null;
    document.body.classList.remove('fw-dragging');
    document.body.style.cursor = '';
  };

  const reset = (event: MouseEvent) => {
    const target = event.target as Element | null;
    const el = target?.closest<HTMLElement>('[data-floating]');
    if (!el || interactive(target!) || event.clientY - el.getBoundingClientRect().top >= BAR) return;
    forget(el);
    try {
      window.localStorage.removeItem(STORE + keyOf(el));
    } catch {
      // Nothing to forget.
    }
  };

  const keepOnScreen = () => {
    document.querySelectorAll<HTMLElement>('[data-floating]').forEach((el) => {
      if (el.style.left) place(el, el.getBoundingClientRect());
    });
  };

  window.addEventListener('pointermove', hover, true);
  window.addEventListener('pointerdown', down, true);
  window.addEventListener('pointermove', move, true);
  window.addEventListener('pointerup', up, true);
  window.addEventListener('pointercancel', up, true);
  window.addEventListener('dblclick', reset, true);
  window.addEventListener('resize', keepOnScreen);
  return () => {
    observer.disconnect();
    window.removeEventListener('pointermove', hover, true);
    window.removeEventListener('pointerdown', down, true);
    window.removeEventListener('pointermove', move, true);
    window.removeEventListener('pointerup', up, true);
    window.removeEventListener('pointercancel', up, true);
    window.removeEventListener('dblclick', reset, true);
    window.removeEventListener('resize', keepOnScreen);
  };
};
