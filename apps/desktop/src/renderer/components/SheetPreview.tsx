import { tr } from '../i18n/rich';
import { t } from '../i18n';
import { useState } from 'react';
import { avSheet, formatRt, SHOTS_PER_STRIP, type AvRow, type ProjectFile } from '@vcwriter/domain';

/**
 * What a board looks like on paper (addendum 05 §8).
 *
 * Two documents come out of a short-form project and this shows either: **the
 * sheet**, which is what is on screen — audio, visual, frame and duration, in
 * rows, with each segment closing on its own figures — and **the board**, the
 * frames on their own with their lines under them, for a wall.
 *
 * It draws the same structure the printed document does, off the same
 * `avSheet`, under the same class names. That is the pattern the Script's
 * preview already follows: one source of arithmetic, two renderings of it. A
 * preview that disagreed with the print would be worse than none, and the way
 * to stop it disagreeing is to give it nothing of its own to decide.
 */

interface SheetPreviewProps {
  file: ProjectFile;
  onPageSetup?(): void;
  onExportPdf(kind: 'script' | 'board'): void;
  onPrint(kind: 'script' | 'board'): void;
  busy: boolean;
  message: string | null;
}

type Which = 'sheet' | 'board';

export function SheetPreview({ file, onPageSetup, onExportPdf, onPrint, busy, message }: SheetPreviewProps) {
  const [which, setWhich] = useState<Which>('sheet');
  const sheet = avSheet(file);
  const shots = sheet.segments.reduce((total, segment) => total + segment.rows.length, 0);

  /**
   * The board's own clock: where each shot starts, so the time above a frame
   * is the second it begins at rather than how long it runs (§4c, §5).
   */
  const starts = new Map<string, number>();
  let at = 0;
  for (const segment of sheet.segments) {
    for (const row of segment.rows) {
      starts.set(row.beatId as string, at);
      at += row.seconds;
    }
  }
  const startOf = (row: AvRow): number => starts.get(row.beatId as string) ?? 0;

  return (
    <div className="preview sheet-preview-screen">
      <div className="panel-header">
        <h2>{which === 'sheet' ? t('The sheet') : t('The board')}</h2>
        <div className="editor-controls">
          <div className="tab-switch" role="tablist" aria-label={t('Which document')}>
            <button
              type="button"
              role="tab"
              aria-selected={which === 'sheet'}
              className={which === 'sheet' ? 'tool active' : 'tool'}
              onClick={() => setWhich('sheet')}
            >
              {t('Sheet')}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={which === 'board'}
              className={which === 'board' ? 'tool active' : 'tool'}
              onClick={() => setWhich('board')}
            >
              {t('Board')}
            </button>
          </div>
          {onPageSetup ? (
            <button type="button" className="ghost" onClick={onPageSetup}>
              {t('Page setup…')}
            </button>
          ) : null}
          <button type="button" disabled={busy} onClick={() => onPrint(which === 'board' ? 'board' : 'script')}>
            {t('Print…')}
          </button>
          <button
            type="button"
            className="primary"
            disabled={busy}
            onClick={() => onExportPdf(which === 'board' ? 'board' : 'script')}
          >
            {busy ? t('Working…') : t('Export PDF…')}
          </button>
        </div>
      </div>

      {message ? (
        <p className="notice" role="status">
          {message}
        </p>
      ) : null}

      <div className="preview-scroll">
        <article className={which === 'board' ? 'sheet-doc board-doc' : 'sheet-doc'}>
          <header className="sheet-masthead">
            <h1>
              <span className="sheet-version">{sheet.version}</span>
              {sheet.title}
            </h1>
            <p className="sheet-totals">
              {tr('Total RT {rt} · Total Words: {words}', {
                rt: <strong className={sheet.over ? 'sheet-over' : undefined}>{formatRt(sheet.seconds)}</strong>,
                words: sheet.words,
              })}
              {sheet.limit > 0 ? t(' · Time constraint: {limit}', { limit: formatRt(sheet.limit) }) : ''}
              {sheet.over ? t(' · over by {limit}', { limit: formatRt(sheet.seconds - sheet.limit) }) : ''}
            </p>
          </header>

          {shots === 0 ? <p className="sheet-none">{t('Nothing on the board yet.')}</p> : null}

          {which === 'sheet'
            ? sheet.segments.map((segment) => (
                <section key={segment.unitId as string} className="sheet-segment">
                  <header className="sheet-segment-head">
                    <h2>
                      Segment {segment.position}
                      {segment.name ? ` — ${segment.name}` : ''}
                    </h2>
                    {segment.line ? <p className="sheet-segment-line">{segment.line}</p> : null}
                  </header>

                  <table className="sheet-table">
                    <thead>
                      <tr>
                        <th className="sheet-no">{t('Shot')}</th>
                        <th>{t('Audio')}</th>
                        <th>{t('Visual')}</th>
                        <th className="sheet-image">{t('Image')}</th>
                        <th className="sheet-duration">{t('Duration')}</th>
                        <th className="sheet-words">{t('Words +/−')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {segment.rows.map((row) => (
                        <tr key={row.beatId as string} className="sheet-row">
                          <td className="sheet-no">{row.number}</td>
                          <td className="sheet-audio">
                            <Lines text={row.audio} />
                          </td>
                          <td className="sheet-visual">
                            {row.shot ? <p className="sheet-shot">{row.shot.toUpperCase()}</p> : null}
                            <Lines text={row.visual} />
                          </td>
                          <td className="sheet-image">
                            <Plate row={row} />
                          </td>
                          <td className="sheet-duration">
                            <Time name={t('Header')} value={formatRt(row.head)} />
                            <Time name={t('Dialogue')} value={formatRt(row.dialogue)} estimated={row.estimated} />
                            <Time name={t('Tail')} value={formatRt(row.tail)} />
                            <Time name={t('Video')} value={row.video > 0 ? formatRt(row.video) : '—'} />
                          </td>
                          <td className="sheet-words">
                            <div className="sheet-time" />
                            <div className="sheet-time">
                              {row.words === 1 ? t('1 word') : t('{count} words', { count: row.words })}
                            </div>
                            <div className="sheet-time" />
                            <div className="sheet-time">
                              {row.video > row.head + row.dialogue + row.tail ? t('holds') : ''}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>

                  <footer className="sheet-segment-foot">
                    <div className="sheet-foot-name">
                      <span>{tr('End of segment {position}', { position: segment.position })}</span>
                      <strong>{segment.name || t('Segment {position}', { position: segment.position })}</strong>
                    </div>
                    <dl className="sheet-figures">
                      <Figure label={t('Segment RT')} value={formatRt(segment.seconds)} />
                      <Figure label={t('Segment words')} value={String(segment.words)} />
                      <Figure label={t('Total RT')} value={formatRt(segment.totalSeconds)} />
                      <Figure label={t('Total words')} value={String(segment.totalWords)} />
                    </dl>
                  </footer>
                </section>
              ))
            : sheet.segments.map((segment) => (
                <div key={segment.unitId as string}>
                  <h2 className="board-segment">
                    Segment {segment.position}
                    {segment.name ? ` — ${segment.name}` : ''} · {formatRt(segment.seconds)}
                  </h2>
                  {inStrips(segment.rows, SHOTS_PER_STRIP).map((rows, index) => (
                    <Strip key={index} rows={rows} startOf={startOf} />
                  ))}
                </div>
              ))}
        </article>
      </div>
    </div>
  );
}

/** The list cut into strips of at most `size`, keeping the story order. */
const inStrips = <T,>(items: readonly T[], size: number): T[][] => {
  const strips: T[][] = [];
  for (let at = 0; at < items.length; at += size) strips.push(items.slice(at, at + size));
  return strips;
};

/**
 * A strip of shots, and the timeline under it (§4c).
 *
 * **Every frame the same size, every frame on one line.** The boxes below are
 * only as tall as what is in them, so the distance from the frames down to
 * the timeline is whatever the fullest panel in the strip needs — and the
 * shots with less under them carry space instead.
 */
function Strip({ rows, startOf }: { rows: AvRow[]; startOf(row: AvRow): number }) {
  const last = rows[rows.length - 1];
  const end = last ? startOf(last) + last.seconds : 0;
  return (
    <section className="board-strip-set" style={{ '--shots': SHOTS_PER_STRIP } as React.CSSProperties}>
      <div className="board-strip">
        {rows.map((row) => (
          <div key={row.beatId as string} className="board-panel">
            <div className="board-caption">
              <span className="board-shot">{row.number}</span>
              <span className="board-rt">{formatRt(startOf(row))}</span>
            </div>
            <Plate row={row} />
            <Box label={t('Dialogue')} className="board-dialogue" text={row.audio} />
            <Box label={t('Action')} className="board-action" text={[row.shot.toUpperCase(), row.visual].filter(Boolean).join('\n')} />
          </div>
        ))}
      </div>
      <div className="board-timeline">
        {rows.map((row, index) => (
          <div
            key={row.beatId as string}
            className={index === rows.length - 1 ? 'board-tick last' : 'board-tick'}
          >
            <span>{formatRt(startOf(row))}</span>
            {index === rows.length - 1 ? <span className="board-end">{formatRt(end)}</span> : null}
          </div>
        ))}
      </div>
    </section>
  );
}

/**
 * One of a panel's two boxes. Only as tall as what is in it, and not drawn at
 * all when it is empty — a rule headed DIALOGUE with nothing under it is a
 * thing to be read and then discarded, which is worse than a gap.
 */
function Box({ label, className, text }: { label: string; className: string; text: string }) {
  const rows = text.split('\n').filter((line) => line.trim().length > 0);
  if (rows.length === 0) return null;
  return (
    <div className={`board-box ${className}`}>
      <h3>{label}</h3>
      {rows.map((line, index) => (
        <p key={index}>{line}</p>
      ))}
    </div>
  );
}

/**
 * What goes in the Image column.
 *
 * A picture is the picture. A **clip** cannot be: there is no frame to pull
 * out of it without decoding video, and a board that printed a black
 * rectangle where the footage goes would be lying about what is there. So it
 * says what it is, and how long it runs.
 */
function Plate({ row }: { row: AvRow }) {
  if (!row.frame) return <div className="sheet-plate empty" />;
  if (row.moving) {
    return (
      <div className="sheet-plate clip">
        <span className="sheet-clip-name">{row.frame.name || 'Clip'}</span>
        <span className="sheet-clip-rt">{formatRt(row.video)}</span>
      </div>
    );
  }
  return <img className="sheet-frame" src={row.frame.data} alt="" />;
}

function Time({ name, value, estimated = false }: { name: string; value: string; estimated?: boolean }) {
  return (
    <div className={`sheet-time${estimated ? ' estimated' : ''}`}>
      <span className="sheet-time-name">{name}</span>
      <span>{value}</span>
    </div>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="sheet-figure">
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function Lines({ text, blank = '—' }: { text: string; blank?: string }) {
  const rows = text.split('\n').filter((line) => line.trim().length > 0);
  if (rows.length === 0) return blank ? <p className="sheet-none">{blank}</p> : null;
  return (
    <>
      {rows.map((line, index) => (
        <p key={index}>{line}</p>
      ))}
    </>
  );
}
