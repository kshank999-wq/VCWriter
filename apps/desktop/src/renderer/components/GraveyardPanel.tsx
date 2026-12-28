import { tr } from '../i18n/rich';
import { t } from '../i18n';
import { useState } from 'react';
import {
  describeEmptying,
  emptyGraveyard,
  forgetOne,
  graveyard,
  restoreFromGraveyard,
  restoreRemoved,
  removedWords,
  type BuriedRow,
  type ProjectFile,
} from '@vcwriter/domain';

/**
 * The graveyard (addendum 24, from Ken: *anything that gets removed or
 * deleted, instead of deleting it permanently, it goes to the graveyard, just
 * in case you accidentally delete something, you can restore it*).
 *
 * Deliberately the plainest screen in the room: a list, newest first, and one
 * button per row. There is nothing to arrange here and nothing to read — a
 * writer arrives having just made a mistake, and what they want is the thing
 * they deleted a moment ago, at the top, with **Restore** beside it.
 *
 * The two destructive acts are the ones that ask. Everything else here is
 * reversible, which is the whole point of the screen.
 */

const when = (at: string): string => {
  const then = new Date(at).getTime();
  if (Number.isNaN(then)) return '';
  const seconds = Math.max(0, Math.round((Date.now() - then) / 1000));
  if (seconds < 60) return t('just now');
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return minutes === 1 ? t('a minute ago') : t('{minutes} minutes ago', { minutes });
  const hours = Math.round(minutes / 60);
  if (hours < 24) return hours === 1 ? t('an hour ago') : t('{hours} hours ago', { hours });
  const days = Math.round(hours / 24);
  return days === 1 ? t('yesterday') : t('{days} days ago', { days });
};

export function GraveyardPanel({
  file,
  onUpdate,
}: {
  file: ProjectFile;
  onUpdate(mutate: (current: ProjectFile) => ProjectFile): void;
}) {
  const rows = graveyard(file);
  const [emptying, setEmptying] = useState(false);

  return (
    <div className="research-panel graveyard">
      {/* No heading of its own: the room's own bar already says Graveyard,
          and a second copy was two of them on the screen. */}
      <header className="graveyard-head">
        <p className="muted small">
          {tr('Everything deleted from Research, newest first. Nothing here is gone: <0>Restore</0> puts it back exactly where it was, with what it was linked to.', { 0: (s) => <em>{s}</em> })}
        </p>
      </header>

      {/* **Removed writing** (from Ken): scenes, chapters and passages taken off
          the track, kept whole, each with Put it back. */}
      {(file.removedWriting ?? []).length > 0 ? (
        <section className="graveyard-writing">
          <h4>{t('Removed writing')}</h4>
          <ul className="graveyard-list">
            {(file.removedWriting ?? []).map((entry) => (
              <li key={entry.id} className="graveyard-row">
                <span className="graveyard-what">
                  <span className="graveyard-kind muted">{entry.kind === 'unit' ? t('Scene or chapter') : t('Passage or beat')}</span>
                  <span className="graveyard-name">{entry.title || t('Untitled')}</span>
                  <span className="muted small">
                    {t('{count} words', { count: removedWords(entry) })} · {when(entry.removedAt)}
                  </span>
                </span>
                <span className="graveyard-acts">
                  <button type="button" className="small" onClick={() => onUpdate((current) => restoreRemoved(current, entry.id))}>
                    {t('Put it back')}
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {rows.length === 0 && (file.removedWriting ?? []).length > 0 ? null : rows.length === 0 ? (
        <p className="muted">
          {t('Nothing has been deleted. When something is, it waits here instead of going — so a delete by accident costs a click rather than the work.')}
        </p>
      ) : (
        <>
          <ul className="graveyard-list">
            {rows.map((row) => (
              <GraveRow
                key={`${row.kind}:${row.id}`}
                row={row}
                onRestore={() => onUpdate((current) => restoreFromGraveyard(current, { kind: row.kind, id: row.id }))}
                onForget={() => onUpdate((current) => forgetOne(current, { kind: row.kind, id: row.id }))}
              />
            ))}
          </ul>

          {/* The one act here that destroys, so it is the one that asks. */}
          <div className="graveyard-foot">
            {emptying ? (
              <span className="graveyard-ask">
                <span className="muted small">{describeEmptying(file)}</span>
                <button
                  type="button"
                  className="ghost small danger"
                  onClick={() => {
                    onUpdate((current) => emptyGraveyard(current));
                    setEmptying(false);
                  }}
                >
                  {t('Empty it')}
                </button>
                <button type="button" className="ghost small" onClick={() => setEmptying(false)}>
                  {t('Keep them')}
                </button>
              </span>
            ) : (
              <button type="button" className="ghost small" onClick={() => setEmptying(true)}>
                {t('Empty the archive…')}
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}

/**
 * One thing that was deleted. **Restore** is the plain button because it is
 * what the screen is for; forgetting one asks, for the same reason emptying
 * does — it is the only thing on the row that cannot be undone.
 */
function GraveRow({ row, onRestore, onForget }: { row: BuriedRow; onRestore(): void; onForget(): void }) {
  const [asking, setAsking] = useState(false);
  return (
    <li className="graveyard-row">
      <span className="graveyard-what">
        <span className="graveyard-kind muted">{row.word}</span>
        <span className="graveyard-name">{row.name}</span>
        <span className="graveyard-when muted small">{when(row.at)}</span>
      </span>
      {asking ? (
        <span className="graveyard-ask">
          <span className="muted small">{t('This one goes for good.')}</span>
          <button
            type="button"
            className="ghost small danger"
            onClick={() => {
              onForget();
              setAsking(false);
            }}
          >
            {t('Forget it')}
          </button>
          <button type="button" className="ghost small" onClick={() => setAsking(false)}>
            {t('Keep it')}
          </button>
        </span>
      ) : (
        <span className="graveyard-acts">
          <button type="button" className="small" onClick={onRestore}>
            {t('Restore')}
          </button>
          <button type="button" className="ghost small" aria-label={`Forget ${row.name}`} onClick={() => setAsking(true)}>
            ×
          </button>
        </span>
      )}
    </li>
  );
}
