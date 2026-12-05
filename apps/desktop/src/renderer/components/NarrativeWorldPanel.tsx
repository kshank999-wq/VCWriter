import { tr } from '../i18n/rich';
import { N_, t } from '../i18n';
import {
  addResource,
  addState,
  describeEconomy,
  describeProgression,
  progressionTiers,
  resourceEconomy,
  removeResource,
  removeState,
  resourcesOf,
  statesOf,
  updateResource,
  updateState,
  type ProjectFile,
  type ResourceDefinitionId,
  type ResourceKind,
  type StateKind,
} from '@vcwriter/domain';

/**
 * What the player carries (addendum 18 stage 5 — §6, §7).
 *
 * The rule builder was useless without it: every condition asks about a state
 * or a resource, and until this screen there was no way to define one. It is
 * inside the narrative map rather than in a dialog of its own because naming a
 * state is something a designer does *while* writing the rule that needs it.
 *
 * **A rename here reaches every rule**, and that is the module's §6 rather than
 * anything this screen does: a condition holds the id, so the key is only ever
 * the designer's handle. **Deleting takes the rules that mention it**, which the
 * button says out loud, because a condition about nothing cannot be evaluated
 * and cannot be repaired by guessing.
 */

const STATE_KINDS: StateKind[] = ['flag', 'number', 'enum', 'text'];

const STATE_WORDS: Record<StateKind, string> = {
  flag: N_('Flag — true or false'),
  number: N_('Number — a score or a count'),
  enum: N_('One of a list'),
  text: N_('Text'),
};

const RESOURCE_KINDS: ResourceKind[] = [
  'weapon',
  'ammunition',
  'consumable',
  'currency',
  'key_item',
  'ability',
  'upgrade',
  'collectible',
];

const RESOURCE_WORDS: Record<ResourceKind, string> = {
  weapon: N_('Weapon'),
  ammunition: N_('Ammunition'),
  consumable: N_('Consumable'),
  currency: N_('Currency'),
  key_item: N_('Key item'),
  ability: N_('Ability'),
  upgrade: N_('Upgrade'),
  collectible: N_('Collectible'),
};

export function NarrativeWorldPanel({
  file,
  onUpdate,
  onClose,
  overlayOn,
  onOverlay,
}: {
  file: ProjectFile;
  onUpdate(mutate: (current: ProjectFile) => ProjectFile): void;
  onClose(): void;
  /** Which subject the map is lighting, if any (§9). */
  overlayOn?: string | null;
  onOverlay?(subjectId: string | null): void;
}) {
  const states = statesOf(file);
  const resources = resourcesOf(file);
  const tiers = progressionTiers(file);

  return (
    <aside className="narrmap-world" aria-label={t('States and resources')}>
      <header>
        <h3>{t('What the player carries')}</h3>
        <button type="button" className="ghost small" aria-label={t('Close states and resources')} onClick={onClose}>
          ✕
        </button>
      </header>

      <h4>{t('States')}</h4>
      <p className="muted small">
        {t('Renaming one reaches every rule that reads it — a rule holds the state, not its name.')}
      </p>
      <ul className="world-list">
        {states.map((state) => (
          <li key={state.id as string}>
            <div className="rule-row">
              <input
                value={state.key}
                placeholder={t('trust_mara')}
                aria-label={t('The state\'s name')}
                onChange={(event) => onUpdate((current) => updateState(current, state.id, { key: event.target.value }))}
              />
              <select
                value={state.kind}
                aria-label={t('What kind of state')}
                onChange={(event) =>
                  onUpdate((current) => updateState(current, state.id, { kind: event.target.value as StateKind }))
                }
              >
                {STATE_KINDS.map((one) => (
                  <option key={one} value={one}>
                    {t(STATE_WORDS[one])}
                  </option>
                ))}
              </select>
              <input
                value={state.initial}
                placeholder={t('starts as')}
                aria-label={t('What it starts as')}
                onChange={(event) =>
                  onUpdate((current) => updateState(current, state.id, { initial: event.target.value }))
                }
              />
              <button
                type="button"
                className="ghost small"
                title={t('Remove it, and every rule that mentions it')}
                aria-label={state.key ? t('Remove {name}', { name: state.key }) : t('Remove this state')}
                onClick={() => onUpdate((current) => removeState(current, state.id))}
              >
                ✕
              </button>
            </div>
            {state.kind === 'enum' ? (
              <input
                className="world-choices"
                value={state.choices.join(', ')}
                placeholder={t('miners, company, nobody')}
                aria-label={t('The values it may hold')}
                onChange={(event) =>
                  onUpdate((current) =>
                    updateState(current, state.id, {
                      choices: event.target.value
                        .split(',')
                        .map((one) => one.trim())
                        .filter((one) => one.length > 0),
                    }),
                  )
                }
              />
            ) : null}
          </li>
        ))}
      </ul>
      <button type="button" className="tool" onClick={() => onUpdate((current) => addState(current).file)}>
        {t('+ State')}
      </button>

      <h4>{t('Resources')}</h4>
      <p className="muted small">{describeProgression(file)}</p>
      {/* Grouped by §7's tier, which is the one ordering the graph cannot
          give — and the heading is absent where nothing is ranked, because a
          single *Unranked* over the whole list says nothing. */}
      {progressionTiers(file).map((row) => (
      <div key={row.tier}>
      {tiers.length > 1 ? (
        <p className="world-tier-head muted small">{row.tier === 0 ? t('Unranked') : `Tier ${row.tier}`}</p>
      ) : null}
      <ul className="world-list">
        {row.resources.map((resource) => (
          <li key={resource.id as string}>
            <div className="rule-row">
              <input
                value={resource.name}
                placeholder={t('Keycard')}
                aria-label={t('The resource\'s name')}
                onChange={(event) =>
                  onUpdate((current) => updateResource(current, resource.id, { name: event.target.value }))
                }
              />
              <select
                value={resource.kind}
                aria-label={t('What kind of resource')}
                onChange={(event) =>
                  onUpdate((current) =>
                    updateResource(current, resource.id, { kind: event.target.value as ResourceKind }),
                  )
                }
              >
                {RESOURCE_KINDS.map((one) => (
                  <option key={one} value={one}>
                    {t(RESOURCE_WORDS[one])}
                  </option>
                ))}
              </select>
              <input
                type="number"
                value={resource.initial}
                aria-label={t('How many the player starts with')}
                onChange={(event) =>
                  onUpdate((current) =>
                    updateResource(current, resource.id, { initial: Number(event.target.value) || 0 }),
                  )
                }
              />
              <button
                type="button"
                className="ghost small"
                title={t('Remove it, and every rule that mentions it')}
                aria-label={resource.name ? t('Remove {name}', { name: resource.name }) : t('Remove this resource')}
                onClick={() => onUpdate((current) => removeResource(current, resource.id))}
              >
                ✕
              </button>
            </div>
            {resource.kind === 'ammunition' ? (
              <select
                className="world-choices"
                value={resource.feeds[0] ?? ''}
                aria-label={t('Which weapon it feeds')}
                onChange={(event) =>
                  onUpdate((current) =>
                    updateResource(current, resource.id, {
                      feeds: event.target.value ? [event.target.value as never] : [],
                    }),
                  )
                }
              >
                <option value="">{t('feeds nothing yet')}</option>
                {resources
                  .filter((one) => one.kind === 'weapon')
                  .map((one) => (
                    <option key={one.id as string} value={one.id as string}>
                      {one.name ? t('feeds {name}', { name: one.name }) : t('feeds an unnamed weapon')}
                    </option>
                  ))}
              </select>
            ) : null}

            {/* §7's three fields that no reading can work out, and nothing
                else: everything the spec asks for about where a resource is
                acquired, spent or needed is read from the graph below. */}
            <div className="rule-row">
              <label className="world-tier">
                <span className="muted small">{t('Tier')}</span>
                <input
                  type="number"
                  min={0}
                  value={resource.tier}
                  aria-label={resource.name ? t('Progression tier for {name}', { name: resource.name }) : t('Progression tier for this resource')}
                  onChange={(event) =>
                    onUpdate((current) =>
                      updateResource(current, resource.id, { tier: Math.max(0, Number(event.target.value) || 0) }),
                    )
                  }
                />
              </label>
              <input
                value={resource.scarcityTarget}
                placeholder={t('about 30 by the reactor')}
                aria-label={resource.name ? t('Scarcity target for {name}', { name: resource.name }) : t('Scarcity target for this resource')}
                onChange={(event) =>
                  onUpdate((current) => updateResource(current, resource.id, { scarcityTarget: event.target.value }))
                }
              />
              <select
                value={(resource.upgradeOf as string) ?? ''}
                aria-label={resource.name ? t('What {name} replaces', { name: resource.name }) : t('What this resource replaces')}
                onChange={(event) =>
                  onUpdate((current) =>
                    updateResource(current, resource.id, {
                      upgradeOf: (event.target.value || null) as ResourceDefinitionId | null,
                    }),
                  )
                }
              >
                <option value="">{t('replaces nothing')}</option>
                {resources
                  .filter((one) => one.id !== resource.id)
                  .map((one) => (
                    <option key={one.id as string} value={one.id as string}>
                      {one.name ? t('replaces {name}', { name: one.name }) : t('replaces an unnamed resource')}
                    </option>
                  ))}
              </select>
            </div>

            <Economy file={file} resourceId={resource.id} overlayOn={overlayOn} onOverlay={onOverlay} />
          </li>
        ))}
      </ul>
      </div>
      ))}
      <button type="button" className="tool" onClick={() => onUpdate((current) => addResource(current).file)}>
        {t('+ Resource')}
      </button>
    </aside>
  );
}

/**
 * Where a resource comes from, where it goes, and what needs it (§7, §8).
 *
 * **Read every time and stored nowhere**: move the choice that grants the
 * keycard and its acquisition point moves with it. It is the answer to the
 * question a designer could not ask before — *I have written "needs a keycard"
 * in four places; is there anywhere that gives one?*
 */
function Economy({
  file,
  resourceId,
  overlayOn,
  onOverlay,
}: {
  file: ProjectFile;
  resourceId: ResourceDefinitionId;
  overlayOn?: string | null;
  onOverlay?(subjectId: string | null): void;
}) {
  const economy = resourceEconomy(file, resourceId);
  if (!economy) return null;
  const lit = overlayOn === (resourceId as string);

  const where = (rows: { element: { name: string }; choice: { name: string } | null; amount?: string }[]) =>
    rows
      .map((one) => `${one.choice?.name || one.element.name || t('an unnamed node')}${one.amount ? ` (${one.amount})` : ''}`)
      .join(', ');

  return (
    <div className="world-economy">
      <p className="muted small">{describeEconomy(economy)}</p>
      {economy.sources.length > 0 ? <p className="small">{tr('From: {where}', { where: where(economy.sources) })}</p> : null}
      {economy.sinks.length > 0 ? <p className="small">{tr('Spent at: {where}', { where: where(economy.sinks) })}</p> : null}
      {economy.gates.length > 0 ? (
        <p className="small">Needed by: {economy.gates.map((one) => one.element.name || 'an unnamed node').join(', ')}</p>
      ) : null}
      {onOverlay ? (
        <button
          type="button"
          className={lit ? 'ghost small on' : 'ghost small'}
          aria-pressed={lit}
          onClick={() => onOverlay(lit ? null : (resourceId as string))}
        >
          {lit ? t('Stop lighting it on the map') : t('Light it on the map')}
        </button>
      ) : null}
    </div>
  );
}
