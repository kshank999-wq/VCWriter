import { beatIdOf, paneTitle } from '../panes';
import { N_, t, useLanguage } from '../i18n';
import { Wordmark } from './Brand';
import { RoomFormat } from './RoomFormat';
import { avSheet, formatRt, isWordProcessor, nounsFor, type ProjectFile, type ProjectFormat } from '@vcwriter/domain';
import type { AccountStatus } from '../../preload/index';

const SAVE_LABEL: Record<string, string> = {
  idle: '',
  dirty: N_('Unsaved changes'),
  saving: N_('Saving…'),
  saved: N_('Saved'),
  error: N_('Save failed'),
};

interface TitleBarProps {
  /** The menu bar, drawn here so it sits with the project it acts on (§13). */
  menu?: React.ReactNode;
  file: ProjectFile;
  pages: number;
  beatCount: number;
  wordCount: number;
  /** The Write page; Focus only means something there. */
  writing: boolean;
  focusMode: boolean;
  onFocus(): void;
  /** The rooms are on the bottom bar instead (from Ken), so the title bar leaves them out. */
  roomsBelow?: boolean;
  /** Research is here rather than in the Script, so it survives the Script leaving. */
  onOpenResearch(): void;
  /** The Story Sculptor's canvas (addendum 03). */
  onOpenSculptor(): void;
  /**
   * A game's branching graph (addendum 18). **Undefined on every other
   * format**, which is how the button is absent rather than greyed: a
   * screenplay has no graph, and a disabled control says *not yet*.
   */
  onOpenNarrative?(): void;
  /** The Outliner's tree (addendum 06), the Sculptor's rigid sibling. */
  onOpenOutliner(): void;
  /**
   * The Layout room (addendum 20), where a book is set. **Undefined on every
   * format that is not prose**, for the narrative map's reason: a screenplay
   * is not set as a book, and the button is absent rather than greyed.
   */
  onOpenLayout?(): void;
  onOpenSorter?(): void;
  /** Sections in windows of their own, and the way to bring one back (§8). */
  away: readonly string[];
  onBringBack(pane: string): void;
  account: AccountStatus;
  syncing: boolean;
  onSync(): void;
  saveState: string;
  onPreferences(): void;
}

/**
 * The bar across the top of the workspace (addendum 02 §3).
 *
 * On the left, what the project is. On the right, what can be done to it —
 * and, since this revision, the two controls that must not depend on any
 * particular section being in the workspace: **Research**, which used to sit
 * inside the Script and disappeared with it, and the chips that bring back a
 * section that has gone to a window of its own.
 */
export function TitleBar({
  menu,
  file,
  pages,
  beatCount,
  wordCount,
  writing,
  focusMode,
  onFocus,
  roomsBelow = false,
  onOpenResearch,
  onOpenSculptor,
  onOpenNarrative,
  onOpenOutliner,
  onOpenLayout,
  onOpenSorter,
  away,
  onBringBack,
  account,
  syncing,
  onSync,
  saveState,
  onPreferences,
}: TitleBarProps) {
  // Beats are named by their own window's title, and there can be any number
  // of them; the chips here are for the sections and for research.
  const sections = away.filter((pane) => !beatIdOf(pane));
  const nouns = nounsFor(file.project.format);
  // A document's rooms are its ribbon and sidebar (addendum 42); the story
  // rooms — Sculptor, Outliner, the note sorter, focus mode — are a story's.
  const story = !isWordProcessor(file.project.format);
  useLanguage();

  return (
    <header className="titlebar">
      <div className="titlebar-left">
        <Wordmark compact />
        {menu}
        {/* **The format is on the bar now, not in this hover** (addendum 35
            §2). It said `short story` and `instructional` — the schema's own
            spelling rather than the name the writer chose the project by — to
            whoever happened to rest a pointer on the title, which is the one
            place a fact that decides every noun on the screen may not live. */}
        <strong className="project-title" title={file.project.savedPath ? t('{title} · saved in {path}', { title: file.project.title, path: file.project.savedPath }) : file.project.title}>
          {file.project.title}
        </strong>
      </div>
      <RoomFormat format={file.project.format} />
      {/* A screenplay made by an adaptation says what it is adapted from (the adaptation spec). */}
      {file.adaptedFrom ? (
        <span className="adapted-from" title={file.adaptedFrom.novelPath ?? undefined}>
          {t('Adapted from {title}', { title: file.adaptedFrom.novelTitle })}
        </span>
      ) : null}
      <div className="titlebar-right">
        <span className="muted">
          {/* A commercial has no pages. It has a running time, and shots
              rather than beats (addendum 05 §1). */}
          {file.project.format === 'short_form' ? (
            <>
              {formatRt(avSheet(file).seconds)} · {t('{count} shots', { count: beatCount })} · {t('{count} words', { count: wordCount })}
            </>
          ) : isWordProcessor(file.project.format) ? (
            // A document's own counts are in its status bar (addendum 42).
            null
          ) : (
            <>
              {pages === 1 ? t('1 page') : t('{count} pages', { count: pages })} · {beatCount} {t(nouns.subPlural).toLowerCase()} · {t('{count} words', { count: wordCount })}
            </>
          )}
        </span>

        {sections.map((pane) => (
          <button
            key={pane}
            type="button"
            className="ghost away-chip"
            title={t('{name} is in a window of its own — bring it back here', { name: t(nameOf(pane, file.project.format)) })}
            aria-label={t('Bring {name} back', { name: t(nameOf(pane, file.project.format)) })}
            onClick={() => onBringBack(pane)}
          >
            {t(nameOf(pane, file.project.format))} ⇤
          </button>
        ))}

        {/* A document's Research is on its right-hand menu (addendum 42 §16). */}
        {writing && !roomsBelow && story ? (
          <button
            type="button"
            className="raised"
            title={t('Research: everything the work is made from, and its Links & threads')}
            onClick={onOpenResearch}
          >
            {t('Research')}
          </button>
        ) : null}
        {writing && !roomsBelow && onOpenLayout ? (
          <button
            type="button"
            className="raised"
            title={t('Layout: set the manuscript as a book')}
            onClick={onOpenLayout}
          >
            {t('Layout')}
          </button>
        ) : null}
        {/* Every format's, unlike Layout: a page of notes wants sorting
            whatever is being written from it (addendum 26 §4). */}
        {writing && !roomsBelow && onOpenSorter && story ? (
          <button
            type="button"
            className="raised"
            title={t('Note Sorter: read a page of notes, highlight, and drop the pieces into categories')}
            onClick={onOpenSorter}
          >
            {t('Notes')}
          </button>
        ) : null}
        {writing && !roomsBelow && story ? (
          <button
            type="button"
            className="raised"
            title={t('Story Sculptor: log the major ideas, and keep refining them')}
            onClick={onOpenSculptor}
          >
            {t('Sculptor')}
          </button>
        ) : null}
        {writing && !roomsBelow && onOpenNarrative ? (
          <button
            type="button"
            className="raised"
            title={t('Narrative map: the branching graph')}
            onClick={onOpenNarrative}
          >
            {t('Narrative')}
          </button>
        ) : null}
        {writing && !roomsBelow && story ? (
          <button
            type="button"
            className="raised"
            title={t('Outliner: arrange what you have, and send it to the track')}
            onClick={onOpenOutliner}
          >
            {t('Outliner')}
          </button>
        ) : null}
        {writing && !roomsBelow && story ? (
          <button
            type="button"
            className={focusMode ? 'raised active' : 'raised'}
            title={t('Focus mode (Ctrl/Cmd+Shift+F)')}
            aria-pressed={focusMode}
            onClick={onFocus}
          >
            {t('Focus')}
          </button>
        ) : null}
        {account.configured ? (
          <button
            type="button"
            className="ghost"
            disabled={syncing}
            title={account.signedIn ? t('Sync this project') : t('Sign in to sync')}
            onClick={onSync}
          >
            {syncing ? t('Syncing…') : account.signedIn ? t('Sync') : t('Sign in')}
          </button>
        ) : null}
        {/* What the file is doing, said quietly; saving is File ▸ Save, and
            the button that duplicated it is gone (Ken). */}
        <span className={`save-state ${saveState}`}>{SAVE_LABEL[saveState] ? t(SAVE_LABEL[saveState]!) : ''}</span>
        <button
          type="button"
          className="ghost"
          title={t('Preferences')}
          aria-label={t('Preferences')}
          aria-haspopup="dialog"
          onClick={onPreferences}
        >
          ⚙
        </button>
      </div>
    </header>
  );
}

/**
 * What a chip calls the section it brings back.
 *
 * `paneTitle` is the one thing that answers this — it is what the window's own
 * title bar says, so the chip and the window agree by construction. A second
 * copy here had already gone stale once: it knew about research and nothing
 * else, so a new room would have been a chip wearing its own key.
 */
const nameOf = (pane: string, format: ProjectFormat | null): string => paneTitle(pane, format);
