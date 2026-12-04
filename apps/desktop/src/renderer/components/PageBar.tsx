import { N_, t, useLanguage } from '../i18n';

export type View = 'home' | 'outline' | 'write' | 'preview' | 'editor' | 'readback' | 'account' | 'recovery';

/** Research and setups are tabs of the master panel now (addendum 02 §6). */
export const VIEWS: ReadonlyArray<{ id: View; label: string }> = [
  // First, because it is the project rather than a tool for working on it
  // (master spec §4). It is not the page the application opens on: a writer
  // opening a file wants the writing, not a dashboard about it.
  { id: 'home', label: N_('Home') },
  // A book's outline, before its writing, and the page a book opens on
  // (addendum 19 §5): a textbook is planned before it is written. On every
  // other format the Outliner is a room, and this page is not on the bar.
  { id: 'outline', label: N_('Outline') },
  { id: 'write', label: N_('Write') },
  { id: 'preview', label: N_('Preview') },
  { id: 'editor', label: N_('Editors') },
  { id: 'readback', label: N_('Read back') },
];

/** A room offered on the bar: Research, Notes, Sculptor, Outliner, Focus. */
export interface BarRoom {
  id: string;
  label: string;
  title: string;
  onOpen(): void;
  active?: boolean;
}

interface PageBarProps {
  view: View;
  onSelect(view: View): void;
  /** A count to show after a page's name: unread research, open setups, conflicts. */
  counts: Partial<Record<View, number>>;
  /**
   * Pages that are in a window of their own (addendum 02 §8).
   *
   * Marked rather than removed: a page taken to another monitor is still a
   * page of this project, and a writer who cannot find *Editors* on the bar
   * would conclude the build had lost it. Choosing it raises that window,
   * which the workspace arranges — this only says which.
   */
  out?: readonly View[];
  /**
   * Pages this project does not have, left off the bar rather than greyed
   * (addendum 19 §5): a screenplay has no Outline page, and a disabled one
   * would say *not yet* about something that is never coming.
   */
  hidden?: readonly View[];
  /**
   * The rooms, on the bar in every view (from Ken: *the only way to get to
   * research is to go into the writing section. We should take the buttons of
   * Research, Notes, Sculptor, Outliner and Focus… all buttons across the
   * bottom*). Account and Recovery left the bar for the File menu.
   */
  rooms?: readonly BarRoom[];
  /** Pages shown as open without being the page in front — Read back's box. */
  lit?: readonly View[];
}

/**
 * The row of pages along the bottom of the window (addendum 02 §7): the one
 * piece of chrome shared by every page, where an editing application keeps
 * it, so the title bar can be nothing but the project and its state.
 */
export function PageBar({ view, onSelect, counts, out = [], hidden = [], rooms = [], lit = [] }: PageBarProps) {
  useLanguage();
  return (
    <nav className="page-bar" aria-label={t('Pages')}>
      {VIEWS.filter((option) => !hidden.includes(option.id)).map((option) => {
        const count = counts[option.id];
        const away = out.includes(option.id);
        return (
          <button
            key={option.id}
            type="button"
            className={[view === option.id || lit.includes(option.id) ? 'page selected' : 'page', away ? 'away' : ''].filter(Boolean).join(' ')}
            aria-current={view === option.id && !away ? 'page' : undefined}
            title={away ? t('{name} is in a window of its own — this brings it forward', { name: t(option.label) }) : undefined}
            onClick={() => onSelect(option.id)}
          >
            {t(option.label)}
            {away ? <span className="page-away" aria-label={t('in its own window')}> ⧉</span> : null}
            {count ? <span className="page-count">{count}</span> : null}
          </button>
        );
      })}
      {rooms.length > 0 ? (
        <span className="page-rooms" role="group" aria-label={t('Rooms')}>
          {rooms.map((room) => (
            <button
              key={room.id}
              type="button"
              className={room.active ? 'page room active' : 'page room'}
              aria-pressed={room.active ?? undefined}
              title={room.title}
              onClick={room.onOpen}
            >
              {room.label}
            </button>
          ))}
        </span>
      ) : null}
    </nav>
  );
}
