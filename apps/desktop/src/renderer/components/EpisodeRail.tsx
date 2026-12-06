import { t } from '../i18n';
import { useState } from 'react';
import {
  castOf,
  divisionRemoval,
  episodes as episodesOf,
  type Episode,
  type ProjectFile,
} from '@vcwriter/domain';

/**
 * The episodes, down the right-hand edge (addendum 02 §17).
 *
 * A rail rather than a panel: it is a list of what the series is made of, and
 * it should be reachable from anywhere without giving up room while it is
 * closed. Shut, it is a tab. Open, it is every episode in order — its number,
 * its name, how much is written and who is in it — and the way to start the
 * next one.
 *
 * Only a series has it. In every other format the rail is not drawn at all,
 * because there is nothing for it to list.
 *
 * One click goes to an episode; two open **its own title page**, because an
 * episode is a script that goes out on its own and has its own front page.
 * A **×** on the row takes one out again — the Stories rail's, and the same
 * `divisionRemoval` sentence (addendum 22 §7a), since an episode and a story
 * are one kind of thing with two nouns.
 */

interface EpisodeRailProps {
  file: ProjectFile;
  open: boolean;
  onOpen(open: boolean): void;
  /** The episode whose scenes the workspace is showing, if any. */
  currentUnitId: string | null;
  onGo(episode: Episode): void;
  /** Two clicks open the episode's own title page (addendum 02 §17). */
  onOpenTitlePage(episode: Episode): void;
  onNew(): void;
  onRemove(episode: Episode): void;
}

export function EpisodeRail({ file, open, onOpen, currentUnitId, onGo, onOpenTitlePage, onNew, onRemove }: EpisodeRailProps) {
  if (file.project.format !== 'series') return null;
  const episodes = episodesOf(file);
  const here = currentUnitId
    ? episodes.find((episode) => episode.units.some((unit) => (unit.id as string) === currentUnitId))
    : undefined;

  return (
    <aside className={open ? 'episode-rail open' : 'episode-rail'} aria-label={t('Episodes')}>
      <button
        type="button"
        className="episode-tab"
        aria-expanded={open}
        title={open ? t('Close the episode list') : t('Every episode in the series')}
        onClick={() => onOpen(!open)}
      >
        {open ? '›' : '‹'} <span className="episode-tab-name">{t('Episodes')}</span>
        {episodes.length > 0 ? <span className="count">{episodes.length}</span> : null}
      </button>

      {open ? (
        <div className="episode-rail-body">
          {episodes.length === 0 ? (
            <p className="muted small">
              {t('No episodes yet. Starting one marks where it begins in the story and gives it a scene to write in.')}
            </p>
          ) : (
            <ul className="episode-list">
              {episodes.map((episode) => {
                const cast = castOf(file, episode);
                return (
                  <EpisodeRow
                    key={episode.marker.id}
                    episode={episode}
                    cast={cast.map((person) => person.name)}
                    current={here?.marker.id === episode.marker.id}
                    comfort={divisionRemoval(file, episode.marker.id).comfort}
                    refusal={divisionRemoval(file, episode.marker.id).refusal}
                    onGo={() => onGo(episode)}
                    onOpenTitlePage={() => onOpenTitlePage(episode)}
                    onRemove={() => onRemove(episode)}
                  />
                );
              })}
            </ul>
          )}

          <button type="button" className="primary episode-new" onClick={onNew}>
            {t('+ New episode')}
          </button>
        </div>
      ) : null}
    </aside>
  );
}

/**
 * One episode. The × is hidden until the row is hovered or holds focus, and
 * asks before anything goes — `divisionRemoval` says what that is, so this
 * rail and the Stories rail cannot promise different things.
 */
function EpisodeRow({
  episode,
  cast,
  current,
  comfort,
  refusal,
  onGo,
  onOpenTitlePage,
  onRemove,
}: {
  episode: Episode;
  cast: string[];
  current: boolean;
  comfort: string;
  /** Why there is nothing to take, where there is nothing (§9ac). */
  refusal: string | null;
  onGo(): void;
  onOpenTitlePage(): void;
  onRemove(): void;
}) {
  const [asking, setAsking] = useState(false);
  const name = episode.title || t('Untitled');
  return (
    <li className={asking ? 'episode-item asking' : 'episode-item'}>
      <button
        type="button"
        className={current ? 'episode-row current' : 'episode-row'}
        aria-current={current ? 'true' : undefined}
        title={t('Go to {label} · double-click for its title page', { label: episode.label })}
        onClick={onGo}
        onDoubleClick={onOpenTitlePage}
      >
        <span className="episode-label">{episode.label}</span>
        <span className="episode-title">{name}</span>
        <span className="episode-figures muted">
          {episode.units.length === 1 ? t('1 scene') : t('{count} scenes', { count: episode.units.length })} ·{' '}
          {episode.words === 1 ? t('1 word') : t('{count} words', { count: episode.words.toLocaleString() })}
        </span>
        {cast.length > 0 ? (
          <span className="episode-cast muted">
            {cast.slice(0, 4).join(' · ')}
            {cast.length > 4 ? ` +${cast.length - 4}` : ''}
          </span>
        ) : null}
      </button>
      {asking && !refusal ? (
        <div className="episode-ask">
          <p className="muted small">{comfort}</p>
          <div className="episode-ask-buttons">
            <button type="button" className="ghost small danger" onClick={onRemove}>
              {t('Remove')}
            </button>
            <button type="button" className="ghost small" onClick={() => setAsking(false)}>
              {t('Keep')}
            </button>
          </div>
        </div>
      ) : (
        /* **Disabled with the reason in its title, never absent** (addendum
           20 §9ac): a episode with writing in it is never run together with
           the one before it, and §9x's own finding is that absence reads as
           the act not being there at all. */
        <button
          type="button"
          className="ghost small episode-remove"
          aria-label={t('Remove {label}', { label: episode.label })}
          disabled={refusal !== null}
          title={refusal ?? t('Take this episode out of the series')}
          onClick={() => setAsking(true)}
        >
          ×
        </button>
      )}
    </li>
  );
}
