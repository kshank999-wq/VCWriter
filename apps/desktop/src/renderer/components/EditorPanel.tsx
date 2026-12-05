import { useEffect, useMemo, useState } from 'react';
import {
  hasBookIndex,
  polarityGraph,
  isProseFormat,
  writingLanguageOf,
  gridFromRead,
  setSceneGrid,
  setSceneRead,
  runFinalEditor,
  sceneTextForReview,
  storyGridStatus,
  type BeatId,
  type ProjectFile,
  type SceneGrid,
  type SceneVerdict,
  type StructuralUnitId,
  nounsFor,
  editReviewOf,
  tallyReview,
} from '@vcwriter/domain';
import { t, useLanguage } from '../i18n';
import { EditCheckPanel } from './EditCheckPanel';
import { IndexPanel } from './IndexPanel';
import { PopOutButton } from './PopOutButton';
import { PolarityGraph } from './PolarityGraph';
import { StoryGridPanel } from './StoryGridPanel';

interface EditorPanelProps {
  file: ProjectFile;
  currentUnitId: StructuralUnitId | null;
  onUpdate(mutate: (current: ProjectFile) => ProjectFile): void;
  /** Going to a finding selects its beat, so the writer can see it in place. */
  onGoTo?(beatId: BeatId): void;
  /** Naming a scene in the Story Grid should be able to go and look at it. */
  onGoToUnit?(unitId: StructuralUnitId): void;
  /** Which editor to open on: the Editor menu names one, and means it. */
  openOn?: Tab;
  /** The Story Grid, printed and exported (addendum 04 §8 stage 6). */
  onPrintGrid?(): void;
  onExportGrid?(): void;
  busy?: boolean;
  exportMessage?: string | null;
  /**
   * Take the editors to a window of its own (addendum 02 §8). Absent in the
   * window that already is one.
   *
   * This is the page a writer works *from* — findings on one screen and the
   * manuscript on the other is the whole shape of a revision pass.
   */
  onPopOut?(): void;
  /** The beat the writer is in, for checking only it. */
  currentBeatId?: BeatId | null;
  /** The Edit Check's *Return to writing*. */
  onReturnToWriting?(): void;
  /** Bumped by Editor → AI check…, to open the Edit Check's AI check. */
  aiCheckAsked?: number;
}

/**
 * Addendum 04 §1: the Story Grid is a third tab here rather than a screen of
 * its own. It reads the manuscript and asks whether it delivers — which is
 * what the other two tabs do, so this is where a writer already comes to be
 * told what is missing.
 *
 * Addendum 10 §7 adds a fourth for a book's index, on the same reasoning and
 * with the same gate the module has everywhere: a screenplay has no index, so
 * the tab is absent rather than empty.
 */
type Tab = 'daily' | 'final' | 'grid' | 'index' | 'polarity';

/**
 * When a read was made, and by what.
 *
 * Worth saying because a read goes stale: the scene it describes may have
 * been rewritten since, and the panel has no way to know that. The date is
 * how the writer knows.
 */
const readWhen = (read: { readAt: string; model: string }): string => {
  const when = read.readAt
    ? new Date(read.readAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
    : t('just now');
  return read.model ? `${when} · ${read.model}` : when;
};

/**
 * The two editors (spec §8).
 *
 * Both present findings for the writer to work through. Neither changes
 * anything on its own: the Daily Editor's fixes are individual buttons, and
 * the Final Editor has no button that could rewrite a scene at all.
 *
 * Dismissals live in this component rather than in the project. A finding the
 * writer has considered and rejected is a fact about this sitting, not a
 * property of the manuscript, and it should not travel to another machine.
 */
export function EditorPanel({
  file,
  currentUnitId,
  onUpdate,
  onGoTo,
  onGoToUnit,
  openOn,
  onPrintGrid,
  onExportGrid,
  busy = false,
  exportMessage = null,
  onPopOut,
  currentBeatId = null,
  onReturnToWriting,
  aiCheckAsked = 0,
}: EditorPanelProps) {
  const indexed = hasBookIndex(file.project.format);
  // A tab that is not there cannot be the one that is open: closing a project
  // and opening a screenplay would otherwise leave the Index showing.
  useLanguage();
  const [tab, setTab] = useState<Tab>(openOn ?? 'daily');
  const openTab: Tab = tab === 'index' && !indexed ? 'daily' : tab;
  // Every scene's turn, for the count on the tab (addendum 13 §3).
  const polarity = useMemo(() => polarityGraph(file), [file]);

  // The Editor menu names an editor; choosing it opens that one.
  useEffect(() => {
    if (openOn) setTab(openOn);
  }, [openOn]);
  // What the Edit Check has left to review, for the tab.
  const reviewLeft = useMemo(() => tallyReview(editReviewOf(file)).open, [file]);
  const [reading, setReading] = useState<string | null>(null);
  /** Whether a read can be asked for at all, and what to say when it cannot. */
  const [readable, setReadable] = useState<{ available: boolean; reason: string | null }>({
    available: false,
    reason: null,
  });
  const [error, setError] = useState<string | null>(null);

  // Reads the document keeps. Nothing is held in this component: a read cost
  // money, so it belongs in the manuscript, not in a panel that closes.
  const report = useMemo(() => runFinalEditor(file), [file]);

  // The global layer, read here only for the count on the tab.
  const grid = useMemo(() => storyGridStatus(file), [file]);
  const nouns = nounsFor(file.project.format);

  // Asked once when the Final Editor is opened, so the button can say why it
  // is greyed out instead of failing after the click.
  useEffect(() => {
    if (openTab !== 'final') return;
    let current = true;
    void window.vcwriter.sceneReviewStatus().then((result) => {
      if (!current) return;
      setReadable(
        result.ok && result.data
          ? result.data
          : { available: false, reason: result.error ?? t('AI review is unavailable.') },
      );
    });
    return () => {
      current = false;
    };
  }, [tab]);

  const readScene = async (unitId: StructuralUnitId, label: string, position: number) => {
    setReading(unitId);
    setError(null);
    const result = await window.vcwriter.reviewScene({
      sceneText: sceneTextForReview(file, unitId),
      position: t('{label} — scene {position} of {scenes}', { label, position, scenes: report.scenes.length }),
      format: isProseFormat(file.project.format) ? 'prose' : 'screenplay',
      language: writingLanguageOf(file),
    });
    setReading(null);
    if (!result.ok || !result.data) {
      setError(result.error ?? t('The structural read failed'));
      return;
    }
    const verdict = result.data as SceneVerdict;
    onUpdate((current) => setSceneRead(current, unitId, verdict));
  };

  return (
    <div className="editor-panel">
      <div className="panel-header">
        <div className="tabs" role="tablist" aria-label={t('Editor')}>
          <button
            type="button"
            role="tab"
            aria-selected={openTab === 'daily'}
            className={openTab === 'daily' ? 'tab selected' : 'tab'}
            onClick={() => setTab('daily')}
          >
            {t('Edit Check')}{reviewLeft > 0 ? ` (${reviewLeft})` : ''}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={openTab === 'final'}
            className={openTab === 'final' ? 'tab selected' : 'tab'}
            onClick={() => setTab('final')}
          >
            {t('Final')} ({report.findings.length})
          </button>
          {/* What the story owes, and how much of it is answered. The count is
              the one number the tab exists to show (addendum 04 §3). */}
          <button
            type="button"
            role="tab"
            aria-selected={openTab === 'grid'}
            className={openTab === 'grid' ? 'tab selected' : 'tab'}
            onClick={() => setTab('grid')}
          >
            {t('Story Grid')} ({grid.keptObligatory + grid.keptConventions}/{grid.promises.length})
          </button>
          {/* Where each scene begins and ends (addendum 13). The count is the
              one number worth showing: how many are flat. */}
          <button
            type="button"
            role="tab"
            aria-selected={openTab === 'polarity'}
            className={openTab === 'polarity' ? 'tab selected' : 'tab'}
            onClick={() => setTab('polarity')}
          >
            {t('Polarity ({count} flat)', { count: polarity.flat })}
          </button>
          {/* A book's index, and only a book's (addendum 10 §2). */}
          {indexed ? (
            <button
              type="button"
              role="tab"
              aria-selected={openTab === 'index'}
              className={openTab === 'index' ? 'tab selected' : 'tab'}
              onClick={() => setTab('index')}
            >
              {t('Index')} ({(file.indexMarks ?? []).length})
            </button>
          ) : null}
        </div>

        {/* Everything on the right of the tabs, in one place: the header is
            laid out as two sides, so a third child would push the controls
            into the middle of it. */}
        <div className="editor-controls">
        {/* The grid is a document as well as a tab (§8 stage 6): what the
            story is, the five at every scale, the graph, and the rows. */}
        {openTab === 'grid' && (onPrintGrid || onExportGrid) ? (
          <>
            {onPrintGrid ? (
              <button type="button" className="ghost" disabled={busy} onClick={onPrintGrid}>
                {t('Print…')}
              </button>
            ) : null}
            {onExportGrid ? (
              <button type="button" className="ghost" disabled={busy} onClick={onExportGrid}>
                {busy ? t('Working…') : t('Export PDF…')}
              </button>
            ) : null}
          </>
        ) : null}

        {onPopOut ? <PopOutButton what="the editors" onPopOut={onPopOut} /> : null}
        </div>
      </div>

      {error ? (
        <p className="error banner" role="alert">
          {error}
        </p>
      ) : null}

      {openTab === 'daily' ? (
        <EditCheckPanel
          file={file}
          onUpdate={onUpdate}
          currentUnitId={currentUnitId}
          currentBeatId={currentBeatId ?? null}
          onGoTo={(beatId) => onGoTo?.(beatId as BeatId)}
          {...(onReturnToWriting ? { onReturnToWriting } : {})}
          aiCheckAsked={aiCheckAsked}
        />
      ) : openTab === 'grid' ? (
        <>
          {exportMessage ? (
            <p className="notice" role="status">
              {exportMessage}
            </p>
          ) : null}
          <StoryGridPanel file={file} onUpdate={onUpdate} {...(onGoToUnit ? { onGoToUnit } : {})} />
        </>
      ) : openTab === 'polarity' ? (
        <PolarityGraph file={file} onUpdate={onUpdate} {...(onGoToUnit ? { onGoToUnit } : {})} />
      ) : openTab === 'index' ? (
        <IndexPanel file={file} onUpdate={onUpdate} {...(onGoTo ? { onGoTo } : {})} />
      ) : (
        <div className="final-review">
          <p className="muted">
            {t('{scenes} scenes · {pages} pages · {words} words · {gridded} of {scenes} read', { scenes: report.totals.scenes, pages: report.totals.pages, words: report.totals.words, gridded: report.totals.gridded })}
            {report.totals.reviewed > 0 ? ` · ${t('{count} read structurally', { count: report.totals.reviewed })}` : ''}
          </p>

          {report.findings.length > 0 ? (
            <ul className="findings-list">
              {report.findings.map((finding) => (
                <li key={finding.id} className={`finding ${finding.severity}`}>
                  <span className={finding.severity === 'blocking' ? 'chip used' : 'chip suggested'}>
                    {finding.severity === 'blocking' ? t('blocking') : t('question')}
                  </span>
                  <div className="finding-body">
                    <p className="finding-message">{finding.message}</p>
                    <p className="muted small">{finding.detail}</p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted empty">{t('Nothing structural to raise.')}</p>
          )}

          {/* The shape of the whole, where the acts have been marked. */}
          {report.acts.length > 0 ? (
            <section className="act-shape" aria-label={t('The shape of the acts')}>
              <h3>{t('The shape')}</h3>
              <div className="act-bar">
                {report.acts.map((act) => (
                  <div
                    key={act.label}
                    className="act-slice"
                    style={{ flexGrow: Math.max(act.share, 0.02) }}
                    title={t('{act}: scenes {from}–{to}, {pages} pages', { act: act.label, from: act.from, to: act.to, pages: act.pages })}
                  >
                    <span className="act-slice-name">{act.label}</span>
                    <span className="act-slice-share muted">{Math.round(act.share * 100)}%</span>
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          {/* Who is in the story, and where. Not a judgement — a map. */}
          {report.arcs.length > 0 ? (
            <section className="arc-map" aria-label={t('Where each character is')}>
              <h3>{t('Who is where')}</h3>
              <ul>
                {report.arcs.slice(0, 10).map((arc) => (
                  <li key={arc.name}>
                    <span className="arc-name">{arc.name}</span>
                    <span className="arc-track" aria-hidden="true">
                      {report.scenes.map((scene) => (
                        <i
                          key={scene.unitId}
                          className={
                            arc.appearances.some((appearance) => appearance.unitId === scene.unitId)
                              ? 'arc-tick on'
                              : 'arc-tick'
                          }
                        />
                      ))}
                    </span>
                    <span className="muted small">
                      {t('{count} of {total}', { count: arc.appearances.length, total: report.scenes.length })}
                      {arc.longestGap > 0 ? ` · ${t('away {gap}', { gap: arc.longestGap })}` : ''}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {/* The grid itself: the Story Grid's question asked of every scene,
              and answered by the writer. It works with no key and no
              connection, which is the point of it being here (§8.2). */}
          <h3>{t('The grid')}</h3>
          <p className="muted small">
            {t('What is at stake in each scene, and which way it moves. The structural read proposes an answer; this is yours, and it is the one the checks above are reading.')}
          </p>
          <table className="story-grid">
            <thead>
              <tr>
                <th scope="col">{nouns.unit}</th>
                <th scope="col">{t('At stake')}</th>
                <th scope="col">{t('Moves')}</th>
                <th scope="col">{t('Turns on')}</th>
                <th scope="col">{t('Why it is here')}</th>
              </tr>
            </thead>
            <tbody>
              {report.scenes.map((scene) => {
                const set = (patch: Partial<SceneGrid>) =>
                  onUpdate((current) => setSceneGrid(current, scene.unitId, patch));
                return (
                  <tr key={scene.unitId} className={scene.grid.polarity === 'flat' ? 'grid-flat' : undefined}>
                    <th scope="row">
                      <span className="muted small">{scene.position}</span> {scene.label}
                      <span className="muted small under">
                        {scene.pages === 1 ? t('1 page') : t('{count} pages', { count: scene.pages })} · {t('{count} words', { count: scene.words })}
                      </span>
                    </th>
                    <td>
                      <input
                        aria-label={t('What is at stake in {scene}', { scene: scene.label })}
                        placeholder={t('trust / betrayal')}
                        value={scene.grid.value}
                        onChange={(event) => set({ value: event.target.value })}
                      />
                    </td>
                    <td>
                      <select
                        aria-label={t('Which way {scene} moves', { scene: scene.label })}
                        value={scene.grid.polarity}
                        onChange={(event) => set({ polarity: event.target.value as SceneGrid['polarity'] })}
                      >
                        <option value="">—</option>
                        <option value="up">{t('Up|polarity')}</option>
                        <option value="down">{t('Down|polarity')}</option>
                        <option value="mixed">{t('Both')}</option>
                        <option value="flat">{t('Not at all')}</option>
                      </select>
                    </td>
                    <td>
                      <input
                        aria-label={t('Where {scene} turns', { scene: scene.label })}
                        placeholder={t('the line that changes it')}
                        value={scene.grid.turn}
                        onChange={(event) => set({ turn: event.target.value })}
                      />
                    </td>
                    <td>
                      <input
                        aria-label={t('Why {scene} is here', { scene: scene.label })}
                        placeholder={t('what the script would lose without it')}
                        value={scene.grid.purpose}
                        onChange={(event) => set({ purpose: event.target.value })}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          <h3>{t('{unit} by {unit_lower}', { unit: t(nouns.unit), unit_lower: t(nouns.unit).toLowerCase() })}</h3>
          <ul className="scene-list">
            {report.scenes.map((scene) => {
              const read = scene.aiVerdict;
              return (
              <li key={scene.unitId} className="scene-row">
                <header>
                  <strong>
                    {scene.position}. {scene.label}
                  </strong>
                  <span className="muted small">
                    {scene.pages === 1 ? t('1 page') : t('{count} pages', { count: scene.pages })} · {t('{count} words', { count: scene.words })}
                    {scene.speakers.length > 0 ? ` · ${scene.speakers.join(', ')}` : ''}
                  </span>
                  <button
                    type="button"
                    className="ghost"
                    disabled={!readable.available || reading !== null || scene.words === 0}
                    title={
                      scene.words === 0
                        ? t('There is nothing written in this scene yet')
                        : (readable.reason ?? t('Ask for a structural read of this scene'))
                    }
                    onClick={() => void readScene(scene.unitId, scene.label, scene.position)}
                  >
                    {reading === scene.unitId ? t('Reading…') : read ? t('Read again') : t('Read scene')}
                  </button>
                </header>

                {read ? (
                  <dl className="verdict">
                    <dt>{t('Opens')}</dt>
                    <dd>{read.opening}</dd>
                    <dt>{t('Changes')}</dt>
                    <dd>{read.change}</dd>
                    <dt>{t('Value')}</dt>
                    <dd>{read.valueShift}</dd>
                    <dt>{t('Purpose')}</dt>
                    <dd>{read.purpose}</dd>
                    {/*
                      The five commandments at scene scale (addendum 04 §4).
                      Most scenes do not have all five, and the empty ones are
                      the useful part — a scene that raises a dilemma and ends
                      before anyone chooses says so here.
                    */}
                    <dt>{t('Inciting incident')}</dt>
                    <dd>{read.inciting ?? <span className="muted">{t('Nothing upsets the balance here.')}</span>}</dd>
                    <dt>{t('Progressive complication')}</dt>
                    <dd>{read.turn ?? <span className="muted">{t('No turn found.')}</span>}</dd>
                    <dt>{t('Crisis')}</dt>
                    <dd>{read.crisis ?? <span className="muted">{t('No dilemma is reached.')}</span>}</dd>
                    <dt>{t('Climax')}</dt>
                    <dd>{read.climax ?? <span className="muted">{t('Nobody chooses.')}</span>}</dd>
                    <dt>{t('Resolution')}</dt>
                    <dd>{read.resolution ?? <span className="muted">{t('It does not settle.')}</span>}</dd>
                    {read.concerns.length > 0 ? (
                      <>
                        <dt>{t('Concerns')}</dt>
                        <dd>
                          <ul>
                            {read.concerns.map((concern) => (
                              <li key={concern}>{concern}</li>
                            ))}
                          </ul>
                        </dd>
                      </>
                    ) : null}
                    <dt>{t('Read')}</dt>
                    <dd className="muted small verdict-foot">
                      <span>{readWhen(read)}</span>
                      {/*
                        The read is a proposal until the writer says otherwise.
                        This is the one button that makes it theirs, and it
                        writes only the questions the read was asked — and, of
                        the five, only the ones it actually found (§4).
                      */}
                      <button
                        type="button"
                        className="ghost"
                        title={t('Copy this reading into the story grid as your own')}
                        onClick={() =>
                          onUpdate((current) =>
                            setSceneGrid(current, scene.unitId, gridFromRead(read)),
                          )
                        }
                      >
                        {t('Take this as mine')}
                      </button>
                      <button
                        type="button"
                        className="ghost"
                        title={t('Forget this reading')}
                        onClick={() => onUpdate((current) => setSceneRead(current, scene.unitId, null))}
                      >
                        {t('Discard')}
                      </button>
                    </dd>
                  </dl>
                ) : (
                  <p className="muted small">
                    {/* The deterministic pass deliberately does not guess at this. */}
                    {t('Whether this scene turns has not been read yet.')}
                  </p>
                )}
              </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
