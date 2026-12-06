import { tr } from '../i18n/rich';
import { N_, t } from '../i18n';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { RoomSave } from './RoomSave';
import { RoomFormat } from './RoomFormat';
import {
  addSortCategory,
  addSource,
  beginSession,
  cardsIn,
  categoryRemoval,
  extractOffer,
  extractToCategory,
  fileOnShelf,
  mergeCards,
  moveCard,
  placeCard,
  passageOf,
  piecesOf,
  progressOf,
  applyCategoryTemplate,
  builtInTemplates,
  templateFromSession,
  type CategoryTemplate,
  archiveSortedSources,
  sourceFullySorted,
  referenceCard,
  removeSortCategory,
  researchCategoriesInOrder,
  searchSession,
  approvePlacements,
  describeSuggestions,
  placementKey,
  sayWhy,
  scoreCategories,
  sendCount,
  sendLadder,
  sendRows,
  sendToOutliner,
  sessionCards,
  sessionProgress,
  shelfOffer,
  sortCategories,
  sortingSessions,
  sittingName,
  sittingsStanding,
  everyNote,
  extractToOutline,
  outlineDropOffer,
  contentsShelf,
  describeContentsRow,
  placeKey,
  type ContentsRow,
  sourcesOf,
  mergeIdeas,
  suggestCategories,
  suggestPlacements,
  whatToRead,
  worthSaying,
  splitCard,
  unreferenceCard,
  unsortedOf,
  updateResearchCategory,
  updateResearchItem,
  whereFrom,
  nounsFor,
  NOTE_SOURCE_WORDS,
  type NoteSession,
  type NoteSessionId,
  type NoteSource,
  type NoteSourceId,
  type ProjectFile,
  type ResearchCategory,
  type ResearchCategoryId,
  type ResearchItem,
  type ResearchItemId,
  type CategoryIdea,
  type Placement,
  type SendRow,
  type SaveKind,
} from '@vcwriter/domain';
import { PopOutButton } from './PopOutButton';
import { usePreference, useSplit } from '../use-split';
import { NOTE_SOURCE_ACCEPT, noteSourceRefusal, readSourceText } from '../read-notes';
import { dictationKind, startDictation, systemDictationKey, type DictationSession } from '../dictation';

/**
 * The Note Sorter (addendum 26), the seventh room: read, highlight, drag, drop.
 *
 * Four rules shape the screen, and three of them come from the handoff.
 *
 * **No dialog while sorting.** A passage dropped on a category becomes a card
 * at once, named from its first words; renaming is Refine's business. A writer
 * going through twenty pages cannot be asked to name each one on the way past.
 *
 * **The press is the act and the drag is the convenience.** A drag is the
 * gesture the handoff describes and it is unreachable by keyboard and easy to
 * miss, so every category is a *button* that files the live selection, with
 * `extractOffer`'s sentence in its title — and the drag lands on the same
 * button. `carry-work.ts`' rule holds: the drop is claimed by **a MIME type of
 * its own**, so dragging text anywhere else in the program is left alone.
 *
 * **What is sorted is read, never marked.** The left panel is `piecesOf`, and
 * the four display modes — everything, grey, hide, unsorted only — are four ways
 * of drawing one list, so none of them can disagree with the others about what
 * has been dealt with and none of them changes a character of the source.
 *
 * And **nothing is created to draw the room** (addendum 25 §4f): a project with
 * no sitting opens on Gather with somewhere to put material, and the first thing
 * put in begins the sitting. A room that made a record to have something to show
 * would leave one behind every time somebody looked.
 */

type Tab = 'gather' | 'sort' | 'refine' | 'send';

/**
 * The four steps, as the handoff draws them: a numeral in a ring and a name.
 *
 * The number and the label are **two elements rather than one string**, which
 * is the whole of why the ring can be drawn — and it is what lets the current
 * step fill its numeral and underline its label without either of them being
 * spelled out in the markup twice.
 */
const TABS: ReadonlyArray<{ key: Tab; step: string; label: string }> = [
  { key: 'gather', step: '1', label: N_('Gather') },
  { key: 'sort', step: '2', label: N_('Sort') },
  { key: 'refine', step: '3', label: N_('Refine') },
  { key: 'send', step: '4', label: N_('Send to Outliner') },
];

/** The handoff's four ways to put material in, plus the loud fifth. */
type WayIn = 'file' | 'paste' | 'typed' | 'notes' | 'dictation';

const WAYS_IN: ReadonlyArray<{ key: WayIn; glyph: string; label: string; said: string }> = [
  { key: 'file', glyph: '⬓', label: N_('Import a file'), said: N_('Word, text, Markdown or a PDF. Drop it here or browse.') },
  { key: 'paste', glyph: '❐', label: N_('Paste text'), said: N_('From an email, a web page, anywhere.') },
  { key: 'typed', glyph: '✎', label: N_('Type directly'), said: N_('A blank page that becomes a source.') },
  { key: 'notes', glyph: '☰', label: N_('VC Writer notes'), said: N_('Research notes, old outlines and scene notes, sorted again.') },
];

/** The mockup's type icon on a source row. */
const SOURCE_GLYPHS: Record<string, string> = {
  file: '⬓',
  paste: '❐',
  typed: '✎',
  notes: '☰',
  dictation: '●',
};

const countWords = (text: string): number => text.split(/\s+/).filter((one) => one.length > 0).length;

const countParagraphs = (text: string): number =>
  text.split(/\n\s*\n/).filter((one) => one.trim().length > 0).length;

/**
 * The outline's own numbers over the rows that are going (§16b).
 *
 * A **reading** rather than a stored figure, like everything else in this
 * module: unticking a category renumbers what is left with nothing run. A card
 * gets no number, because an attached note carries none in the Outliner and a
 * number here would be a promise the other room does not keep.
 */
const numberRows = (rows: readonly SendRow[]): { row: SendRow; number: string }[] => {
  const counters: number[] = [];
  return rows.map((row) => {
    if (row.kind === 'card') return { row, number: '' };
    counters.length = row.depth + 1;
    counters[row.depth] = (counters[row.depth] ?? 0) + 1;
    return { row, number: counters.map((one) => one ?? 1).join('.') };
  });
};

/** The bars of the handoff's waveform. Fixed heights: see the comment at it. */
const WAVE = [8, 20, 32, 16, 26, 12, 36, 22, 10, 28, 18, 6, 24, 30, 14, 20, 34, 11];

/** What is shown of a source (§7). A view setting, and never the text itself. */
type Display = 'all' | 'grey' | 'hide' | 'unsorted';

const DISPLAYS: ReadonlyArray<{ key: Display; label: string; hint: string }> = [
  { key: 'all', label: N_('Everything'), hint: N_('The whole source, sorted and not') },
  { key: 'grey', label: N_('Grey sorted'), hint: N_('What is dealt with, greyed out') },
  { key: 'hide', label: N_('Hide sorted'), hint: N_('What is left, with a mark where the rest was') },
  { key: 'unsorted', label: N_('Unsorted only'), hint: N_('What is left, run together') },
];

/** The colours a category may be given (§8). The writer's, and optional. */
const COLOURS = ['#C9A45C', '#D9607A', '#E08A5A', '#4FA39A', '#8FA8C4', '#9A7FC0', '#6FAE5E', '#6CC4D6'];

/** The drop this room claims, and nothing else in the program reads it. */
const PASSAGE = 'application/x-vcwriter-passage';
const CARD = 'application/x-vcwriter-sortcard';

/** The folder that is a reading rather than a place (§17). */
const ALL_NOTES = 'all-notes';

const percent = (share: number): string => `${Math.round(share * 100)}%`;

/**
 * **What the figure means, said beside it** (addendum 35 §4, from Ken: *on
 * each file, there's a zero percent, and I'm not sure what that means*).
 *
 * It is `coverageOf` — the share of a source that has become cards — and it
 * stood as a bare number on every file and every tab, where a percentage with
 * no noun could as easily have been how much is left, how sure the suggestions
 * are, or how far a file had uploaded. **A number on its own is a reading the
 * writer has to guess the subject of.**
 *
 * The word is **`sorted`**, which the room already uses for this exact state
 * in *Grey sorted*, *Hide sorted* and *Unsorted only* — so the three places
 * that show the figure say what the display modes say, rather than the
 * sitting's bar having a sentence of its own and the files having none.
 */
const sorted = (share: number): string => t('{percent} sorted', { percent: percent(share) });

/** Said in full where there is room for it, and in a hover where there is not. */
const COVERAGE_IS = N_(
  'How much of this has been through your hands: the share of it that has become cards. Nothing follows from the figure.');

/**
 * Where in the source a point in the drawn text is.
 *
 * Every piece is one span carrying its own `data-from`, and its only child is a
 * text node, so a point inside it is that offset plus the node offset. **The
 * markup needs nothing added** beyond the attribute the pieces already need to
 * be keyed by (addendum 20 §9d's join, one room over).
 */
const offsetAt = (node: Node | null, offset: number): number | null => {
  const element = node === null ? null : node.nodeType === 3 ? node.parentElement : (node as HTMLElement);
  const span = element?.closest('[data-from]') as HTMLElement | null;
  if (!span?.dataset.from) return null;
  return Number(span.dataset.from) + offset;
};

/** The passage the writer has highlighted in the source, as a range. */
const liveRange = (within: HTMLElement | null): { from: number; to: number } | null => {
  if (!within || typeof window === 'undefined' || !window.getSelection) return null;
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return null;
  const range = selection.getRangeAt(0);
  if (!within.contains(range.startContainer) || !within.contains(range.endContainer)) return null;
  const from = offsetAt(range.startContainer, range.startOffset);
  const to = offsetAt(range.endContainer, range.endOffset);
  if (from === null || to === null) return null;
  return { from: Math.min(from, to), to: Math.max(from, to) };
};

export interface NoteSorterWindowProps {
  file: ProjectFile;
  open: boolean;
  onClose(): void;
  onUpdate(mutate: (current: ProjectFile) => ProjectFile): void;
  onPopOut?(): void;
  /**
   * Save the project somewhere else, from in here (addendum 29 §2). A room
   * covers the menu bar, so without this the two acts are reachable only by a
   * shortcut nobody can see. Absent where a host hands nothing down.
   */
  onSaveAs?(kind: SaveKind): void;

  /** In a window of its own there is nothing to uncover, so there is no ✕. */
  standalone?: boolean;
  /** The workspace's own undo, for the bar's button. Absent in a satellite. */
  onUndo?(): void;
  canUndo?: boolean;
}

export function NoteSorterWindow({
  file,
  open,
  onClose,
  onUpdate,
  onPopOut,
  onSaveAs,
  standalone = false,
  onUndo,
  canUndo,
}: NoteSorterWindowProps) {
  const sessions = sortingSessions(file);
  /** Each sitting with what is in it, which is what tells one from another (§17). */
  const standing = sittingsStanding(file);
  const [tab, setTab] = useState<Tab>('gather');
  const [sessionId, setSessionId] = useState<NoteSessionId | null>(null);
  const [sourceId, setSourceId] = useState<NoteSourceId | null>(null);
  const [cardId, setCardId] = useState<ResearchItemId | null>(null);
  const [categoryId, setCategoryId] = useState<ResearchCategoryId | null>(null);
  const [query, setQuery] = useState('');
  // A view setting the writer chooses once, so it is remembered per machine
  // rather than per sitting: how much of a page you want to see is a fact about
  // how you work, not about these notes.
  const [display, setDisplay] = usePreference<Display>('sorterDisplay', 'grey');
  const [picked, setPicked] = useState<readonly string[]>([]);
  const [out, setOut] = useState<readonly string[]>([]);
  const [becomes, setBecomes] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);

  const chosen: NoteSession | null =
    sessions.find((one) => (one.id as string) === (sessionId as string)) ?? sessions.at(-1) ?? null;

  const sources = chosen ? sourcesOf(file, chosen.id) : [];
  const source: NoteSource | null =
    sources.find((one) => (one.id as string) === (sourceId as string)) ?? sources[0] ?? null;
  const categories = chosen ? sortCategories(file, chosen.id) : [];
  const pile = chosen ? unsortedOf(file, chosen.id) : null;
  const card: ResearchItem | null =
    (chosen ? sessionCards(file, chosen.id) : []).find((one) => (one.id as string) === (cardId as string)) ?? null;

  const split = useSplit({ key: 'sorterSplit', initial: 0.52, min: 320, reserve: 340, axis: 'x' });

  const say = (text: string): void => setMessage(text);
  useEffect(() => {
    if (message === null) return;
    const timer = setTimeout(() => setMessage(null), 6000);
    return () => clearTimeout(timer);
  }, [message]);

  /**
   * The sitting, made if there is none.
   *
   * `beginArc`'s shape (addendum 25 §4f): it runs at the first **act** rather
   * than at the first look, so a writer who opens the room and closes it again
   * leaves nothing behind.
   */
  const ensure = (): NoteSessionId => {
    if (chosen) return chosen.id;
    let made: NoteSessionId | null = null;
    onUpdate((current) => {
      const begun = beginSession(current, `${current.project.title} · notes`);
      made = begun.session.id;
      return begun.file;
    });
    if (made) setSessionId(made);
    return made as unknown as NoteSessionId;
  };

  if (!open) return null;

  const progress = chosen ? sessionProgress(file, chosen.id) : { total: 0, sorted: 0, share: 0 };
  const hits = chosen && query.trim().length > 0 ? searchSession(file, chosen.id, query) : [];

  return (
    <div className="ns-room" role="dialog" aria-label={t('Note Sorter')}>
      <header className="ns-bar">
        {/* The handoff's lockup is `VC WRITER · NOTE SORTER`, and the first
            half is deliberately not repeated here: the application's own title
            bar is an inch above this one and already carries it, so a second
            copy inside a room would be branding the program to somebody who is
            using it. */}
        <span className="ns-brand">{t('Note Sorter')}</span>
        <RoomFormat format={file.project.format} />
        {/* **The picker says what is in each one** (§17). It carried names
            alone, and the room named every sitting `<project> · notes`, so a
            writer who pressed *+ Sitting* was offered two identical rows over
            a screen reading *Nothing in yet* — measured, exactly Ken's *you
            can't see all your notes again*. `sittingsStanding` is the one
            reading, and what is in a sitting is what tells it from another. */}
        {standing.length > 1 ? (
          <select
            aria-label={t('Which sitting')}
            value={(chosen?.id as string) ?? ''}
            onChange={(event) => {
              setSessionId(event.target.value as NoteSessionId);
              setSourceId(null);
              setCardId(null);
            }}
          >
            {standing.map((one) => (
              <option key={one.session.id as string} value={one.session.id as string}>
                {one.says}
              </option>
            ))}
          </select>
        ) : (
          <span className="ns-sitting">{chosen ? chosen.name : t('Nothing put in yet')}</span>
        )}

        <nav className="ns-tabs" role="tablist" aria-label={t('The four steps')}>
          {TABS.map((one) => (
            <button
              key={one.key}
              type="button"
              role="tab"
              aria-selected={tab === one.key}
              className={tab === one.key ? 'ns-tab on' : 'ns-tab'}
              onClick={() => setTab(one.key)}
            >
              <i aria-hidden="true">{one.step}</i>
              {t(one.label)}
            </button>
          ))}
        </nav>

        <span className="toolbar-spacer" />

        {chosen ? (
          <span className="ns-progress" title={t('How much of this sitting has been through your hands')}>
            <span className="ns-progress-rail">
              <span className="ns-progress-run" style={{ width: percent(progress.share) }} />
            </span>
            {/* Progress, never a score (§11): what it answers is *have I been
                through all of this*, and nothing follows from the figure. */}
            <span className="small">{sorted(progress.share)}</span>
          </span>
        ) : null}

        <input
          type="search"
          className="ns-search"
          placeholder={t('Search notes and cards')}
          aria-label={t('Search every source and every card')}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        {/* **A sitting is a batch of notes, and the button says so** (§17,
            from Ken: *there's something that says plus sitting. I'm not sure
            what that is*). It read *+ Sitting*, this room's own private word
            on a bar with nothing to explain it, and what it does — put the
            work in front of you away and open an empty screen — is the one act
            here a writer must not press by accident.

            Three things answer him and none of them is a warning: it is named
            for **what it makes**, it is named for the **day** so the one left
            behind can be found again (`sittingName`), and the press **says
            what just happened and where the old one went**, a screen going
            blank with nothing said being the whole of the report. */}
        <button
          type="button"
          className="tool"
          title={t('Start a separate batch of notes, with its own sources and folders. What is here now is kept and stays on the list at the top left.')}
          onClick={() => {
            let made: NoteSessionId | null = null;
            let leaving: string | null = chosen?.name ?? null;
            onUpdate((current) => {
              const begun = beginSession(current, sittingName(current));
              made = begun.session.id;
              return begun.file;
            });
            if (made) {
              setSessionId(made);
              setSourceId(null);
              setCardId(null);
              setTab('gather');
              say(
                leaving
                  ? t('A separate batch of notes. “{leaving}” is still here — pick it from the list at the top left.', { leaving })
                  : t('A separate batch of notes.'),
              );
            }
          }}
        >
          {t('+ New batch')}
        </button>
        {/* Undo, which the handoff puts on this bar (spec §13).
            **Absent rather than dead in a window of its own**: the history is
            the workspace's, so over there the button would be a control that
            can only refuse, and addendum 26 §15 already records that gap
            rather than pretending it is closed. */}
        {onUndo ? (
          <button
            type="button"
            className="tool"
            onClick={onUndo}
            disabled={canUndo === false}
            title={canUndo === false ? t('Nothing to take back yet') : t('Take back the last thing you did')}
          >
            {t('↶ Undo')}
          </button>
        ) : null}
        {onPopOut ? <PopOutButton onPopOut={onPopOut} what="the Note Sorter" /> : null}
        {onSaveAs ? <RoomSave file={file} onSaveAs={onSaveAs} /> : null}
        {standalone ? null : (
          <button type="button" className="room-exit" onClick={onClose} aria-label={t('Close the Note Sorter')} title={t('Leave the Note Sorter')}>
            {t('Exit')}
          </button>
        )}
      </header>

      {hits.length > 0 ? (
        <div className="ns-hits">
          <span className="muted small">
            {hits.length === 1
              ? t('1 match — in the raw notes and in the cards')
              : t('{count} matches — in the raw notes and in the cards', { count: hits.length })}
          </span>
          <ul>
            {hits.map((hit) => (
              <li key={`${hit.kind}:${hit.id}`}>
                <button
                  type="button"
                  className="ghost"
                  onClick={() => {
                    if (hit.kind === 'source') {
                      setSourceId(hit.id as NoteSourceId);
                      setTab('sort');
                    } else {
                      setCardId(hit.id as ResearchItemId);
                      setTab('refine');
                    }
                  }}
                >
                  <span className={hit.kind === 'source' ? 'ns-hit-kind raw' : 'ns-hit-kind card'}>
                    {hit.kind === 'source' ? 'raw' : 'card'}
                  </span>
                  <strong>{hit.label}</strong>
                  <span className="muted small">…{hit.context}…</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {message ? <p className="ns-said">{message}</p> : null}

      {tab === 'gather' ? (
        <GatherTab
          file={file}
          session={chosen}
          sources={sources}
          onUpdate={onUpdate}
          ensure={ensure}
          onSay={say}
          onSort={(id) => {
            setSourceId(id);
            setTab('sort');
          }}
        />
      ) : null}

      {tab === 'sort' ? (
        <SortTab
          file={file}
          session={chosen}
          sources={sources}
          source={source}
          categories={categories}
          display={display}
          split={split}
          onDisplay={setDisplay}
          onSource={setSourceId}
          onUpdate={onUpdate}
          onSay={say}
          onGather={() => setTab('gather')}
          onCard={setCardId}
          onRefine={() => setTab('refine')}
        />
      ) : null}

      {tab === 'refine' ? (
        <RefineTab
          file={file}
          session={chosen}
          categories={categories}
          pile={pile}
          categoryId={categoryId}
          card={card}
          picked={picked}
          onCategory={setCategoryId}
          onCard={setCardId}
          onPicked={setPicked}
          onUpdate={onUpdate}
          onSay={say}
        />
      ) : null}

      {tab === 'send' ? (
        <SendTab
          file={file}
          session={chosen}
          out={out}
          becomes={becomes}
          onOut={setOut}
          onBecomes={setBecomes}
          onUpdate={onUpdate}
          onSay={say}
          onRefine={() => setTab('refine')}
        />
      ) : null}
    </div>
  );
}

// ------------------------------------------------------------------ 1 Gather

function GatherTab({
  file,
  session,
  sources,
  onUpdate,
  ensure,
  onSay,
  onSort,
}: {
  file: ProjectFile;
  session: NoteSession | null;
  sources: NoteSource[];
  onUpdate(mutate: (current: ProjectFile) => ProjectFile): void;
  ensure(): NoteSessionId;
  onSay(text: string): void;
  onSort(id: NoteSourceId): void;
}) {
  const [typed, setTyped] = useState('');
  const [name, setName] = useState('');
  const [renaming, setRenaming] = useState<string | null>(null);
  const [showing, setShowing] = useState<string | null>(null);
  const [way, setWay] = useState<WayIn>('paste');
  const fileBox = useRef<HTMLInputElement | null>(null);

  const put = (text: string, kind: 'file' | 'paste' | 'typed' | 'notes' | 'dictation', named: string): void => {
    if (text.trim().length === 0) {
      onSay(t('There is nothing in that.'));
      return;
    }
    const id = ensure();
    onUpdate((current) => {
      const target = id ?? sortingSessions(current).at(-1)?.id;
      if (!target) return current;
      return addSource(current, { sessionId: target, name: named, text, kind }).file;
    });
    onSay(t('{named} is in. Go to Sort and start highlighting.', { named }));
  };

  const files = async (chosen: FileList | null): Promise<void> => {
    if (!chosen || chosen.length === 0) return;
    for (const one of Array.from(chosen)) {
      const refusal = noteSourceRefusal(one.name);
      if (refusal) {
        onSay(refusal);
        continue;
      }
      try {
        const read = await readSourceText(one);
        put(read.text, read.kind, one.name.replace(/\.[^.]+$/, ''));
      } catch (error) {
        onSay(error instanceof Error ? error.message : t('{value} could not be read.', { value: one.name }));
      }
    }
  };

  return (
    <div
      className="ns-gather"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        // The whole page takes a dropped file, which is what a writer with a
        // folder of notes open beside the program will try first.
        if (event.dataTransfer.files.length === 0) return;
        event.preventDefault();
        void files(event.dataTransfer.files);
      }}
    >
      <section className="ns-panel">
        <h3>{t('Sources')}</h3>
        {sources.length === 0 ? (
          <p className="muted small">
            {t('Nothing in yet. Put a file, some pasted text or a few spoken words in beside this and it appears here.')}
          </p>
        ) : (
          <ul className="ns-sources">
            {sources.map((one) => {
              const done = progressOf(file, one);
              return (
                <li key={one.id as string}>
                  <div className="ns-source-head">
                    {renaming === (one.id as string) ? (
                      <input
                        autoFocus
                        defaultValue={one.name}
                        aria-label={t('What this source is called')}
                        onBlur={() => setRenaming(null)}
                        onKeyDown={(event) => {
                          if (event.key === 'Escape') setRenaming(null);
                          if (event.key !== 'Enter') return;
                          const next = event.currentTarget.value.trim();
                          if (next.length > 0) {
                            onUpdate((current) => ({
                              ...current,
                              noteSources: current.noteSources.map((row) =>
                                (row.id as string) === (one.id as string) ? { ...row, name: next } : row,
                              ),
                            }));
                          }
                          setRenaming(null);
                        }}
                      />
                    ) : (
                      <>
                        <span className="ns-src-ico" aria-hidden="true">
                          {SOURCE_GLYPHS[one.kind]}
                        </span>
                        <strong>{one.name}</strong>
                      </>
                    )}
                    <span className="ns-src-pc mono" title={t(COVERAGE_IS)}>
                      {sorted(done.share)}
                    </span>
                  </div>
                  <span className="ns-src-bar" aria-hidden>
                    <span className="ns-src-run" style={{ width: percent(done.share) }} />
                  </span>
                  <p className="muted small">
                    {t(NOTE_SOURCE_WORDS[one.kind])} ·{' '}
                    {new Date(one.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} ·{' '}
                    {t('{paragraphs} paragraphs · {words} words', {
                      paragraphs: one.text.split(/\n\s*\n/).filter((part) => part.trim().length > 0).length,
                      words: countWords(one.text).toLocaleString(),
                    })}
                  </p>
                  <div className="ns-source-acts">
                    <button type="button" className="tool" onClick={() => onSort(one.id)}>
                      {t('Sort')}
                    </button>
                    <button
                      type="button"
                      className="ghost"
                      aria-expanded={showing === (one.id as string)}
                      onClick={() => setShowing(showing === (one.id as string) ? null : (one.id as string))}
                    >
                      {showing === (one.id as string) ? t('Hide original') : t('Show original')}
                    </button>
                    <button type="button" className="ghost" onClick={() => setRenaming(one.id as string)}>
                      {t('Rename')}
                    </button>
                  </div>
                  {showing === (one.id as string) ? (
                    // The source as it came in, with nothing over it: no grey,
                    // no marks, no cards. §6's promise is only keepable because
                    // the text is never edited, so this is a read.
                    <pre className="ns-original">{one.text}</pre>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
        {/* §6's promise, said where somebody about to sort can read it. It is
            the sentence that makes the whole room safe to use quickly. */}
        <p className="ns-safe small">
          {tr('Sorting never cuts or deletes. <0>Show original</0> always rebuilds a source exactly as it came in.', { 0: (s) => <strong>{s}</strong> })}
        </p>
        {sources.length > 0 ? (
          <button type="button" className="ns-go" onClick={() => onSort(sources[0]!.id)}>
            {t('Start sorting')}
          </button>
        ) : null}
      </section>

      <section className="ns-panel ns-material">
        <h3>{t('Add material')}</h3>
        {/* **At the top of the page** (addendum 35 §4, from Ken: *where it says
            drop files anywhere on this page, that needs to be at the top of the
            page*). It stood at the **foot**, under the four ways in and the
            loud fifth — so the cheapest way of all to get material in was the
            last thing a writer read, after they had already picked one of the
            others. It says what the whole panel can do, which is a heading's
            place rather than a footnote's. */}
        <div className="ns-drop" aria-hidden="true">
          {t('Drop files anywhere on this page')}
        </div>
        {/* The handoff's four ways in, as tiles rather than as four boxes all
            open at once (§16b). **Paste text and Type directly are one
            control** — a box you put words in — reached through two doors,
            which is addendum 20 §16d's rule rather than a shortcut: what
            differs is what the writer means to do, and the box says which they
            asked for. Two *boxes* would have been the second answer. */}
        <div className="ns-opts">
          {WAYS_IN.map((one) => (
            <button
              key={one.key}
              type="button"
              className={way === one.key ? 'ns-opt on' : 'ns-opt'}
              aria-pressed={way === one.key}
              onClick={() => {
                if (one.key === 'file') {
                  fileBox.current?.click();
                  return;
                }
                setWay(one.key);
              }}
            >
              <span className="ns-opt-ico" aria-hidden="true">
                {one.glyph}
              </span>
              <b>{t(one.label)}</b>
              <span>{t(one.said)}</span>
            </button>
          ))}
        </div>
        <input
          ref={fileBox}
          type="file"
          multiple
          className="ns-file"
          accept={NOTE_SOURCE_ACCEPT}
          aria-label={t('Import notes from a file')}
          onChange={(event) => void files(event.target.files)}
        />

        {way === 'paste' || way === 'typed' ? (
          <label className="ns-add">
            <span>{way === 'paste' ? t('Paste text') : t('Type directly')}</span>
            <textarea
              rows={7}
              value={typed}
              placeholder={way === 'paste' ? t('Paste a page of notes') : t('Write straight in')}
              onChange={(event) => setTyped(event.target.value)}
            />
            <input
              type="text"
              value={name}
              placeholder={t('What to call it')}
              aria-label={t('What to call it')}
              onChange={(event) => setName(event.target.value)}
            />
            <button
              type="button"
              className="tool"
              onClick={() => {
                put(typed, way, name.trim() || (way === 'paste' ? t('Pasted notes') : t('Typed notes')));
                setTyped('');
                setName('');
              }}
            >
              {t('Add it')}
            </button>
          </label>
        ) : null}

        {way === 'notes' ? (
          <NotesFromProject file={file} onPut={(text, named) => put(text, 'notes', named)} />
        ) : null}

        {/* The one the handoff draws large, and it is right to: talking is the
            cheapest way to get a page of notes and the easiest to put off. */}
        <button type="button" className="ns-loud" onClick={() => setWay('dictation')}>
          <span className="ns-opt-ico ns-red" aria-hidden="true">
            ●
          </span>
          <span>
            <b>{t('Raw dictation session')}</b>
            <span>{t('Talk it out. No sorting while you speak. What you say becomes a source.')}</span>
          </span>
        </button>

      </section>

      <Dictation
        armed={way === 'dictation'}
        onPut={(text) => put(text, 'dictation', `Dictated ${new Date().toLocaleDateString()}`)}
        onSay={onSay}
      />
      {session === null ? (
        <p className="ns-foot muted small">
          {t('A sitting starts itself the moment you put something in — nothing is made just by looking.')}
        </p>
      ) : null}
    </div>
  );
}

/**
 * The research shelf as a source (§3's *VC Writer notes*).
 *
 * It reads `researchCategoriesInOrder`, so a sitting's own working categories
 * are not offered: sorting a sitting's cards back into itself would be a loop,
 * and the predicate is research's own rather than a copy here.
 */
function NotesFromProject({
  file,
  onPut,
}: {
  file: ProjectFile;
  onPut(text: string, named: string): void;
}) {
  const folders = researchCategoriesInOrder(file);
  const [pickedId, setPickedId] = useState<string>('');
  const folder = folders.find((one) => (one.id as string) === pickedId) ?? null;
  const items = folder ? cardsIn(file, folder.id) : [];

  return (
    <label className="ns-add">
      <span>{t('Notes already in this project')}</span>
      <select
        value={pickedId}
        aria-label={t('Which research folder to take')}
        onChange={(event) => setPickedId(event.target.value)}
      >
        <option value="">{t('Choose a folder…')}</option>
        {folders.map((one) => (
          <option key={one.id as string} value={one.id as string}>
            {one.name}
          </option>
        ))}
      </select>
      <span className="muted small">
        {folder === null
          ? t('Research notes, old outlines and scene notes can all be sorted again.')
          : items.length === 0
            ? t('Nothing is filed there.')
            : items.length === 1
              ? t('1 note — they come in as one page you can read through.')
              : t('{count} notes — they come in as one page you can read through.', { count: items.length })}
      </span>
      {folder !== null && items.length > 0 ? (
        <button
          type="button"
          className="tool"
          onClick={() =>
            onPut(
              items.map((one) => `## ${one.title}\n\n${one.body}`).join('\n\n'),
              folder.name,
            )
          }
        >
          {tr('Add {name}', { name: folder.name })}
        </button>
      ) : null}
    </label>
  );
}

/**
 * Dictation into a source (§3's *Raw dictation session*).
 *
 * The recogniser is `startDictation`, which addendum 09 §8 built and which is
 * reused whole — what is new here is only that the transcript becomes a
 * **source** rather than typed screenplay elements. Which recogniser there is
 * gets answered by trying, and where there is none the system's is named, which
 * is that module's own rule and its own wording.
 */
function Dictation({
  onPut,
  onSay,
  armed = false,
}: {
  onPut(text: string): void;
  onSay(text: string): void;
  /** Pressed *Raw dictation session* over there — the panel says so here. */
  armed?: boolean;
}) {
  const [running, setRunning] = useState(false);
  const [text, setText] = useState('');
  const [guess, setGuess] = useState('');
  const [seconds, setSeconds] = useState(0);
  const live = useRef<DictationSession | null>(null);
  const kind = dictationKind();

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setSeconds((was) => was + 1), 1000);
    return () => clearInterval(timer);
  }, [running]);

  useEffect(() => () => live.current?.stop(), []);

  const begin = (): void => {
    const session = startDictation({
      onFinal: (heard) => setText((was) => `${was}${was.length > 0 && !was.endsWith(' ') ? ' ' : ''}${heard}`),
      onInterim: setGuess,
      onError: (why) => {
        onSay(why);
        setRunning(false);
      },
      onEnd: () => setRunning(false),
    });
    if (!session) {
      onSay(t('No speech service here — {systemDictationKey} and talk into the box.', { systemDictationKey: systemDictationKey() }));
      return;
    }
    live.current = session;
    setRunning(true);
    setSeconds(0);
  };

  const clock = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

  return (
    <section className={armed ? 'ns-panel ns-dictate armed' : 'ns-panel ns-dictate'}>
      <div className="ns-dictate-head">
        <span className={running ? 'ns-rec on' : 'ns-rec'} aria-hidden="true" />
        <h3>{running ? t('Dictating') : t('Say it out loud')}</h3>
        <span className={running ? 'ns-clock on mono' : 'ns-clock mono'}>{clock}</span>
      </div>
      {/* The waveform the handoff draws. It is **decoration and says so**: no
          speech API here reports a level, so bars that rose and fell would be
          an animation pretending to be a meter. It moves while the recogniser
          is running and stands still when it is not, which is the one thing
          about it that is true. */}
      <div className={running ? 'ns-wave on' : 'ns-wave'} aria-hidden="true">
        {WAVE.map((height, index) => (
          <span key={index} style={{ height: `${height}px`, animationDelay: `${index * 0.08}s` }} />
        ))}
      </div>
      {/* The line the handoff asks for by name, and it is the point of the
          panel: capture is kept apart from organising. */}
      <p className="ns-just-talk">{t('Just talk. You’ll sort it later.')}</p>

      <div className="ns-dictate-bar">
        {running ? (
          <button
            type="button"
            className="tool on"
            onClick={() => {
              live.current?.stop();
              live.current = null;
              setRunning(false);
            }}
          >
            {t('⏸ Pause')}
          </button>
        ) : (
          <button type="button" className="tool" onClick={begin}>
            {t('● Start dictating')}
          </button>
        )}
        <button
          type="button"
          className="tool"
          disabled={text.trim().length === 0}
          onClick={() => {
            live.current?.stop();
            live.current = null;
            setRunning(false);
            onPut(text);
            setText('');
            setGuess('');
            setSeconds(0);
          }}
        >
          {t('Stop & save')}
        </button>
      </div>

      <textarea
        rows={10}
        className="ns-transcript"
        value={guess.length > 0 ? `${text} ${guess}` : text}
        aria-label={t('What has been heard so far')}
        onChange={(event) => {
          setText(event.target.value);
          setGuess('');
        }}
      />
      <p className="muted small">
        {kind === 'system'
          ? t('This build has no speech service. {systemDictationKey} and it types into the box.', { systemDictationKey: systemDictationKey() })
          : t('Correct anything in the box as you go — what is saved is what stands there.')}
      </p>
    </section>
  );
}

// -------------------------------------------------------------------- 2 Sort

function SortTab({
  file,
  session,
  sources,
  source,
  categories,
  display,
  split,
  onDisplay,
  onSource,
  onUpdate,
  onSay,
  onGather,
  onCard,
  onRefine,
}: {
  file: ProjectFile;
  session: NoteSession | null;
  sources: NoteSource[];
  source: NoteSource | null;
  categories: ResearchCategory[];
  display: Display;
  split: ReturnType<typeof useSplit>;
  onDisplay(next: Display): void;
  onSource(id: NoteSourceId): void;
  onUpdate(mutate: (current: ProjectFile) => ProjectFile): void;
  onSay(text: string): void;
  onGather(): void;
  onCard(id: ResearchItemId): void;
  onRefine(): void;
}) {
  const page = useRef<HTMLDivElement | null>(null);
  const [range, setRange] = useState<{ from: number; to: number } | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [naming, setNaming] = useState(false);
  /** The category being renamed, and the one being asked about deleting (from Ken, 11 November). */
  const [renamingCat, setRenamingCat] = useState<string | null>(null);
  const [deletingCat, setDeletingCat] = useState<string | null>(null);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  /**
   * Which folder is open. **Nothing is stored** — which drawer you have in
   * front of you is about this minute, addendum 20 §9h's rail — and only one
   * is open at a time, the panel being a column a writer scans.
   */
  const [openFolder, setOpenFolder] = useState<string | null>(null);
  /** Every note of the sitting, for the folder that is a reading (§17). */
  const notes = useMemo(() => (session ? everyNote(file, session.id) : []), [file, session]);
  /** Which outline row a passage is being dragged over. */
  const [overRow, setOverRow] = useState<string | null>(null);
  /**
   * Which of the two screens is showing (§17). **Nothing is stored** — which
   * one you are sorting into is about this minute, and a writer who left it on
   * Outline a fortnight ago opening on a screen they did not choose is the
   * fault addendum 02 §6d names about a moved window.
   */
  const [where, setWhere] = useState<'folders' | 'outline'>('folders');
  /**
   * The outline as a table (§17): addendum 28's own reading, so the book's
   * chapters and the Outliner's planned rows are one list and neither is
   * copied here.
   */
  const outline = useMemo(() => contentsShelf(file), [file]);

  const pieces = useMemo(() => (source ? piecesOf(file, source) : []), [file, source]);
  /**
   * What is drawn. **Four modes and four different pages**: driving the room
   * found *Hide sorted* and *Unsorted only* drawing exactly the same 358
   * characters, which is two controls for one behaviour and therefore one of
   * them lying about what it does. The difference the handoff means is *in
   * place* against *run together* — hiding keeps a mark where the sorted
   * stretch was, so the page keeps its shape and a writer can see where they
   * have been, and *unsorted only* takes even that away.
   */
  const shown =
    display === 'all' || display === 'grey' ? pieces : pieces.filter((one) => !one.sorted || display === 'hide');

  if (session === null || source === null) {
    return (
      <div className="ns-empty">
        <p>{t('Nothing to sort yet.')}</p>
        <button type="button" className="tool" onClick={onGather}>
          {t('Go to Gather and put something in')}
        </button>
      </div>
    );
  }

  /** File the highlighted passage into a category — the press and the drop. */
  const file_ = (into: ResearchCategoryId, asked: { from: number; to: number } | null): void => {
    const where = asked ?? range;
    if (!where) {
      onSay(t('Highlight some words first.'));
      return;
    }
    const offer = extractOffer(file, { sourceId: source.id, ...where, categoryId: into });
    if (!offer.can) {
      onSay(offer.says);
      return;
    }
    // A source sorted to its last word goes to Research's Sorted notes (from Ken, 11 and 16 November).
    onUpdate((current) => archiveSortedSources(extractToCategory(current, { sourceId: source.id, ...where, categoryId: into }).file));
    onSay(offer.says);
    setRange(null);
    window.getSelection?.()?.removeAllRanges();
  };

  /** File the highlighted passage straight under a chapter or section (§17). */
  const intoOutline = (row: ContentsRow, asked: { from: number; to: number } | null): void => {
    const where = asked ?? range;
    if (!where || !session || !source) {
      onSay(t('Highlight some words first.'));
      return;
    }
    const offer = outlineDropOffer(file, {
      sessionId: session.id,
      sourceId: source.id,
      ...where,
      where: describeContentsRow(row, file),
    });
    if (!offer.can) {
      onSay(offer.says);
      return;
    }
    onUpdate(
      (current) =>
        archiveSortedSources(extractToOutline(current, {
          sessionId: session.id,
          sourceId: source.id,
          ...where,
          place: row.place,
        }).file),
    );
    onSay(offer.says);
    setRange(null);
    window.getSelection?.()?.removeAllRanges();
  };

  /**
   * **Shift and drag carries the highlighted passage** (from Ken, 11 November:
   * *when you're trying to drag across, sometimes it just unhighlights
   * everything. So let's do a shift drag with the left mouse button*). A
   * plain press on highlighted text is the browser's to read as starting a
   * new highlight, which is what lost the passage; holding Shift tells this
   * room the press is a carry instead. The passage stays highlighted, a chip
   * follows the pointer, the category or outline row under it is lit, and
   * letting go files it there. Escape, or letting go anywhere else, puts it
   * down. The browser's own drag of a selection still works as before.
   */
  const [carry, setCarry] = useState<{ range: { from: number; to: number }; x: number; y: number } | null>(null);
  const carryTarget = (x: number, y: number): string | null =>
    (document.elementFromPoint?.(x, y)?.closest('[data-ns-drop]') as HTMLElement | null)?.dataset['nsDrop'] ?? null;
  const startCarry = (event: React.MouseEvent) => {
    if (!event.shiftKey || event.button !== 0) return;
    const held = range ?? liveRange(page.current);
    if (!held || held.to <= held.from) return;
    // Not the browser's: a Shift-press would otherwise stretch or drop the highlight.
    event.preventDefault();
    setRange(held);
    setCarry({ range: held, x: event.clientX, y: event.clientY });
  };
  useEffect(() => {
    if (!carry) return undefined;
    const lightUnder = (x: number, y: number) => {
      const target = carryTarget(x, y);
      setOver(target?.startsWith('cat:') ? target.slice(4) : null);
      setOverRow(target?.startsWith('row:') ? target.slice(4) : null);
    };
    const move = (event: MouseEvent) => {
      setCarry((was) => (was ? { ...was, x: event.clientX, y: event.clientY } : was));
      lightUnder(event.clientX, event.clientY);
    };
    const finish = (event: MouseEvent) => {
      const target = carryTarget(event.clientX, event.clientY);
      const held = carry.range;
      setCarry(null);
      setOver(null);
      setOverRow(null);
      if (target?.startsWith('cat:')) {
        const into = categories.find((one) => (one.id as string) === target.slice(4));
        if (into) file_(into.id, held);
      } else if (target?.startsWith('row:')) {
        const row = outline.find((one) => placeKey(one.place) === target.slice(4));
        if (row) intoOutline(row, held);
      }
    };
    const cancel = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setCarry(null);
      setOver(null);
      setOverRow(null);
    };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', finish);
    window.addEventListener('keydown', cancel);
    return () => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', finish);
      window.removeEventListener('keydown', cancel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [carry?.range.from, carry?.range.to, carry !== null]);

  /** What the highlighted passage looks like, where anything does (§15). */
  const looksLike = (() => {
    if (!range || !session) return null;
    const passage = source.text.slice(range.from, range.to).trim();
    if (passage.length < 12) return null;
    const best = scoreCategories(file, session.id, passage)[0];
    return best && worthSaying(best)
      ? { categoryId: best.categoryId, name: best.name, why: sayWhy(best) }
      : null;
  })();

  const offerFor = (into: ResearchCategory): string =>
    range
      ? extractOffer(file, { sourceId: source.id, ...range, categoryId: into.id }).says
      : t('Highlight a passage on the left, then press {into}.', { into: into.name });

  return (
    <div className="ns-sort">
      <section className="ns-panel ns-raw" style={{ flexBasis: `${split.size}px` }}>
        <div className="ns-src-tabs">
          <SourcePicker file={file} sources={sources} chosen={source} onSource={onSource} />
          <button type="button" className="ns-src-tab add" onClick={onGather}>
            {t('+ Add source')}
          </button>
        </div>

        <div className="ns-modes" role="group" aria-label={t('What to show of the source')}>
          {DISPLAYS.map((one) => (
            <button
              key={one.key}
              type="button"
              className={display === one.key ? 'ns-mode on' : 'ns-mode'}
              aria-pressed={display === one.key}
              title={t(one.hint)}
              onClick={() => onDisplay(one.key)}
            >
              {t(one.label)}
            </button>
          ))}
        </div>

        {/* **Not `draggable`.** It was, and measuring the real browser showed
            what that costs: a `draggable` element cannot have text selected
            inside it with the mouse at all, so the first of the module's four
            verbs — read, *highlight*, drag, drop — did not work. Chromium drags
            a selection of its own accord and fires `dragstart` here as it goes,
            so the drag is the browser's affordance rather than an attribute,
            and what this room supplies is the press. */}
        <div
          className={`ns-page ns-page-${display}`}
          ref={page}
          onMouseDown={startCarry}
          onMouseUp={() => {
            if (!carry) setRange(liveRange(page.current));
          }}
          onKeyUp={() => setRange(liveRange(page.current))}
          onDragStart={(event) => {
            const where = liveRange(page.current);
            if (!where) {
              event.preventDefault();
              return;
            }
            setRange(where);
            // Claimed by a MIME type of its own, so dragging text anywhere else
            // in the program is left entirely alone (`carry-work.ts`).
            event.dataTransfer.setData(PASSAGE, JSON.stringify(where));
            event.dataTransfer.effectAllowed = 'copy';
          }}
        >
          {shown.map((piece) =>
            piece.sorted && display === 'hide' ? (
              // In place: a mark standing for what has gone, saying how much,
              // and never selectable — there is nothing there to highlight.
              <span
                key={`${piece.from}-${piece.to}`}
                className="ns-elided"
                title={t('{from} characters, already sorted', { from: piece.to - piece.from })}
              >
                ⋯
              </span>
            ) : (
              <span
                key={`${piece.from}-${piece.to}`}
                data-from={piece.from}
                className={piece.sorted ? 'ns-done' : 'ns-todo'}
              >
                {piece.text}
              </span>
            ),
          )}
        </div>

        {carry ? (
          <div className="ns-carry" style={{ left: carry.x + 14, top: carry.y + 10 }} aria-hidden="true">
            {source.text.slice(carry.range.from, Math.min(carry.range.to, carry.range.from + 60)).trim()}
            {carry.range.to - carry.range.from > 60 ? '…' : ''}
          </div>
        ) : null}
        <p className="ns-foot muted small">
          {/* The mockup's *p. 3 of 20*, said in the unit this room actually
              has. A source is a string rather than a paginated document, so
              *page* would be a number nobody could check; paragraphs are what
              `piecesOf` and `whereFrom` already count, and a card's own
              reference says ¶ too. */}
          {/* Where you are, and **only once there is a where**: with nothing
              highlighted the honest answer is how long the page is, not
              paragraph zero of five. */}
          <span className="mono">
            {range
              ? `¶ ${countParagraphs(source.text.slice(0, range.from)) || 1} of ${countParagraphs(source.text)}`
              : `${countParagraphs(source.text)} paragraphs`}
          </span>
          <span className="ns-foot-rule" aria-hidden="true" />
          {range ? (
            <>
              {range.to - range.from} characters highlighted — hold <kbd>{t('Shift')}</kbd> and drag them onto a category or an
              outline row, or press one.
              {/* §15's **Suggest Destination**, which is `scoreCategories`
                  pointed at the live selection: the same engine as the panel
                  below, said where the writer's hands already are. */}
              {looksLike ? (
                <>
                  {' '}
                  <button
                    type="button"
                    className="ghost small ns-looks"
                    title={looksLike.why}
                    onClick={() => file_(looksLike.categoryId, range)}
                  >
                    {tr('Looks like {name} →', { name: looksLike.name })}
                  </button>
                </>
              ) : null}
            </>
          ) : (
            <>
              {tr('Highlight a passage, then hold <0>Shift</0> and drag it with the left mouse button onto a category or an outline row — or press one. Nothing is ever cut from this page.', { 0: (s) => <kbd>{s}</kbd> })}
            </>
          )}
          {/* The handoff puts this in the Sort footer as well as on Gather: a
              writer looking at a greyed page is exactly who wants to see what
              the page said before anybody touched it. It is the same read
              (§6), reached from the other room. */}
          <button type="button" className="ghost small ns-see-raw" onClick={onGather}>
            {t('Show original source')}
          </button>
        </p>
      </section>

      <div className="split-handle" role="separator" aria-label={t('Resize the raw notes')} {...split.dividerProps} />

      <section className="ns-panel ns-stacks">
        <div className="ns-stacks-head">
          {/* **Two screens rather than two tables** (§17, from Ken: *you'll
              have a categories tab, and then you'll have an outline tab for
              sorting, which will give you two separate screens*). Both answer
              *where does this passage go* and they answer it about different
              things — which shelf a note sits on, and where it belongs in the
              book (addendum 28 §3) — so stacking them in one column made a
              writer scroll past one to reach the other and read as one long
              list of places. The switch is **absent where there is no outline
              to show**, a tab that can only be empty being one that lies. */}
          {outline.length > 0 ? (
            <div className="ns-where" role="tablist" aria-label={t('Sort into')}>
              <button
                type="button"
                role="tab"
                aria-selected={where === 'folders'}
                className={where === 'folders' ? 'ns-where-tab on' : 'ns-where-tab'}
                onClick={() => setWhere('folders')}
              >
                {t('Categories')}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={where === 'outline'}
                className={where === 'outline' ? 'ns-where-tab on' : 'ns-where-tab'}
                onClick={() => setWhere('outline')}
              >
                {t('Outline')}
              </button>
            </div>
          ) : (
            <h3>{t('Categories')}</h3>
          )}
          {naming ? (
            <input
              autoFocus
              placeholder={t('What it is called')}
              aria-label={t('What the new category is called')}
              onBlur={() => setNaming(false)}
              onKeyDown={(event) => {
                if (event.key === 'Escape') setNaming(false);
                if (event.key !== 'Enter') return;
                const name = event.currentTarget.value.trim();
                if (name.length > 0) {
                  onUpdate((current) => addSortCategory(current, { sessionId: session.id, name }).file);
                }
                setNaming(false);
              }}
            />
          ) : (
            where === 'folders' ? (
              <span className="ns-cat-tools">
                <button type="button" className="tool" onClick={() => setNaming(true)}>
                  {t('+ Category')}
                </button>
                <button
                  type="button"
                  className="tool"
                  aria-expanded={templatesOpen}
                  onClick={() => setTemplatesOpen(!templatesOpen)}
                >
                  {t('Use template')}
                </button>
              </span>
            ) : null
          )}
        </div>

        {templatesOpen && where === 'folders' ? (
          <TemplatePanel
            file={file}
            sessionId={session.id}
            onApply={(template) => {
              const added = applyCategoryTemplate(file, session.id, template).added;
              onUpdate((current) => applyCategoryTemplate(current, session.id, template).file);
              onSay(added === 0 ? t('Every category in {template} is here already.', { template: template.name }) : t('Added the categories from {template}.', { template: template.name }));
              setTemplatesOpen(false);
            }}
            onSay={onSay}
            onClose={() => setTemplatesOpen(false)}
          />
        ) : null}

        {where === 'folders' && categories.length === 0 ? (
          <p className="muted small">
            {t('No categories yet. Make one and the passages you highlight have somewhere to go — you can rename and rearrange them afterwards.')}
          </p>
        ) : where === 'folders' ? (
          <>
            {/* **Folders, stacked, and you can look inside one** (§17, from
                Ken: *the categories also need to show up in a box stacked on
                top of each other… like it looks like the outline, but it's
                little folders. And then you can click in those folders and see
                the notes in that folder*).

                Two things change and both are his. They were a **row that
                wrapped**, so a dozen folders read as a paragraph of boxes
                rather than a list; and §8's **chip** — a folder with nothing in
                it drawn small — is **gone rather than kept beside them**, that
                decision having been made so fifteen categories would fit across
                a row, which a column does by being a column. A folder is a
                folder whether or not anything is in it.

                And a press opens one. It could not before: `file_` refuses
                with *Highlight some words first* where nothing is in hand, so
                the only thing a writer could do to a folder was file into it,
                and what was inside could be read only from another tab.
                **With nothing in hand the press opens it rather than
                refusing** — addendum 28 §4c's own rule, in the room it came
                from — so the drag still files, the press still files while a
                passage is held, and the gesture that was a refusal is now the
                way in. */}
            <div className="ns-folders">
              {/* **All notes**, which is the ask said twice (*Definitely need
                  a way to see all notes*). It is a **reading and not a place**,
                  so it takes no drop and carries no colour: every note of the
                  sitting with the folder it is in, which is the one list this
                  room never had. */}
              <div className={openFolder === ALL_NOTES ? 'ns-folder all open' : 'ns-folder all'}>
                <button
                  type="button"
                  className="ns-folder-head"
                  aria-expanded={openFolder === ALL_NOTES}
                  onClick={() => setOpenFolder(openFolder === ALL_NOTES ? null : ALL_NOTES)}
                >
                  <span className="ns-fold-arrow" aria-hidden="true">
                    {openFolder === ALL_NOTES ? '▾' : '▸'}
                  </span>
                  {t('All notes')}
                  <span className="muted small">{notes.length}</span>
                </button>
                {openFolder === ALL_NOTES ? (
                  <div className="ns-folder-cards">
                    {notes.length === 0 ? (
                      <p className="muted small">
                        {t('Nothing yet. Highlight a passage on the left and drop it into a folder.')}
                      </p>
                    ) : (
                      notes.map((one) => (
                        <button
                          key={one.card.id as string}
                          type="button"
                          className="ns-card mini"
                          onClick={() => {
                            onCard(one.card.id);
                            onRefine();
                          }}
                        >
                          <span className="ns-card-title">{one.card.title}</span>
                          <span className="ns-card-body">{one.card.body}</span>
                          <span className="ns-card-from mono">
                            {one.where} · {whereFrom(file, one.card)}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                ) : null}
              </div>

              {categories.map((one) => {
                const held = cardsIn(file, one.id);
                const open = openFolder === (one.id as string);
                return (
                  <div
                    key={one.id as string}
                    className={
                      (over === (one.id as string) ? 'ns-folder over' : 'ns-folder') + (open ? ' open' : '')
                    }
                    style={one.color ? ({ '--ns-tint': one.color } as React.CSSProperties) : undefined}
                    data-ns-drop={`cat:${one.id as string}`}
                    onDragOver={(event) => {
                      if (!event.dataTransfer.types.includes(PASSAGE)) return;
                      event.preventDefault();
                      setOver(one.id as string);
                    }}
                    onDragLeave={(event) => {
                      // Only when the pointer has left the whole category, not
                      // crossed onto its name or count inside it (from Ken: *wherever
                      // you're dragging it to highlight*).
                      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(null);
                    }}
                    onDrop={(event) => {
                      setOver(null);
                      const raw = event.dataTransfer.getData(PASSAGE);
                      if (!raw) return;
                      event.preventDefault();
                      try {
                        file_(one.id, JSON.parse(raw) as { from: number; to: number });
                      } catch {
                        onSay(t('That drop could not be read.'));
                      }
                    }}
                  >
                    <button
                      type="button"
                      className="ns-folder-head"
                      title={offerFor(one)}
                      aria-expanded={open}
                      onClick={() => {
                        // The press files what is in hand, and where nothing
                        // is held it opens the folder rather than refusing.
                        if (range) file_(one.id, null);
                        else setOpenFolder(open ? null : (one.id as string));
                      }}
                    >
                      <span className="ns-fold-arrow" aria-hidden="true">
                        {open ? '▾' : '▸'}
                      </span>
                      <span className="ns-dot" />
                      {renamingCat === (one.id as string) ? null : one.name}
                      <span className="muted small">{held.length}</span>
                    </button>
                    {renamingCat === (one.id as string) ? (
                      <input
                        className="ns-cat-rename"
                        autoFocus
                        defaultValue={one.name}
                        aria-label={t('New name for {value}', { value: one.name })}
                        onBlur={() => setRenamingCat(null)}
                        onKeyDown={(event) => {
                          if (event.key === 'Escape') setRenamingCat(null);
                          if (event.key !== 'Enter') return;
                          const name = event.currentTarget.value.trim();
                          if (name) onUpdate((current) => updateResearchCategory(current, one.id, { name }));
                          setRenamingCat(null);
                        }}
                      />
                    ) : (
                      <span className="ns-cat-edit">
                        <button
                          type="button"
                          className="ghost small"
                          aria-label={`Rename ${one.name}`}
                          title={t('Rename')}
                          onClick={() => setRenamingCat(one.id as string)}
                        >
                          ✎
                        </button>
                        <button
                          type="button"
                          className="ghost small"
                          aria-label={t('Delete {name}', { name: one.name })}
                          title={t('Delete — its notes go back to Unsorted')}
                          onClick={() => setDeletingCat(one.id as string)}
                        >
                          ×
                        </button>
                      </span>
                    )}
                    {deletingCat === (one.id as string) ? (
                      <div className="ns-cat-confirm" role="alertdialog" aria-label={t('Delete {name}?', { name: one.name })}>
                        <span className="small">
                          {held.length === 0
                            ? t('Delete {name}? Nothing is filed in it.', { name: one.name })
                            : held.length === 1
                              ? t('Delete {name}? Its note goes back to Unsorted; nothing is lost.', { name: one.name })
                              : t('Delete {name}? Its {count} notes go back to Unsorted; nothing is lost.', { name: one.name, count: held.length })}
                        </span>
                        <button
                          type="button"
                          className="tool"
                          onClick={() => {
                            {
                              const into = unsortedOf(file, session.id);
                              if (into) onUpdate((current) => removeSortCategory(current, one.id, into.id));
                            }
                            setDeletingCat(null);
                          }}
                        >
                          {t('Delete')}
                        </button>
                        <button type="button" className="ghost small" onClick={() => setDeletingCat(null)}>
                          {t('Keep')}
                        </button>
                      </div>
                    ) : null}
                    {open ? (
                      <div className="ns-folder-cards">
                        {held.length === 0 ? (
                          <p className="muted small">{t('Nothing filed here yet.')}</p>
                        ) : (
                          held.map((held_) => (
                            <button
                              key={held_.id as string}
                              type="button"
                              className="ns-card mini"
                              onClick={() => {
                                onCard(held_.id);
                                onRefine();
                              }}
                            >
                              <span className="ns-card-title">{held_.title}</span>
                              <span className="ns-card-body">{held_.body}</span>
                              {/* The lineage on the face of the card, which is
                                  what makes it an index card rather than a
                                  coloured box: *Brainstorm \u00b63*, read by
                                  `whereFrom` and stored nowhere, so cutting the
                                  source says so here. */}
                              <span className="ns-card-from mono">{whereFrom(file, held_)}</span>
                            </button>
                          ))
                        )}
                      </div>
                    ) : null}
                    {over === (one.id as string) ? <span className="ns-card slot">{t('Drop to add a note')}</span> : null}
                  </div>
                );
              })}
            </div>
          </>
        ) : null}

        {/* **The outline, as a second table** (§17, from Ken: *make a second
            table for the outline in the sorting area that just shows outline
            chapters sections and subsections*).

            It is `contentsShelf` — addendum 28's own reading, which already
            lists the book's chapters and sections and then the Outliner's rows
            that are still plans — so **nothing about the outline is copied
            here**: a chapter renamed in the Outliner is renamed on this table
            with nothing run, and a section added there appears here, which is
            his *it will continually update with new sections*. The count is the
            notes already filed under that row, his *it'll show what notes are
            sorted into those categories*.

            **Absent where there is nothing to drop onto** rather than an empty
            table, and the folders above are untouched: a folder says which
            shelf a note is on and a row here says where it belongs in the book,
            which are two questions (addendum 28 §3). */}
        {where === 'outline' && session && outline.length > 0 ? (
          <div className="ns-outline">
            <p className="field-note">
              {t('Drop a passage on a chapter or section to file it there. It waits in Unsorted until you give it a folder.')}
            </p>
            <div className="ns-outline-rows">
              {outline.map((row) => {
                const key = placeKey(row.place);
                const says = range
                  ? outlineDropOffer(file, {
                      sessionId: session.id,
                      sourceId: source.id,
                      ...range,
                      where: describeContentsRow(row, file),
                    }).says
                  : t('Highlight a passage on the left, then press {number}.', { number: row.title || row.number });
                return (
                  <button
                    key={key}
                    type="button"
                    className={
                      (overRow === key ? 'ns-outline-row over' : 'ns-outline-row') +
                      (row.planned ? ' planned' : '') +
                      ` d${row.depth}`
                    }
                    title={says}
                    data-ns-drop={`row:${key}`}
                    onClick={() => intoOutline(row, null)}
                    onDragOver={(event) => {
                      if (!event.dataTransfer.types.includes(PASSAGE)) return;
                      event.preventDefault();
                      setOverRow(key);
                    }}
                    onDragLeave={(event) => {
                      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOverRow(null);
                    }}
                    onDrop={(event) => {
                      setOverRow(null);
                      const raw = event.dataTransfer.getData(PASSAGE);
                      if (!raw) return;
                      event.preventDefault();
                      try {
                        intoOutline(row, JSON.parse(raw) as { from: number; to: number });
                      } catch {
                        onSay(t('That drop could not be read.'));
                      }
                    }}
                  >
                    <span className="ns-outline-n mono">{row.number}</span>
                    <span className="ns-outline-name">{row.title || 'Untitled'}</span>
                    {/* Said rather than hidden: a chapter the book has and one
                        that is still a plan are two different things to aim
                        research at (addendum 28 §4c). */}
                    {row.planned ? <span className="ns-outline-plan">{t('plan')}</span> : null}
                    <span className="muted small">{row.notes.length}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

        {/* Auto-sort suggestions (§14). **Under the stacks rather than in
            Refine**, where the handoff draws them: they are about the material
            still in the raw notes, and by the time a writer is refining, every
            card is already filed and the panel would have nothing to say. Here
            approving one greys the passage on the left an inch away, which is
            the whole of why it is trustworthy. */}
        {session ? (
          <Suggestions
            file={file}
            session={session}
            sourceId={source.id}
            onUpdate={onUpdate}
            onSay={onSay}
          />
        ) : null}
      </section>
    </div>
  );
}

/**
 * The suggestion panel (§14), and every rule it keeps is one sentence.
 *
 * **Nothing moves until you approve**, said on the panel and true by
 * construction: a suggestion is a reading, so there is nothing to undo if it is
 * ignored and nothing to clean up if it is dismissed.
 *
 * **Every row says why**, in a fact about the writer's own filing rather than a
 * verdict — which is what a writer checks the second time and trusts the tenth.
 *
 * **The switch is per machine and dismissing is about this minute**: whether
 * you want the panel at all is a fact about how you work, while *not that one*
 * is about this reading of these notes, and the reading changes every time
 * anything is filed.
 */
function Suggestions({
  file,
  session,
  sourceId,
  onUpdate,
  onSay,
}: {
  file: ProjectFile;
  session: NoteSession;
  sourceId: NoteSourceId;
  onUpdate(mutate: (current: ProjectFile) => ProjectFile): void;
  onSay(text: string): void;
}) {
  const [on, setOn] = usePreference<boolean>('sorterSuggest', true);
  const [dismissed, setDismissed] = useState<readonly string[]>([]);
  const [ticked, setTicked] = useState<readonly string[]>([]);
  const [ideasOpen, setIdeasOpen] = useState(false);
  /**
   * The model's half of *Suggest new categories* (§14a).
   *
   * **Held in the screen and never stored**: names asked for once are about
   * this pile as it stands, and filing anything changes what the answer would
   * be. They are cleared whenever the reading's own ideas change beneath them,
   * which is the same argument said in code.
   */
  const [named, setNamed] = useState<readonly { name: string; because: string }[]>([]);
  const [naming, setNaming] = useState(false);
  const [canName, setCanName] = useState<{ available: boolean; reason: string | null } | null>(null);

  const all = useMemo(
    () => (on ? suggestPlacements(file, session.id, { sourceId, limit: 24 }) : []),
    [on, file, session.id, sourceId],
  );
  const rows = all.filter((one) => !dismissed.includes(placementKey(one)));
  const putAside = all.length - rows.length;
  const chosen = rows.filter((one) => ticked.includes(placementKey(one)));
  const read = ideasOpen ? suggestCategories(file, session.id) : [];
  const ideas: CategoryIdea[] = ideasOpen ? mergeIdeas(file, session.id, read, named) : [];

  // Whether names can be asked for at all, so the button is **absent rather
  // than greyed**: the panel is complete without it — the read ideas are the
  // feature and this is more of them — so its absence is not a hole.
  useEffect(() => {
    if (!ideasOpen || canName !== null) return;
    const bridge = window.vcwriter;
    if (!bridge?.noteCategoriesStatus) {
      // No bridge at all: the read ideas are the whole panel, and it says
      // nothing about a button that was never going to be there.
      setCanName({ available: false, reason: null });
      return;
    }
    let alive = true;
    void bridge.noteCategoriesStatus().then((answer) => {
      if (!alive) return;
      setCanName(
        answer.ok && answer.data
          ? answer.data
          : { available: false, reason: answer.error ?? t('Naming groupings is unavailable.') },
      );
    });
    return () => {
      alive = false;
    };
  }, [ideasOpen, canName]);

  return (
    <div className="ns-suggest">
      <div className="ns-suggest-head">
        <h3>{t('Suggestions')}</h3>
        <label className="ns-switch">
          {/* Named for **what it switches**, not for which way it is turned:
              *On* is not the name of a control (addendum 02 §4a's switch, whose
              whole point is that *off* means nothing on its own). */}
          <input
            type="checkbox"
            checked={on}
            aria-label={t('Suggest where unsorted passages belong')}
            onChange={(event) => setOn(event.target.checked)}
          />
          <span className="muted small">{on ? t('On') : t('Off')}</span>
        </label>
      </div>

      {!on ? (
        <p className="muted small">
          {t('Off. Turn it on and the unsorted passages that look like one of your categories are listed here.')}
        </p>
      ) : (
        <>
          <p className="muted small">{describeSuggestions(file, session.id, rows, putAside)}</p>

          {putAside > 0 && rows.length > 0 ? (
            <button type="button" className="ghost small ns-bring-back" onClick={() => setDismissed([])}>
              {putAside === 1 ? t('Bring back the one I put aside') : t('Bring back the {putAside} I put aside', { putAside })}
            </button>
          ) : null}
          {putAside > 0 && rows.length === 0 ? (
            <button type="button" className="tool" onClick={() => setDismissed([])}>
              {t('Bring them back')}
            </button>
          ) : null}

          {rows.length > 0 ? (
            <ul className="ns-suggest-rows">
              {rows.map((one) => {
                const key = placementKey(one);
                return (
                  <li key={key}>
                    <label className="ns-suggest-row">
                      <input
                        type="checkbox"
                        checked={ticked.includes(key)}
                        aria-label={t('Put “{title}” in {nameOfCategory}', { title: one.title, nameOfCategory: nameOfCategory(file, one) })}
                        onChange={(event) =>
                          setTicked(
                            event.target.checked
                              ? [...ticked, key]
                              : ticked.filter((other) => other !== key),
                          )
                        }
                      />
                      <span className="ns-suggest-words">
                        <span className="ns-suggest-passage">{one.passage}</span>
                        <span className="muted small">{one.because}</span>
                      </span>
                      <span className="ns-suggest-into">→ {nameOfCategory(file, one)}</span>
                    </label>
                    <button
                      type="button"
                      className="ghost item-x"
                      aria-label={t('Not that one: “{title}”', { title: one.title })}
                      onClick={() => setDismissed([...dismissed, key])}
                    >
                      ✕
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : null}

          <div className="ns-suggest-acts">
            <button
              type="button"
              className="tool"
              disabled={chosen.length === 0}
              onClick={() => {
                let made = 0;
                onUpdate((current) => {
                  const done = approvePlacements(current, chosen);
                  made = done.made;
                  return done.file;
                });
                onSay(made === 1 ? t('1 card made, and the passage is grey.') : t('{made} cards made.', { made }));
                setTicked([]);
              }}
            >
              {chosen.length === 0 ? t('Approve') : `Approve ${chosen.length}`}
            </button>
            {rows.length > 0 ? (
              <button
                type="button"
                className="ghost"
                onClick={() => {
                  setDismissed(all.map(placementKey));
                  setTicked([]);
                }}
              >
                {t('Dismiss all')}
              </button>
            ) : null}
            <button
              type="button"
              className={ideasOpen ? 'ghost on' : 'ghost'}
              aria-pressed={ideasOpen}
              onClick={() => setIdeasOpen(!ideasOpen)}
            >
              {t('Suggest new categories')}
            </button>
          </div>

          {ideasOpen ? (
            <>
              {ideas.length === 0 ? (
                <p className="muted small">
                  {t('Nothing repeats often enough in what is left to be worth a category of its own.')}
                </p>
              ) : (
                <ul className="ns-ideas">
                  {ideas.map((idea) => (
                    <li key={idea.name}>
                      <button
                        type="button"
                        className="tool"
                        title={idea.because}
                        onClick={() => {
                          onUpdate((current) =>
                            addSortCategory(current, { sessionId: session.id, name: idea.name }).file,
                          );
                          // Made empty, never filled — whichever half proposed
                          // it. The passages then suggest themselves into it,
                          // which is the writer's press (spec §15's caveat).
                          onSay(t('{idea} is a category now. Nothing has been filed in it.', { idea: idea.name }));
                        }}
                      >
                        + {idea.name}
                      </button>
                      {/* **Which half said it, on the row**: a counted idea is
                          something a writer can go and check, a named one is
                          something they can only judge, and the two are not the
                          same kind of claim (`found`, addendum 25 §2). */}
                      {idea.found === 'suggested' ? (
                        <span className="ns-from-model" title={t('Named by reading the unsorted notes')}>
                          {t('suggested')}
                        </span>
                      ) : null}
                      <span className="muted small">{idea.because}</span>
                    </li>
                  ))}
                </ul>
              )}

              {canName?.available ? (
                <div className="ns-name-more">
                  <button
                    type="button"
                    className="tool"
                    disabled={naming}
                    onClick={() => {
                      const read_ = whatToRead(file, session.id);
                      if (read_.passages.length === 0) {
                        onSay(t('There is nothing unsorted left to read.'));
                        return;
                      }
                      const bridge = window.vcwriter;
                      if (!bridge?.suggestNoteCategories) return;
                      setNaming(true);
                      void bridge
                        .suggestNoteCategories(read_)
                        .then((answer) => {
                          if (answer.ok && answer.data) setNamed(answer.data);
                          else onSay(answer.error ?? t('The groupings could not be named.'));
                        })
                        .finally(() => setNaming(false));
                    }}
                  >
                    {naming ? t('Reading the notes…') : t('Name more from the notes')}
                  </button>
                  {/* Said beside the press, because a writer sending a page of
                      private notes somewhere should be told that is what it
                      does (addendum 16 §10's rule about what leaves). */}
                  <span className="muted small">
                    {t('Sends the unsorted passages and your category names. Nothing is filed.')}
                  </span>
                </div>
              ) : canName ? (
                // Absent rather than greyed, with the reason said once.
                <p className="muted small">{canName.reason}</p>
              ) : null}
            </>
          ) : null}
        </>
      )}
    </div>
  );
}

/** What a placement's category is called. */
const nameOfCategory = (file: ProjectFile, one: Placement): string =>
  file.researchCategories.find((row) => (row.id as string) === (one.categoryId as string))?.name ??
  'a category that has gone';

// ------------------------------------------------------------------ 3 Refine

function RefineTab({
  file,
  session,
  categories,
  pile,
  categoryId,
  card,
  picked,
  onCategory,
  onCard,
  onPicked,
  onUpdate,
  onSay,
}: {
  file: ProjectFile;
  session: NoteSession | null;
  categories: ResearchCategory[];
  pile: ResearchCategory | null;
  categoryId: ResearchCategoryId | null;
  card: ResearchItem | null;
  picked: readonly string[];
  onCategory(id: ResearchCategoryId | null): void;
  onCard(id: ResearchItemId | null): void;
  onPicked(next: readonly string[]): void;
  onUpdate(mutate: (current: ProjectFile) => ProjectFile): void;
  onSay(text: string): void;
}) {
  const [asking, setAsking] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [splitting, setSplitting] = useState(false);
  /** Where a dragged card would land: the gold line the handoff draws. */
  const [landing, setLanding] = useState<number | null>(null);
  const all = pile ? [...categories, pile] : categories;
  const here =
    all.find((one) => (one.id as string) === (categoryId as string)) ?? categories[0] ?? pile ?? null;
  const cards = here ? cardsIn(file, here.id) : [];

  if (session === null) {
    return <div className="ns-empty">{t('Nothing to refine yet.')}</div>;
  }

  return (
    <div className="ns-refine">
      <section className="ns-panel ns-tree">
        <h3>{t('Categories')}</h3>
        <ul>
          {all.map((one) => {
            const isPile = (one.id as string) === (pile?.id as string);
            const held = cardsIn(file, one.id);
            return (
              <li key={one.id as string} className={isPile ? 'ns-pile' : undefined}>
                <div className={(here?.id as string) === (one.id as string) ? 'item-row on' : 'item-row'}>
                  {renaming === (one.id as string) ? (
                    <input
                      autoFocus
                      defaultValue={one.name}
                      aria-label={t('What this category is called')}
                      onBlur={() => setRenaming(null)}
                      onKeyDown={(event) => {
                        if (event.key === 'Escape') setRenaming(null);
                        if (event.key !== 'Enter') return;
                        const name = event.currentTarget.value.trim();
                        if (name.length > 0) {
                          onUpdate((current) => updateResearchCategory(current, one.id, { name }));
                        }
                        setRenaming(null);
                      }}
                    />
                  ) : (
                    <button type="button" className="ghost ns-tree-name" onClick={() => onCategory(one.id)}>
                      <span className="ns-dot" style={one.color ? { background: one.color } : undefined} />
                      {one.name}
                      <span className="muted small">{held.length}</span>
                    </button>
                  )}
                  {/* The pile is where a deleted category's cards land, so it
                      has no × and no rename — absent with the reason said,
                      rather than a control that can only refuse. */}
                  {isPile ? null : (
                    <>
                      <button
                        type="button"
                        className="ghost item-x"
                        aria-label={`Rename ${one.name}`}
                        onClick={() => setRenaming(one.id as string)}
                      >
                        ✎
                      </button>
                      <button
                        type="button"
                        className="ghost item-x"
                        aria-label={t('Delete {name}', { name: one.name })}
                        onClick={() => setAsking(one.id as string)}
                      >
                        ✕
                      </button>
                    </>
                  )}
                </div>

                {isPile ? (
                  <p className="muted small row-note">{t('Where a deleted category’s cards land. It stays.')}</p>
                ) : null}

                {asking === (one.id as string) ? (
                  <div className="row-ask">
                    <p className="muted small">{categoryRemoval(file, one.id)}</p>
                    <div className="ns-ask-acts">
                      <button
                        type="button"
                        className="tool"
                        onClick={() => {
                          if (!pile) return;
                          onUpdate((current) => removeSortCategory(current, one.id, pile.id));
                          setAsking(null);
                          onCategory(null);
                        }}
                      >
                        {t('Delete it')}
                      </button>
                      {/* Merge into… is the same act with a different target,
                          which is why there is one function and not two. */}
                      {categories.length > 1 ? (
                        <select
                          aria-label={t('Merge {value} into', { value: one.name })}
                          defaultValue=""
                          onChange={(event) => {
                            const into = event.target.value as ResearchCategoryId;
                            if (!into) return;
                            onUpdate((current) => removeSortCategory(current, one.id, into));
                            setAsking(null);
                          }}
                        >
                          <option value="">{t('Merge into…')}</option>
                          {categories
                            .filter((other) => (other.id as string) !== (one.id as string))
                            .map((other) => (
                              <option key={other.id as string} value={other.id as string}>
                                {other.name}
                              </option>
                            ))}
                        </select>
                      ) : null}
                      <button type="button" className="ghost" onClick={() => setAsking(null)}>
                        {t('Keep it')}
                      </button>
                    </div>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>

        {here && (here.id as string) !== (pile?.id as string) ? (
          <div className="ns-colours" role="group" aria-label={t('A colour for {name}', { name: here.name })}>
            <span className="muted small">{t('Colour')}</span>
            {COLOURS.map((colour) => (
              <button
                key={colour}
                type="button"
                className={here.color === colour ? 'ns-swatch on' : 'ns-swatch'}
                style={{ background: colour }}
                aria-label={`Colour ${here.name} ${colour}`}
                onClick={() => onUpdate((current) => updateResearchCategory(current, here.id, { color: colour }))}
              />
            ))}
            <button
              type="button"
              className="ghost small"
              onClick={() => onUpdate((current) => updateResearchCategory(current, here.id, { color: null }))}
            >
              {t('None')}
            </button>
          </div>
        ) : null}
      </section>

      <section className="ns-panel ns-sequence">
        <h3>{here ? here.name : t('Cards')}</h3>
        {cards.length === 0 ? (
          <p className="muted small">{t('Nothing filed here yet.')}</p>
        ) : (
          <>
            <p className="muted small">
              {t('The order is the order they would be written in. Drag one to move it.')}
            </p>
            <ol className="ns-cards">
              {cards.map((one, index) => {
                const chosenCard = (card?.id as string) === (one.id as string);
                const marked = picked.includes(one.id as string);
                return (
                  <li
                    key={one.id as string}
                    className={landing === index ? 'ns-landing' : undefined}
                    onDragOver={(event) => {
                      if (!event.dataTransfer.types.includes(CARD)) return;
                      event.preventDefault();
                      setLanding(index);
                    }}
                    onDragLeave={() => setLanding((was) => (was === index ? null : was))}
                    onDrop={(event) => {
                      const moved = event.dataTransfer.getData(CARD);
                      setLanding(null);
                      if (!moved || !here) return;
                      event.preventDefault();
                      // `placeCard` takes the place rather than the neighbour,
                      // so the same act serves a drop above the first card and
                      // one below the last.
                      onUpdate((current) => placeCard(current, moved as ResearchItemId, here.id, index));
                    }}
                  >
                    <button
                      type="button"
                      className={`ns-card${chosenCard ? ' on' : ''}${marked ? ' marked' : ''}`}
                      draggable
                      onDragStart={(event) => event.dataTransfer.setData(CARD, one.id as string)}
                      onClick={(event) => {
                        if (event.shiftKey) {
                          onPicked(
                            marked
                              ? picked.filter((id) => id !== (one.id as string))
                              : [...picked, one.id as string],
                          );
                          return;
                        }
                        onPicked([]);
                        onCard(one.id);
                      }}
                    >
                      <span className="ns-card-n">{index + 1}</span>
                      <span className="ns-card-title">{one.title}</span>
                      <span className="ns-card-body">{one.body}</span>
                      <span className="muted small mono">{whereFrom(file, one)}</span>
                    </button>
                  </li>
                );
              })}
            </ol>
            {/* The hint alone, as the handoff draws it: **Merge lives once**,
                on the card's own acts row, and a second button here would be a
                second answer to *how do I join two cards*. */}
            <p className="muted small">
              {picked.length > 1
                ? t('{picked} marked — press Merge on the right.', { picked: picked.length })
                : t('Shift-click two or more cards to join them.')}
            </p>
          </>
        )}
      </section>

      <section className="ns-panel ns-detail">
        {card === null ? (
          <p className="muted small">{t('Choose a card to work on it.')}</p>
        ) : (
          <>
            <h3>{t('The card')}</h3>
            {/* The handoff's four acts as one row at the top, which is where
                it draws them and where they belong: they are what you *do* to
                the card, and the fields under them are what it *is*. */}
            <div className="ns-card-acts">
              <button
                type="button"
                className={splitting ? 'act on' : 'act'}
                aria-pressed={splitting}
                onClick={() => setSplitting(!splitting)}
              >
                {t('⑂ Split')}
              </button>
              {/* Merge is the same act the sequence's shift-click performs,
                  reached from the card in hand — one act, two doors (addendum
                  20 §16d), never a second way of joining cards. It refuses in
                  a sentence rather than being greyed to silence, because
                  *why can I not merge* is the question a greyed button leaves
                  somebody holding. */}
              <button
                type="button"
                className="act"
                title={
                  picked.length > 1
                    ? t('Join the {picked} marked cards into one', { picked: picked.length })
                    : t('Shift-click a second card on the left first')
                }
                onClick={() => {
                  if (picked.length < 2) {
                    onSay(t('Shift-click two or more cards on the left, then press Merge.'));
                    return;
                  }
                  onUpdate((current) => mergeCards(current, picked as ResearchItemId[]).file);
                  onSay(t('{picked} cards are now one. The rest are in the Archive if that was wrong.', { picked: picked.length }));
                  onPicked([]);
                }}
              >
                {picked.length > 1 ? t('⋈ Merge {count}', { count: picked.length }) : t('⋈ Merge')}
              </button>
              <select
                aria-label={t('Move this card to')}
                value=""
                onChange={(event) => {
                  const into = event.target.value as ResearchCategoryId;
                  if (!into) return;
                  onUpdate((current) => moveCard(current, card.id, into));
                }}
              >
                <option value="">{t('Move to…')}</option>
                {all
                  .filter((one) => (one.id as string) !== (card.categoryId as string))
                  .map((one) => (
                    <option key={one.id as string} value={one.id as string}>
                      {one.name}
                    </option>
                  ))}
              </select>
              <select
                aria-label={t('Also show this card in')}
                value=""
                onChange={(event) => {
                  const into = event.target.value as ResearchCategoryId;
                  if (!into) return;
                  onUpdate((current) => referenceCard(current, card.id, into));
                  onSay(t('It is on both lists now, and there is still one card.'));
                }}
              >
                <option value="">{t('Also show in…')}</option>
                {categories
                  .filter(
                    (one) =>
                      (one.id as string) !== (card.categoryId as string) &&
                      !card.alsoIn.some((ref) => (ref as string) === (one.id as string)),
                  )
                  .map((one) => (
                    <option key={one.id as string} value={one.id as string}>
                      {one.name}
                    </option>
                  ))}
              </select>
              <span className="ns-made small">
                Made {new Date(card.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                {card.updatedAt !== card.createdAt
                  ? ` · edited ${new Date(card.updatedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`
                  : null}
              </span>
            </div>

            {splitting ? (
              <SplitHere
                card={card}
                onSplit={(at) => {
                  onUpdate((current) => splitCard(current, card.id, at).file);
                  setSplitting(false);
                }}
              />
            ) : null}

            {/* Title and tags read together — what it is called and how it is
                filed — so they stand side by side as the handoff draws them. */}
            <div className="ns-pair">
              <label className="ns-field">
                <span>{t('Working title')}</span>
                <input
                  type="text"
                  value={card.title}
                  onChange={(event) =>
                    onUpdate((current) => updateResearchItem(current, card.id, { title: event.target.value }))
                  }
                />
              </label>
              <div className="ns-field">
                <span>{t('Tags')}</span>
                {/* Pills rather than a comma-separated line: the handoff draws
                    them as chips because a tag is a thing you take off, and ✕
                    on the tag is the only gesture that says so. The box below
                    adds one; there is no second list to keep in step. */}
                <div className="ns-tags">
                  {card.tags.map((tag) => (
                    <span key={tag} className="ns-tag">
                      {tag}
                      <button
                        type="button"
                        className="ghost"
                        aria-label={t('Take “{tag}” off', { tag })}
                        onClick={() =>
                          onUpdate((current) =>
                            updateResearchItem(current, card.id, {
                              tags: card.tags.filter((one) => one !== tag),
                            }),
                          )
                        }
                      >
                        ✕
                      </button>
                    </span>
                  ))}
                  <input
                    type="text"
                    className="ns-tag-in"
                    placeholder={t('+ tag')}
                    aria-label={t('Add a tag')}
                    onKeyDown={(event) => {
                      if (event.key !== 'Enter') return;
                      const next = event.currentTarget.value.trim();
                      event.currentTarget.value = '';
                      if (next.length === 0 || card.tags.includes(next)) return;
                      onUpdate((current) =>
                        updateResearchItem(current, card.id, { tags: [...card.tags, next] }),
                      );
                    }}
                  />
                </div>
              </div>
            </div>

            <label className="ns-field">
              <span>{t('Working text')}</span>
              <textarea
                rows={7}
                className="ns-working"
                value={card.body}
                onChange={(event) =>
                  onUpdate((current) => updateResearchItem(current, card.id, { body: event.target.value }))
                }
              />
              <span className="muted small">{t('Editing this never changes the source.')}</span>
            </label>

            <div className="ns-pair">
              <div className="ns-field">
                <span>{t('Source')}</span>
                <div className="ns-quote">
                  <blockquote>{passageOf(file, card) || t('The source has gone.')}</blockquote>
                  <span className="muted small mono">{whereFrom(file, card)}</span>
                </div>
              </div>
              <div className="ns-appears ns-field">
              <span>{t('Appears in')}</span>
              <ul>
                <li>
                  {all.find((one) => (one.id as string) === (card.categoryId as string))?.name ?? t('Nowhere')}{' '}
                  <span className="muted small">{t('home')}</span>
                </li>
                {card.alsoIn.map((ref) => (
                  <li key={ref as string}>
                    {all.find((one) => (one.id as string) === (ref as string))?.name ?? t('A category that has gone')}
                    <button
                      type="button"
                      className="ghost item-x"
                      aria-label={t('Stop showing it there')}
                      onClick={() => onUpdate((current) => unreferenceCard(current, card.id, ref))}
                    >
                      ✕
                    </button>
                  </li>
                ))}
              </ul>
              </div>
            </div>

            {/* A note about the card, never in it (§16b). Three fields answer
                three questions: the working text is what travels, the source
                is where it came from, and this is *pair with the Hans Gruber
                example?* — which belongs in neither. */}
            <label className="ns-field">
              <span>{t('Comment')}</span>
              <input
                type="text"
                value={card.comment}
                placeholder={t('A note to yourself about this card')}
                onChange={(event) =>
                  onUpdate((current) => updateResearchItem(current, card.id, { comment: event.target.value }))
                }
              />
            </label>

            <ToTheShelf file={file} card={card} onUpdate={onUpdate} onSay={onSay} />
          </>
        )}
      </section>
    </div>
  );
}

/** Where to cut a card in two: a dashed line through the working text (§10). */
function SplitHere({ card, onSplit }: { card: ResearchItem; onSplit(at: number): void }) {
  const [at, setAt] = useState(() => Math.floor(card.body.length / 2));
  return (
    <div className="ns-split">
      <p className="muted small">{t('Put the line where the second card should begin.')}</p>
      <input
        type="range"
        min={1}
        max={Math.max(1, card.body.length - 1)}
        value={at}
        aria-label={t('Where to split the card')}
        onChange={(event) => setAt(Number(event.target.value))}
      />
      <p className="ns-split-text">
        {card.body.slice(0, at)}
        <span className="ns-split-line" aria-hidden />
        {card.body.slice(at)}
      </p>
      <button
        type="button"
        className="tool"
        disabled={card.body.slice(0, at).trim().length === 0 || card.body.slice(at).trim().length === 0}
        onClick={() => onSplit(at)}
      >
        {t('Cut it here')}
      </button>
      <p className="muted small">{t('Both halves keep the source.')}</p>
    </div>
  );
}

/** §12: put one card on the research shelf, saying what that costs first. */
function ToTheShelf({
  file,
  card,
  onUpdate,
  onSay,
}: {
  file: ProjectFile;
  card: ResearchItem;
  onUpdate(mutate: (current: ProjectFile) => ProjectFile): void;
  onSay(text: string): void;
}) {
  const folders = researchCategoriesInOrder(file);
  const [pickedId, setPickedId] = useState('');
  const folder = folders.find((one) => (one.id as string) === pickedId) ?? null;
  const offer = folder ? shelfOffer(file, card.id, folder.id) : null;

  return (
    <div className="ns-shelf">
      <span className="muted small">{t('Send it somewhere else as well')}</span>
      <select
        value={pickedId}
        aria-label={t('A research folder to file this card in')}
        onChange={(event) => setPickedId(event.target.value)}
      >
        <option value="">{t('A research folder…')}</option>
        {folders.map((one) => (
          <option key={one.id as string} value={one.id as string}>
            {one.name}
          </option>
        ))}
      </select>
      {offer ? <p className="muted small">{offer.says}</p> : null}
      {offer?.can ? (
        <button
          type="button"
          className="tool"
          onClick={() => {
            onUpdate((current) => fileOnShelf(current, card.id, folder!.id));
            onSay(t('It is in {folder} on the shelf.', { folder: folder!.name }));
            setPickedId('');
          }}
        >
          {tr('File it in {name}', { name: folder!.name })}
        </button>
      ) : null}
    </div>
  );
}

// -------------------------------------------------------------------- 4 Send

function SendTab({
  file,
  session,
  out,
  becomes,
  onOut,
  onBecomes,
  onUpdate,
  onSay,
  onRefine,
}: {
  file: ProjectFile;
  session: NoteSession | null;
  out: readonly string[];
  becomes: Record<string, string>;
  onOut(next: readonly string[]): void;
  onBecomes(next: Record<string, string>): void;
  onUpdate(mutate: (current: ProjectFile) => ProjectFile): void;
  onSay(text: string): void;
  onRefine(): void;
}) {
  const format = file.project.format;
  const nouns = nounsFor(format);
  /**
   * What each rung is called — the noun table's words, so nothing here spells
   * *Section*. A textbook sends Chapters and Sections, a novel Chapters and
   * Passages, a screenplay Scenes and Beats, and the mapping is one reading
   * (`sendLadder`) rather than a list on this screen.
   */
  const nameOf = (kind: string, many: boolean): string =>
    kind === 'chapter'
      ? many ? t('Chapters') : t('Chapter')
      : kind === 'scene'
        ? t(many ? nouns.unitPlural : nouns.unit)
        : kind === 'beat'
          ? t(many ? nouns.subPlural : nouns.sub)
          : kind === 'idea'
            ? many ? t('Ideas') : t('Idea')
            : many ? t('Notes') : t('Note');

  if (session === null) {
    return <div className="ns-empty">{t('Nothing to send yet.')}</div>;
  }

  const ladder = sendLadder(format);
  const rows = sendRows(file, session.id, format, { out, becomes });
  const count = sendCount(rows, nameOf);
  const kinds = ['chapter', 'scene', 'beat', 'note', 'idea'];
  /** A category's colour, for the dot the mockup puts beside its name. */
  const colourOf = (id: string): string | null =>
    sortCategories(file, session.id).find((one) => (one.id as string) === id)?.color ?? null;

  return (
    <div className="ns-send">
      <section className="ns-panel ns-picker">
        <h3>{t('What goes')}</h3>
        {/* The handoff's *Writing mode* block. There is **no mode to choose**:
            the project has had a format since the first migration, so a
            second claim about what is being written would be a second answer,
            and the block says what the format decided rather than asking. */}
        <dl className="ns-rules">
          <div>
            <dt>{t('This is a')}</dt>
            <dd>
              <b>{nouns.work}</b>
            </dd>
          </div>
          <div>
            <dt>{t('Top categories')}</dt>
            <dd>
              {tr('become {kinds}', { kinds: <b>{nameOf(ladder.top, true)}</b> })}
            </dd>
          </div>
          <div>
            <dt>{t('One inside it')}</dt>
            <dd>
              {tr('becomes a {kind}', { kind: <b>{nameOf(ladder.sub, false)}</b> })}
            </dd>
          </div>
          <div>
            <dt>{t('Cards')}</dt>
            <dd>
              {tr('become {kinds}', { kinds: <b>{nameOf(ladder.card, true)}</b> })}
              <span className="muted small"> {t('— change any row with its own control')}</span>
            </dd>
          </div>
        </dl>

        {rows.length === 0 ? (
          <p className="muted small">
            {t('Nothing is filed yet.')} <button type="button" className="ghost" onClick={onRefine}>{t('Go and sort some cards')}</button>
          </p>
        ) : (
          <ul className="ns-plan">
            <li className="ns-plan-head">
              <span className="lbl">{t('In this order')}</span>
              <span className="lbl">{t('Becomes')}</span>
            </li>
            {rows.map((row) => (
              <li key={row.id} style={{ paddingLeft: `${row.depth * 18}px` }}>
                <label className={row.sent ? 'ns-plan-row' : 'ns-plan-row off'}>
                  <input
                    type="checkbox"
                    checked={!out.includes(row.id)}
                    onChange={(event) =>
                      onOut(
                        event.target.checked ? out.filter((id) => id !== row.id) : [...out, row.id],
                      )
                    }
                  />
                  {row.kind === 'category' ? (
                    <span
                      className="ns-dot"
                      style={
                        colourOf(row.id)
                          ? ({ '--ns-tint': colourOf(row.id) } as React.CSSProperties)
                          : undefined
                      }
                    />
                  ) : null}
                  <span className="ns-plan-title">{row.title || 'Untitled'}</span>
                  {row.sent ? (
                    <select
                      aria-label={`What ${row.title || 'this row'} becomes`}
                      value={row.becomes}
                      onChange={(event) => onBecomes({ ...becomes, [row.id]: event.target.value })}
                    >
                      {kinds.map((kind) => (
                        <option key={kind} value={kind}>
                          {nameOf(kind, false)}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span className="muted small">{t('not sent')}</span>
                  )}
                  {row.kind === 'category' ? (
                    <span className="muted small">{row.cards === 1 ? t('1 card') : t('{count} cards', { count: row.cards })}</span>
                  ) : null}
                </label>
              </li>
            ))}
          </ul>
        )}
        <p className="muted small">
          {t('Unsorted cards are not sent — file them into a category first, and they come with it. A category with nothing in it is not listed here: it is a shelf waiting for something, and an empty chapter is a heading nobody wrote.')}
        </p>
      </section>

      <section className="ns-panel ns-preview">
        <h3>{t('In the Outliner')}</h3>
        <p className="ns-tally">{count.total === 0 ? t('Nothing is ticked, so nothing would be sent.') : count.says}</p>
        <ol className="ns-preview-rows">
          {numberRows(rows.filter((one) => one.sent)).map(({ row, number }) => (
            <li
              key={row.id}
              className={row.kind === 'card' ? 'ns-preview-note' : undefined}
              style={{ paddingLeft: `${row.depth * 22}px` }}
            >
              {/* A number where the outline will carry one, and a card glyph
                  where it will not: an attached note is not numbered, so a
                  number beside one would be a claim the Outliner then fails to
                  make. The numbers are a **reading of these rows**, so
                  unticking a category renumbers what is left with nothing
                  run — which is the whole reason they are worth drawing. */}
              {number ? (
                <span className="ns-preview-n mono">{number}</span>
              ) : (
                <span className="ns-preview-card" aria-hidden="true" />
              )}
              <span className="ns-preview-title">{row.title || 'Untitled'}</span>
              <span className="ns-preview-kind">{nameOf(row.becomes, false)}</span>
            </li>
          ))}
        </ol>
        <div className="ns-send-acts">
          <button type="button" className="ghost" onClick={onRefine}>
            {t('Back to refining')}
          </button>
          <button
            type="button"
            className="ns-go"
            disabled={count.total === 0}
            onClick={() => {
              let made = 0;
              onUpdate((current) => {
                const sent = sendToOutliner(current, session.id, format, { out, becomes });
                made = sent.made;
                return sent.file;
              });
              onSay(
                made === 1
                  ? t('1 row is in the Outliner. The cards stay here, and the rows read them.')
                  : t('{count} rows are in the Outliner. The cards stay here, and the rows read them.', { count: made }),
              );
            }}
          >
            {t('Send to Outliner')}
          </button>
        </div>
        <p className="muted small">
          {t('The cards stay in the sorter. A row reads its card, so renaming one here renames the row too.')}
        </p>
      </section>
    </div>
  );
}

/**
 * **The sources as a drop-down** (from Ken, 11 November: *for the source of
 * the notes, this needs to be a drop-down list, so you can pick which one,
 * and you can still see all the information of how much it's sorted … it
 * will expand for as many sources as there are, because there could be
 * hundreds*). Closed, it names the source being sorted and how much of it is
 * sorted; open, it lists every source with its share and a bar, scrolls when
 * there are many, and finds one by name.
 */
function SourcePicker({
  file,
  sources,
  chosen,
  onSource,
}: {
  file: ProjectFile;
  sources: readonly NoteSource[];
  chosen: NoteSource;
  onSource(id: NoteSource['id']): void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const box = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!open) return undefined;
    const away = (event: MouseEvent) => {
      if (box.current && !box.current.contains(event.target as Node)) setOpen(false);
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', away);
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('mousedown', away);
      window.removeEventListener('keydown', key);
    };
  }, [open]);
  const shares = useMemo(() => new Map(sources.map((one) => [one.id as string, progressOf(file, one).share])), [file, sources]);
  const wanted = query.trim().toLowerCase();
  const matching = wanted ? sources.filter((one) => one.name.toLowerCase().includes(wanted)) : sources;
  /**
   * **Sorted to the last word** (from Ken, 11 November): a source that is
   * 100% sorted greys out and moves to *Fully sorted* at the foot of the
   * list, and is kept whole in Research's **Sorted notes** — no longer called
   * an archive (16 November), because the Archive is where deleted things go.
   */
  const archived = (one: NoteSource) => sourceFullySorted(file, one);
  const working = matching.filter((one) => !archived(one));
  const finished = matching.filter(archived);
  const [showArchive, setShowArchive] = useState(false);
  const done = sources.filter((one) => (shares.get(one.id as string) ?? 0) >= 1).length;
  const option = (one: NoteSource, done: boolean) => {
    const share = shares.get(one.id as string) ?? 0;
    const on = (one.id as string) === (chosen.id as string);
    return (
      <li key={one.id as string}>
        <button
          type="button"
          role="option"
          aria-selected={on}
          className={['ns-src-option', on ? 'on' : '', done ? 'archived' : ''].filter(Boolean).join(' ')}
          title={done ? t('Every word sorted — kept whole in Research, in Sorted notes') : undefined}
          onClick={() => {
            onSource(one.id);
            setOpen(false);
            setQuery('');
          }}
        >
          <span className="ns-src-name">{one.name}</span>
          <span className="ns-src-share">{done ? t('Sorted') : sorted(share)}</span>
          <span className="ns-src-bar" aria-hidden="true">
            <span style={{ width: `${Math.round(share * 100)}%` }} />
          </span>
        </button>
      </li>
    );
  };
  return (
    <div className="ns-src-picker" ref={box}>
      <button
        type="button"
        className="ns-src-current"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={
          sources.length === 1
            ? t('Source: {name}, {sorted}. 1 source', { name: chosen.name, sorted: sorted(shares.get(chosen.id as string) ?? 0) })
            : t('Source: {name}, {sorted}. {count} sources', { name: chosen.name, sorted: sorted(shares.get(chosen.id as string) ?? 0), count: sources.length })
        }
        onClick={() => setOpen(!open)}
      >
        <span className="ns-src-name">{chosen.name}</span>
        <span className="ns-src-share" title={t(COVERAGE_IS)}>
          {sorted(shares.get(chosen.id as string) ?? 0)}
        </span>
        <span className="muted small">
          {sources.length === 1 ? t('1 source') : t('{count} sources', { count: sources.length })}
          {done > 0 ? t(' · {done} fully sorted', { done }) : ''}
        </span>
        <span aria-hidden="true">{open ? '▴' : '▾'}</span>
      </button>
      {open ? (
        <div className="ns-src-menu">
          {sources.length > 6 ? (
            <input
              type="search"
              className="ns-src-find"
              placeholder={t('Find a source')}
              aria-label={t('Find a source')}
              autoFocus
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          ) : null}
          <ul role="listbox" aria-label={t('Sources')}>
            {working.map((one) => option(one, false))}
            {finished.length > 0 ? (
              <li className="ns-src-archive-head">
                <button type="button" className="ns-src-archive-toggle" aria-expanded={showArchive || Boolean(wanted)} onClick={() => setShowArchive(!showArchive)}>
                  {showArchive || wanted ? '▾' : '▸'} Fully sorted <span className="muted">{finished.length}</span>
                </button>
              </li>
            ) : null}
            {showArchive || wanted ? finished.map((one) => option(one, true)) : null}
            {matching.length === 0 ? <li className="muted small ns-src-none">{t('No source by that name.')}</li> : null}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

/**
 * **Use template** (from Ken, 11 November). The categories each kind of
 * project starts with, your own saved sets, and saving this sitting's
 * categories as a new one. Your templates are kept on this computer, for every
 * project. Using one adds the categories that are missing; those already here
 * stay, with what is filed in them.
 */
function TemplatePanel({
  file,
  sessionId,
  onApply,
  onSay,
  onClose,
}: {
  file: ProjectFile;
  sessionId: NoteSource['sessionId'];
  onApply(template: CategoryTemplate): void;
  onSay(message: string): void;
  onClose(): void;
}) {
  const [mine, setMine] = usePreference<CategoryTemplate[]>('sorterTemplates', []);
  const [saving, setSaving] = useState(false);
  const built = useMemo(() => builtInTemplates(), []);
  const row = (template: CategoryTemplate, own: boolean) => (
    <li key={`${own ? 'mine' : 'built'}:${template.name}`} className="ns-template">
      <button
        type="button"
        className="ns-template-use"
        title={template.categories.map((one) => one.name).join(', ')}
        onClick={() => onApply(template)}
      >
        <strong>{template.name}</strong>
        <span className="muted small">{template.categories.map((one) => one.name).join(' · ')}</span>
      </button>
      {own ? (
        <button
          type="button"
          className="ghost small"
          aria-label={t('Delete the template {template}', { template: template.name })}
          title={t('Delete this template')}
          onClick={() => setMine(mine.filter((one) => one.name !== template.name))}
        >
          ×
        </button>
      ) : null}
    </li>
  );
  return (
    <section className="ns-templates" aria-label={t('Category templates')}>
      <header className="ns-templates-head">
        <h4>{t('Use a template')}</h4>
        <button type="button" className="ghost small" aria-label={t('Close the templates')} onClick={onClose}>
          ×
        </button>
      </header>
      <p className="muted small">{t('Adds the template’s categories that are not here yet. Those already here stay, with their notes.')}</p>
      {mine.length > 0 ? (
        <>
          <h5>{t('Your templates')}</h5>
          <ul>{mine.map((one) => row(one, true))}</ul>
        </>
      ) : null}
      <h5>{t('For each kind of project')}</h5>
      <ul>{built.map((one) => row(one, false))}</ul>
      {saving ? (
        <input
          autoFocus
          className="ns-template-name"
          placeholder={t('Name this template')}
          aria-label={t('Name this template')}
          onBlur={() => setSaving(false)}
          onKeyDown={(event) => {
            if (event.key === 'Escape') setSaving(false);
            if (event.key !== 'Enter') return;
            const name = event.currentTarget.value.trim();
            if (!name) return;
            const made = templateFromSession(file, sessionId, name);
            if (made.categories.length === 0) {
              onSay(t('There are no categories to save yet.'));
            } else {
              setMine([...mine.filter((one) => one.name !== made.name), made]);
              onSay(t('Saved {made} as a template.', { made: made.name }));
            }
            setSaving(false);
          }}
        />
      ) : (
        <button type="button" className="tool" onClick={() => setSaving(true)}>
          {t('Save these categories as a template…')}
        </button>
      )}
    </section>
  );
}
