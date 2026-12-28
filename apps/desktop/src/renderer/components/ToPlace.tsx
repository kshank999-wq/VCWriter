import { useState } from 'react';
import {
  ARC_POINT_NAMES,
  isUsed,
  motifsInOrder,
  themesInOrder,
  type ProjectFile,
  type PlaceableKind,
} from '@vcwriter/domain';
import { t, useLanguage } from '../i18n';

/**
 * **To place in scenes** (from Ken, December 2026: *as you create
 * characterization traits, you can sort those into the scene. And so you can
 * tell whether the scene they were used or not … you create plots or arcs or
 * characterizations, and then you need to see if those are used in the
 * script. That's the purpose of the research section*).
 *
 * Every character's traits and their moments, their arc points, and the
 * themes and motifs, each marked Used (green), Not used (red) or Set aside
 * (grey). Drag one onto a scene in the outline beside to place it there.
 */

export type Placing = { kind: PlaceableKind; id: string } | { kind: 'trait'; id: string };

const STATUS = (used: boolean, retired: boolean) => (retired ? 'grey' : used ? 'green' : 'red');
const STATUS_WORD = { green: 'Used', red: 'Not used', grey: 'Set aside' } as const;

export function ToPlace({
  file,
  show,
  outlineShown,
  onPlacing,
  onShowOutline,
}: {
  file: ProjectFile;
  /** Which records: the cast's character work, or the themes and motifs. */
  show: 'characters' | 'themes';
  outlineShown: boolean;
  onPlacing(what: Placing | null): void;
  onShowOutline(): void;
}) {
  useLanguage();
  const [onlyUnused, setOnlyUnused] = useState(false);
  const used = (kind: PlaceableKind, id: string) => isUsed({ kind, id }, file.usageLinks, file);

  const drag = (what: Placing) => ({
    draggable: true,
    onDragStart: (event: React.DragEvent) => {
      event.dataTransfer.effectAllowed = 'link';
      event.dataTransfer.setData('text/plain', what.id);
      onPlacing(what);
    },
    onDragEnd: () => onPlacing(null),
  });

  const row = (key: string, what: Placing, text: string, status: 'green' | 'red' | 'grey', extra?: string) =>
    onlyUnused && status !== 'red' ? null : (
      <li key={key} className={`tp-row tp-${status}`} {...drag(what)} title={t('Drag onto a scene in the outline to place it there')}>
        <span className={`tp-dot tp-${status}`} aria-hidden="true" />
        <span className="tp-text">{text}</span>
        {extra ? <span className="muted small">{extra}</span> : null}
        <span className={`tp-word tp-${status}`}>{t(STATUS_WORD[status])}</span>
      </li>
    );

  const people = file.characters.filter((one) => !one.deletedAt);
  return (
    <section className="tp" aria-label={t('To place in scenes')}>
      <header className="tp-head">
        <strong>{t('To place in scenes')}</strong>
        <span className="muted small">{t('Drag onto a scene in the outline beside: green is used in the script, red is not yet.')}</span>
        <label className="adapt-toggle">
          <input type="checkbox" checked={onlyUnused} onChange={(event) => setOnlyUnused(event.target.checked)} /> {t('Only what is not used')}
        </label>
        {!outlineShown ? (
          <button type="button" className="ghost small" onClick={onShowOutline}>
            {t('Show the outline')}
          </button>
        ) : null}
      </header>
      {show === 'characters' ? (
        people.length === 0 ? (
          <p className="muted small">{t('No characters yet.')}</p>
        ) : (
          people.map((person) => {
            const traits = file.characterTraits.filter((one) => one.characterId === person.id);
            const loose = file.characterizationItems.filter((item) => item.characterId === person.id && !item.traitId);
            const points = file.arcPoints.filter((one) => one.characterId === person.id);
            if (traits.length === 0 && loose.length === 0 && points.length === 0) return null;
            return (
              <div key={person.id} className="tp-person">
                <h4>{person.name}</h4>
                {traits.length > 0 ? (
                  <ul className="tp-list">
                    {traits.map((trait) => {
                      const moments = file.characterizationItems.filter((item) => item.traitId === trait.id);
                      const placed = moments.filter((item) => used('characterization', item.id as string)).length;
                      // A trait is used once any of its moments is in a scene.
                      const status = placed > 0 ? 'green' : 'red';
                      return (
                        <li key={trait.id} className="tp-trait">
                          <ul className="tp-list">
                            {row(`t-${trait.id}`, { kind: 'trait', id: trait.id as string }, trait.name, status, moments.length > 0 ? t('{placed} of {count} moments placed', { placed, count: moments.length }) : t('Trait'))}
                          </ul>
                          {moments.length > 0 ? (
                            <ul className="tp-list tp-moments">
                              {moments.map((item) =>
                                row(`m-${item.id}`, { kind: 'characterization', id: item.id as string }, item.text, STATUS(used('characterization', item.id as string), item.retired)),
                              )}
                            </ul>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                ) : null}
                {loose.length > 0 ? (
                  <ul className="tp-list tp-moments">
                    {loose.map((item) => row(`m-${item.id}`, { kind: 'characterization', id: item.id as string }, item.text, STATUS(used('characterization', item.id as string), item.retired), t('Not under a trait')))}
                  </ul>
                ) : null}
                {points.length > 0 ? (
                  <ul className="tp-list">
                    {points.map((point) =>
                      row(`a-${point.id}`, { kind: 'arc_point', id: point.id as string }, point.text, STATUS(used('arc_point', point.id as string), point.retired), t(ARC_POINT_NAMES[point.kind])),
                    )}
                  </ul>
                ) : null}
              </div>
            );
          })
        )
      ) : (
        <ul className="tp-list">
          {themesInOrder(file).map((theme) => row(`th-${theme.id}`, { kind: 'theme', id: theme.id as string }, theme.name, STATUS(used('theme', theme.id as string), false), t('Theme')))}
          {motifsInOrder(file).map((motif) => row(`mo-${motif.id}`, { kind: 'motif', id: motif.id as string }, motif.name, STATUS(used('motif', motif.id as string), false), t('Motif')))}
        </ul>
      )}
    </section>
  );
}
