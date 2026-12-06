import { N_, t, useLanguage } from '../i18n';
import { useState } from 'react';
import {
  linkEntities,
  relatedEntities,
  storyLinkTypeSchema,
  onlyLiving,
  unlink,
  workingCast,
  type ProjectFile,
  type StoryEntityRef,
  type StoryLinkType,
} from '@vcwriter/domain';

interface RelatedPanelProps {
  file: ProjectFile;
  target: StoryEntityRef;
  onUpdate(mutate: (current: ProjectFile) => ProjectFile): void;
}

const LINK_TYPES = storyLinkTypeSchema.options;
/** The link types, as the drop-down says them (addendum 49). */
export const LINK_TYPE_NAMES = [
  N_('appears in'), N_('mentions'), N_('establishes'), N_('pays off'), N_('located at'), N_('owns'), N_('depends on'),
  N_('relates to'), N_('causes'), N_('influences'), N_('challenges'), N_('enables'), N_('prevents'), N_('reveals'),
  N_('betrays'), N_('inspires'),
];

/**
 * The related-elements panel (spec §7.4).
 *
 * It is collapsible because §7.4 asks for that explicitly — relationships are
 * useful when you are planning and a distraction when you are writing. Rows
 * resolve their labels from the linked entity at render time, so a rename
 * anywhere shows up here without the link being touched.
 */
export function RelatedPanel({ file, target, onUpdate }: RelatedPanelProps) {
  useLanguage();
  const [open, setOpen] = useState(true);
  const [linkType, setLinkType] = useState<StoryLinkType>('relates_to');
  const [choice, setChoice] = useState('');

  const related = relatedEntities(file, target);

  const options = [
    // Nothing buried is offered to link to: linking to a deleted record would
    // make a link the graveyard then has to carry, and the reason it is not
    // offered has nothing to do with which module it came from — hence
    // `onlyLiving` and `workingCast` rather than three private filters, none
    // of which mentioned the graveyard at all (addendum 24 §5i).
    {
      label: t('Research'),
      entries: onlyLiving(file.researchItems)
        .filter((item) => !item.archived)
        .map((item) => ({ value: `research_item:${item.id}`, label: item.title })),
    },
    {
      label: t('Characters'),
      entries: workingCast(file).map((character) => ({
        value: `character:${character.id}`,
        label: character.name,
      })),
    },
    {
      label: t('Setups & payoffs'),
      entries: onlyLiving(file.setupsPayoffs)
        .filter((record) => !record.archived)
        .map((record) => ({ value: `setup_payoff:${record.id}`, label: record.title })),
    },
    {
      label: t('Scenes & chapters'),
      entries: file.units.map((unit) => ({
        value: `unit:${unit.id}`,
        label: `${unit.sequenceLabel || unit.kind} ${unit.title || t('Untitled')}`.trim(),
      })),
    },
  ].filter((group) => group.entries.length > 0);

  const addLink = () => {
    if (choice.length === 0) return;
    const [type, id] = choice.split(':');
    if (!type || !id) return;
    onUpdate((current) =>
      linkEntities(current, {
        from: target,
        to: { type: type as StoryEntityRef['type'], id },
        type: linkType,
      }),
    );
    setChoice('');
  };

  return (
    <section className={open ? 'related open' : 'related'}>
      <header>
        <button
          type="button"
          className="ghost twisty"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {open ? '▾' : '▸'}
        </button>
        <h3>{t('Related elements')}</h3>
        <span className="count muted">{related.length}</span>
      </header>

      {open ? (
        <>
          {related.length > 0 ? (
            <ul>
              {related.map(({ link, other, outgoing }) => (
                <li key={link.id} className={other.exists ? '' : 'missing'}>
                  <span className="link-verb muted">
                    {outgoing ? '' : '← '}
                    {link.type.replace(/_/g, ' ')}
                  </span>
                  <span className="link-label">{other.label}</span>
                  <span className="link-detail muted">{other.detail}</span>
                  <button
                    type="button"
                    className="ghost danger"
                    title={t('Remove link')}
                    onClick={() => onUpdate((current) => unlink(current, link.id))}
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted empty">{t('Nothing linked yet.')}</p>
          )}

          {options.length > 0 ? (
            <div className="link-form">
              <select
                aria-label={t('Relationship')}
                value={linkType}
                onChange={(event) => setLinkType(event.target.value as StoryLinkType)}
              >
                {LINK_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {t(type.replace(/_/g, ' '))}
                  </option>
                ))}
              </select>
              <select aria-label={t('Element')} value={choice} onChange={(event) => setChoice(event.target.value)}>
                <option value="">{t('Choose an element…')}</option>
                {options.map((group) => (
                  <optgroup key={group.label} label={group.label}>
                    {group.entries.map((entry) => (
                      <option key={entry.value} value={entry.value}>
                        {entry.label}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
              <button type="button" disabled={choice.length === 0} onClick={addLink}>
                {t('Link')}
              </button>
            </div>
          ) : (
            <p className="muted empty">{t('Add research, characters or payoffs to link them here.')}</p>
          )}
        </>
      ) : null}
    </section>
  );
}
