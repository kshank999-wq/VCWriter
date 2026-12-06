import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

/**
 * The right-click menu, one component for the whole program (from Ken:
 * *when you select something, you have the tools in a right-click menu to
 * edit it*). The manuscript, the timeline's beats and scenes and the
 * Layout rail all open this at the pointer, so a menu looks and behaves
 * the same wherever it comes up: a press anywhere else closes it, so does
 * a scroll (a menu pinned to a place on the screen is wrong the moment
 * the page moves under it), Escape closes it, and the first item takes
 * focus so the keyboard works.
 *
 * An item that cannot be done right now is **disabled with a reason** in
 * its title, never dropped: *Split the scene here* greyed on a scene's
 * first beat tells the writer why nothing happens. An item that does not
 * apply to this kind of thing at all is absent, per the program's rule.
 */

export interface MenuItem {
  label: string;
  onPick(): void;
  /** Said as the reason, and the item is greyed. */
  disabled?: string | null;
  /**
   * What picking it would do, said under the label — the room's habit of
   * saying before it does, for an item where the answer is not the label
   * (*3 beats become one. Not a word is cut*). A greyed item says its reason
   * here instead, where `disabled`'s hover is easy to miss.
   */
  note?: string | null;
  /** Drawn red: the thing goes. */
  danger?: boolean;
}

/** A label over a group of items: *Synonyms for “walk”*. */
export interface MenuHeading {
  heading: string;
}

/** A rule between groups. */
export type MenuEntry = MenuItem | MenuHeading | 'rule';

export interface ContextMenuProps {
  x: number;
  y: number;
  label: string;
  entries: MenuEntry[];
  onClose(): void;
}

/** Kept on the screen: a menu opened near the right edge opens leftwards. */
const placed = (x: number, y: number, width = 260, height = 320): { left: number; top: number } => {
  const w = typeof window === 'undefined' ? 1600 : window.innerWidth;
  const h = typeof window === 'undefined' ? 1000 : window.innerHeight;
  return { left: Math.max(0, Math.min(x, w - width)), top: Math.max(0, Math.min(y, h - height)) };
};

export function ContextMenu({ x, y, label, entries: given, onClose }: ContextMenuProps) {
  // Lines between groups, never two in a row, nor one at either end: menus are
  // put together from parts, some of them empty.
  const entries = given.filter(
    (entry, index, all) =>
      entry !== 'rule' || (index > 0 && index < all.length - 1 && all[index - 1] !== 'rule'),
  );
  const panel = useRef<HTMLDivElement>(null);
  /**
   * **As long as the window allows, not a scroll** (from Ken, 5 December: *we
   * shouldn't have to scroll down, just make it longer*). Measured once it is
   * drawn: a menu that would run off the bottom moves up until it fits, and
   * only one taller than the whole window scrolls.
   */
  const [lift, setLift] = useState<number | null>(null);
  useLayoutEffect(() => {
    const box = panel.current?.getBoundingClientRect();
    if (!box || typeof window === 'undefined') return;
    const room = window.innerHeight - 8;
    if (box.bottom > room) setLift(Math.max(8, room - box.height));
  }, [x, y, given.length]);
  /** For joining an item to the note under it. */
  const id = useId();

  // The latest close, without re-running the listeners below: an opener that
  // passes a fresh function on every render would otherwise reset them in the
  // middle of a drag on the scroll bar.
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const onClose = () => closeRef.current();
    panel.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus({ preventScroll: true });
    /**
     * **Scrolling the menu never shuts it** (from Ken, 6 December: *if you try
     * to scroll with the middle mouse button, it just closes … if you try to
     * select the scroll bar to scroll down, it just closes*). Whether a press
     * is the menu's is asked of the menu itself, here at the window, rather
     * than trusted to the press stopping on its way out; and while a press or
     * a wheel that began on the menu is under way — the scroll bar dragged,
     * the middle button's autoscroll, a wheel run past the end — no scroll
     * anywhere closes it.
     */
    const inside = (event: Event) => event.target instanceof Node && Boolean(panel.current?.contains(event.target));
    let pressing = false;
    let wheelUntil = 0;
    const away = (event: Event) => {
      if (inside(event)) {
        pressing = true;
        return;
      }
      onClose();
    };
    const released = () => {
      // The autoscroll a middle press starts runs on a moment after the release.
      window.setTimeout(() => {
        pressing = false;
      }, 250);
    };
    const wheeled = (event: Event) => {
      if (inside(event)) wheelUntil = Date.now() + 400;
    };
    window.addEventListener('pointerdown', away, true);
    window.addEventListener('pointerup', released, true);
    window.addEventListener('wheel', wheeled, { capture: true, passive: true });
    window.addEventListener('resize', onClose);
    /**
     * **The menu must not be shut by the scroll that opened it** (addendum 20
     * §9ac, found by driving the Layout room and by no test at all).
     *
     * A press on a button inside a scrolling panel can scroll that panel —
     * the browser does it to bring what has just taken focus into view, and it
     * does it **in the next frame**, after the click has opened the menu and
     * after this effect has run. In Layout the *+ Add* button stands at the
     * top of the rail, so on a rail somebody had scrolled the press queued a
     * jump back to the top, the jump fired this listener, and the menu shut
     * about a frame after it opened. Measured on Ken's own collection:
     * twenty-one items with the rail at the top and **nought** with a page
     * halfway down it chosen, the rail going from 206 to 0 in the same breath.
     *
     * From the writer's chair a menu that flashes and goes is a menu with
     * nothing in it, which is Ken's *in the menu, there's no way to add a
     * chapter page* — and it was true of every menu in the program opened
     * from a panel anybody had scrolled, not only this one. So the guard is
     * the **menu's** rather than each opener's: a scroll still closes it, from
     * the frame after it has settled.
     */
    let watching = false;
    const settle = requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        watching = true;
      }),
    );
    const scrolled = (event: Event) => {
      // Scrolling the menu itself is reading it, not leaving it (from Ken,
      // 5 December: *when I go to scroll down … it just shuts*).
      if (inside(event) || pressing || Date.now() < wheelUntil) return;
      if (watching) onClose();
    };
    window.addEventListener('scroll', scrolled, true);
    return () => {
      cancelAnimationFrame(settle);
      window.removeEventListener('pointerdown', away, true);
      window.removeEventListener('pointerup', released, true);
      window.removeEventListener('wheel', wheeled, { capture: true } as EventListenerOptions);
      window.removeEventListener('scroll', scrolled, true);
      window.removeEventListener('resize', onClose);
    };
  }, []);

  /**
   * **The menu belongs to the window, not to the panel it came out of**
   * (§9ac). It is `position: fixed` and stands where the pointer was, so
   * nothing about it is the rail's — and while it was *drawn inside* the
   * rail, opening it moved that rail's scroll, which fired the listener
   * above and shut the menu about a frame after it opened. Measured: *+ Add*
   * gave twenty-one items with the rail at the top and **nought** with a page
   * halfway down it chosen, which from the writer's chair is the item not
   * being there.
   */
  return createPortal(
    <div
      ref={panel}
      className="context-menu"
      role="menu"
      aria-label={label}
      // A long menu (spelling, synonyms, editing and the screen's own items)
      // scrolls inside the window rather than running off the bottom of it.
      style={(() => {
        const at = placed(x, y);
        return { ...at, ...(lift === null ? {} : { top: lift }), maxHeight: 'calc(100vh - 16px)', overflowY: 'auto' as const, overscrollBehavior: 'contain' as const };
      })()}
      onPointerDown={(event) => event.stopPropagation()}
      onContextMenu={(event) => event.preventDefault()}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          onClose();
          return;
        }
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault();
          const buttons = Array.from(panel.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? []);
          const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
          const next = buttons[(at + (event.key === 'ArrowDown' ? 1 : buttons.length - 1)) % buttons.length];
          next?.focus();
        }
      }}
    >
      {entries.map((entry, index) =>
        entry === 'rule' ? (
          <hr key={`rule-${index}`} className="context-rule" />
        ) : 'heading' in entry ? (
          <div key={`heading-${index}`} className="context-heading" role="presentation">
            {entry.heading}
          </div>
        ) : (
          <button
            key={`${entry.label}-${index}`}
            type="button"
            role="menuitem"
            className={entry.danger ? 'context-item danger' : 'context-item'}
            disabled={Boolean(entry.disabled)}
            title={entry.disabled ?? undefined}
            // The item is still named by its label; the note is a
            // description, so a menu can be found by what its items are
            // called rather than by what they happen to say underneath.
            aria-label={entry.label}
            aria-describedby={entry.disabled || entry.note ? `${id}-note-${index}` : undefined}
            onClick={() => {
              entry.onPick();
              onClose();
            }}
          >
            <span className="context-item-label">{entry.label}</span>
            {entry.disabled || entry.note ? (
              <span className="context-item-note" id={`${id}-note-${index}`}>
                {entry.disabled ?? entry.note}
              </span>
            ) : null}
          </button>
        ),
      )}
    </div>,
    menuHost(),
  );
}

/**
 * **Where the menu is drawn: in the open modal window, if there is one** (from
 * Ken, 21 November: *the right click spell correction is not working*). A
 * subsection's writing screen is a modal `<dialog>`, which the browser draws
 * in its top layer, above everything in the page whatever its z-index. A menu
 * drawn in the page's body opened *behind* it: the spelling suggestions and
 * Add to Dictionary were there, out of sight under the writing. Drawn inside
 * the top-most modal it stands over the writing, where the pointer is.
 */
const menuHost = (): HTMLElement => {
  try {
    const modals = Array.from(document.querySelectorAll('dialog[open]')).filter((one) => one.matches(':modal'));
    return (modals[modals.length - 1] as HTMLElement | undefined) ?? document.body;
  } catch {
    return document.body;
  }
};
