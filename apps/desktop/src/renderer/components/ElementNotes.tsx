import { tr } from '../i18n/rich';
import { t, useLanguage } from '../i18n';
import { useState } from 'react';
import { noteUsed, type NoteReach, type OutlineItem, type ProjectFile, type ResearchItem } from '@vcwriter/domain';
import { NoteMark } from './NoteMark';

/**
 * The notes for one part of the story, down the right of its screen (from
 * Ken): the scene or section box, and the beat or subsection writing screen.
 *
 * It holds every note filed to that part — the ones dropped on it in
 * Research's outline and the ones from VC Writer Notes sorted into it. A
 * note not yet used has a red mark; one that has been used, green. **Hide
 * used notes** (on by default) takes the green ones away; off, they come
 * back, at the foot of the list. A double-click opens the note to rewrite
 * and place. The panel folds to a narrow strip.
 *
 * Under a beat or subsection it also lists the outline's rows beneath it —
 * anything deeper than a beat is written in the beat's own screen rather
 * than standing on the track (from Ken: *anything beneath that will be in a
 * right hand menu with the beat or subsection writing screen*).
 */
/** What a note dragged from the list carries: its id, and nothing a text box would paste. */
export const NOTE_DRAG = 'application/x-vcwriter-note';

export function ElementNotes({
  file,
  notes,
  rows = [],
  placeWord,
  onOpen,
  onPick,
  open: shownFromOutside,
  onOpenChange,
  passages,
  reachOf,
  passageOf,
  onMove,
  onDropOnPage = false,
}: {
  file: ProjectFile;
  notes: ReadonlyArray<ResearchItem>;
  /** Outline rows beneath this part, written into it rather than placed on the track. */
  rows?: ReadonlyArray<OutlineItem>;
  /** What placing a note does here, for the hint: "add it as a beat", "place its text". */
  placeWord: string;
  onOpen(note: ResearchItem): void;
  /** One click: the note opens beside the page, to read, change or copy from (from Ken). */
  onPick?(note: ResearchItem): void;
  /**
   * Open or folded, where the host holds it: the writing screen's **Notes**
   * button and this panel's own fold are then one switch (from Ken, 13
   * November: *when you hit notes, it just moves the main screen over*).
   */
  open?: boolean;
  onOpenChange?(open: boolean): void;
  /**
   * Where each note was filed, for those that came down from the section or
   * the chapter (from Ken, 6 December: a chapter's notes show under every
   * subsection in it). Absent, every note is this part's own.
   */
  reachOf?(note: ResearchItem): NoteReach;
  /** The passage a note came up from, to say so. */
  passageOf?(note: ResearchItem): string | undefined;
  /** Notes can be dragged onto the page, where the host takes them. */
  onDropOnPage?: boolean;
  /**
   * Move a note up or down the list (from Ken, 6 December: *you can sort
   * them however you want*): just before or after the note beside it.
   */
  onMove?(note: ResearchItem, to: { beforeId: string } | { afterId: string }): void;
  /**
   * **Passages** (from Ken, 15 November): where the rows beneath are a book
   * subsection's passages — printed in the page under it, untitled — they are
   * listed to rename, open, put in the page, and add to.
   */
  passages?: {
    rename(row: OutlineItem, title: string): void;
    /** Open a passage that is in the page, to write it. */
    open(row: OutlineItem): void;
    /** Put a passage still only in the outline into the page. */
    place(row: OutlineItem): void;
    /** A new passage at the end of this subsection; absent where there is no outline row to hang it on. */
    add?(): void;
    /** Move a passage up or down among the passages beside it; null where it cannot go that way. */
    canMove(row: OutlineItem, direction: -1 | 1): boolean;
    move(row: OutlineItem, direction: -1 | 1): void;
    /** How far under the subsection a passage sits, for its indent: 0 for one directly under it. */
    depthOf(row: OutlineItem): number;
  };
}) {
  useLanguage();
  const [ownOpen, setOwnOpen] = useState(() => read('vcw-element-notes-open', true));
  const open = shownFromOutside ?? ownOpen;
  const setOpen = (next: boolean) => {
    setOwnOpen(next);
    onOpenChange?.(next);
  };
  const [hideUsed, setHideUsed] = useState(() => read('vcw-element-notes-hide-used', true));
  const keep = (key: string, value: boolean) => {
    try {
      window.localStorage.setItem(key, value ? '1' : '0');
    } catch {
      // A browser that keeps nothing still folds and hides for this visit.
    }
  };

  const marked = notes.map((note) => ({ note, used: noteUsed(file, note) }));
  // Unused first, in the order they were filed; used ones after, at the foot.
  const shown = [...marked.filter((one) => !one.used), ...(hideUsed ? [] : marked.filter((one) => one.used))];
  const waiting = marked.filter((one) => !one.used).length;

  if (!open) {
    return (
      <aside className="element-notes folded" aria-label={t('Notes')}>
        <button
          type="button"
          className="ghost element-notes-unfold"
          title={t('Show the notes for this part')}
          aria-label={t('Show notes ({waiting} not used)', { waiting })}
          onClick={() => {
            setOpen(true);
            keep('vcw-element-notes-open', true);
          }}
        >
          <span className="element-notes-tab-arrow" aria-hidden="true">‹</span>
          <span className="element-notes-strip">{t('Notes')}</span>
          {notes.length > 0 ? <span className={`element-notes-badge${waiting > 0 ? '' : ' none-waiting'}`}>{waiting > 0 ? waiting : notes.length}</span> : null}
        </button>
      </aside>
    );
  }

  return (
    <aside className="element-notes" aria-label={t('Notes')}>
      <header className="element-notes-head">
        <h4>
          {t('Notes')} <span className="muted small">{tr('{waiting} not used', { waiting: waiting })}</span>
        </h4>
        <button
          type="button"
          className="ghost small"
          aria-label={t('Hide the notes')}
          title={t('Fold the notes away')}
          onClick={() => {
            setOpen(false);
            keep('vcw-element-notes-open', false);
          }}
        >
          ›
        </button>
      </header>
      <label className="element-notes-hide">
        <input
          type="checkbox"
          checked={hideUsed}
          onChange={(event) => {
            setHideUsed(event.target.checked);
            keep('vcw-element-notes-hide-used', event.target.checked);
          }}
        />{' '}
        {t('Hide used notes')}
      </label>
      {notes.length === 0 ? (
        <p className="muted small">
          {t('No notes filed here yet. Drop one on this part in Research’s outline, or sort one here from VC Writer Notes.')}
        </p>
      ) : (
        <>
          <p className="muted small">
            {onPick ? `${t('Click a note to open it beside the page.')} ` : ''}{t('Double-click a note to rewrite it and {action}.', { action: placeWord })}{onDropOnPage ? ` ${t('Or drag it onto the page, where its words should go.')}` : ''}
          </p>
          <ul className="element-notes-list">
            {shown.map(({ note, used }, index) => {
              const reach = reachOf?.(note) ?? 'here';
              const above = shown[index - 1]?.note;
              const below = shown[index + 1]?.note;
              return (
                <li key={note.id} className="element-note-row">
                  <button
                    type="button"
                    className={`element-note${used ? ' used' : ' waiting'}`}
                    // Dragged onto the page, its words go in where it lands (from Ken, 6 December: *use those in the subsections and drop them in*).
                    draggable={Boolean(onDropOnPage)}
                    onDragStart={(event) => {
                      event.dataTransfer.effectAllowed = 'copy';
                      event.dataTransfer.setData(NOTE_DRAG, note.id as string);
                    }}
                    title={used ? t('Used — click to open it beside the page, double-click to rewrite it again') : t('Not used yet — click to open it beside the page, double-click to rewrite and place it')}
                    onClick={() => onPick?.(note)}
                    onDoubleClick={() => onOpen(note)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') onOpen(note);
                    }}
                  >
                    <NoteMark used={used} />
                    <span className="element-note-text">
                      <strong>{note.title || t('Untitled note')}</strong>
                      {reach !== 'here' ? (
                        <span className="element-note-from muted">
                          {reach === 'chapter'
                            ? t('From the chapter')
                            : reach === 'section'
                              ? t('From the section')
                              : t('From the passage {title}', { title: passageOf?.(note) || t('Untitled passage') })}
                        </span>
                      ) : null}
                      {note.body.trim() ? <span className="element-note-body">{note.body.trim()}</span> : null}
                    </span>
                  </button>
                  {onMove ? (
                    <span className="element-note-move">
                      <button
                        type="button"
                        className="ghost small"
                        aria-label={t('Move {title} up', { title: note.title || t('Untitled note') })}
                        title={t('Higher in the list')}
                        disabled={!above}
                        onClick={() => above && onMove(note, { beforeId: above.id as string })}
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        className="ghost small"
                        aria-label={t('Move {title} down', { title: note.title || t('Untitled note') })}
                        title={t('Lower in the list')}
                        disabled={!below}
                        onClick={() => below && onMove(note, { afterId: below.id as string })}
                      >
                        ↓
                      </button>
                    </span>
                  ) : null}
                </li>
              );
            })}
          </ul>
          {hideUsed && marked.length > shown.length ? (
            <p className="muted small">
              {marked.length - shown.length === 1
                ? t('1 used note is hidden.')
                : t('{count} used notes are hidden.', { count: marked.length - shown.length })}
            </p>
          ) : null}
        </>
      )}
      {passages ? (
        <section className="element-notes-rows passages">
          <h5>{t('Passages')}</h5>
          <p className="muted small">{t('In the page under this subsection, with no heading.')}</p>
          <ul>
            {rows.map((row) => {
              const inPage = row.boundBeatId !== null && file.beats.some((beat) => beat.id === row.boundBeatId);
              return (
                <li
                  key={row.id}
                  className={inPage ? 'passage in-page' : 'passage'}
                  style={{ paddingLeft: `${passages.depthOf(row) * 12}px` }}
                >
                  <span className="passage-move">
                    <button
                      type="button"
                      className="ghost small"
                      aria-label={row.title ? t('Move {title} up', { title: row.title }) : t('Move passage up')}
                      title={t('Earlier in the subsection')}
                      disabled={!passages.canMove(row, -1)}
                      onClick={() => passages.move(row, -1)}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className="ghost small"
                      aria-label={row.title ? t('Move {title} down', { title: row.title }) : t('Move passage down')}
                      title={t('Later in the subsection')}
                      disabled={!passages.canMove(row, 1)}
                      onClick={() => passages.move(row, 1)}
                    >
                      ↓
                    </button>
                  </span>
                  <input
                    aria-label={t('Passage name')}
                    value={row.title}
                    placeholder={t('Untitled passage')}
                    onChange={(event) => passages.rename(row, event.target.value)}
                  />
                  {inPage ? (
                    <button type="button" className="ghost small" onClick={() => passages.open(row)} title={t('Write this passage')}>
                      {t('Open')}
                    </button>
                  ) : (
                    <button type="button" className="ghost small" onClick={() => passages.place(row)} title={t('Put this passage in the page')}>
                      {t('Put in page')}
                    </button>
                  )}
                  {!inPage && row.body.trim() ? <span className="element-note-body">{row.body.trim()}</span> : null}
                </li>
              );
            })}
          </ul>
          {passages.add ? (
            <button type="button" className="ghost small" onClick={passages.add}>
              {t('+ Passage')}
            </button>
          ) : null}
        </section>
      ) : rows.length > 0 ? (
        <section className="element-notes-rows">
          <h5>{t('Beneath this in the outline')}</h5>
          <ul>
            {rows.map((row) => (
              <li key={row.id}>
                <strong>{row.title || t('Untitled')}</strong>
                {row.body.trim() ? <span className="element-note-body">{row.body.trim()}</span> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </aside>
  );
}

const read = (key: string, fallback: boolean): boolean => {
  try {
    const value = window.localStorage.getItem(key);
    return value === null ? fallback : value === '1';
  } catch {
    return fallback;
  }
};
