import { useEffect, useRef } from 'react';
import { beatsForUnit, relatedEntities, unlink, type BeatId, type ProjectFile, type StoryEntityRef, type StoryLinkId, type StructuralUnitId } from '@vcwriter/domain';
import { t, useLanguage } from '../i18n';
import { ask } from '../ask';

/**
 * **The links between scenes** (from Ken, January 2027: *on the links,
 * instead of removing it when you click it, it needs to take you to the
 * research page and the links, that brings you to that exact link*). Every
 * story link, both its ends named, each end a way back to its place in the
 * writing. The one clicked on a timeline is scrolled to and lit. Removing is
 * here, on purpose and asked first, never a click on an arc.
 */
export function StoryLinksList({
  file,
  onUpdate,
  onGoToBeat,
  focus,
}: {
  file: ProjectFile;
  onUpdate(mutate: (current: ProjectFile) => ProjectFile): void;
  onGoToBeat?(beatId: BeatId): void;
  /** The link to show, with a count that changes each time it is asked for. */
  focus?: { id: string; nonce: number } | null;
}) {
  useLanguage();
  const list = useRef<HTMLUListElement>(null);

  useEffect(() => {
    if (!focus) return;
    const row = list.current?.querySelector<HTMLElement>(`[data-link-id="${focus.id}"]`);
    if (!row) return;
    row.scrollIntoView({ block: 'center' });
    row.classList.add('story-link-lit');
    const timer = window.setTimeout(() => row.classList.remove('story-link-lit'), 2400);
    return () => window.clearTimeout(timer);
  }, [focus?.nonce, focus?.id]);

  const nameOf = (linkId: string, from: StoryEntityRef) =>
    relatedEntities(file, from).find((one) => one.link.id === linkId)?.other ?? null;
  const beatOf = (ref: StoryEntityRef): BeatId | null => {
    if (ref.type === 'beat') return file.beats.some((beat) => beat.id === ref.id) ? (ref.id as BeatId) : null;
    if (ref.type === 'unit') return beatsForUnit(file, ref.id as StructuralUnitId)[0]?.id ?? null;
    return null;
  };

  const links = file.links ?? [];
  return (
    <section className="story-links" aria-label={t('Links between scenes')}>
      <h4>{t('Links between scenes')}</h4>
      {links.length === 0 ? <p className="muted small">{t('No links between scenes yet. Link one scene to another from the Inspector’s Related elements.')}</p> : null}
      <ul ref={list} className="story-links-list">
        {links.map((link) => {
          const to = nameOf(link.id as string, link.from);
          const from = nameOf(link.id as string, link.to);
          const goFrom = beatOf(link.from);
          const goTo = beatOf(link.to);
          return (
            <li key={link.id} data-link-id={link.id} className="story-link-row">
              <strong className="story-link-label">{link.label || link.type.replace(/_/g, ' ')}</strong>
              <span className="story-link-ends">
                <button type="button" className="link" disabled={!goFrom || !onGoToBeat} onClick={() => goFrom && onGoToBeat?.(goFrom)} title={t('Go to it in the writing')}>
                  {from?.label ?? t('(gone)')}
                </button>
                <span className="muted small"> {link.type.replace(/_/g, ' ')} → </span>
                <button type="button" className="link" disabled={!goTo || !onGoToBeat} onClick={() => goTo && onGoToBeat?.(goTo)} title={t('Go to it in the writing')}>
                  {to?.label ?? t('(gone)')}
                </button>
              </span>
              <button
                type="button"
                className="ghost small danger"
                onClick={() =>
                  void ask(t('Remove the link “{name}”?', { name: link.label || link.type.replace(/_/g, ' ') }), { yes: t('Remove'), no: t('Cancel') }).then((sure) => {
                    if (sure) onUpdate((current) => unlink(current, link.id as StoryLinkId));
                  })
                }
              >
                {t('Remove')}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
