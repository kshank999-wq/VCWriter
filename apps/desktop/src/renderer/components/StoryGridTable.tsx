import { t, td, N_ } from '../i18n';
import { useState } from 'react';
import {
  COMMANDMENTS,
  COMMANDMENT_ASKS,
  COMMANDMENT_NAMES,
  GRID_SHOW_NAMES,
  actCommandments,
  setSceneCommandment,
  setSceneGrid,
  storyGridRows,
  viewGridRows,
  type GridRow,
  type GridView,
  type ProjectFile,
  type SceneGrid,
  type StructuralUnitId,
  nounsFor,
} from '@vcwriter/domain';
import { ValueGraph } from './ValueGraph';

/**
 * The grid itself (addendum 04 §5).
 *
 * One row per scene, in reading order, read **down** the columns rather than
 * across a card. That is the whole difference from the Final Editor: a card
 * tells you about a scene, a grid tells you about the story.
 *
 * **Empty cells are the finding.** A run of scenes with no value shift, a
 * scene with no crisis, three in a row turning the same way — these are
 * visible because the shape is dense and regular, not because a rule fired.
 * Nothing here grades anything, and nothing fills itself in.
 *
 * Filtering and sorting are the analysis: show me the scenes that do not
 * turn, show me everything in this act, show me the negative ones.
 */

/** The polarity, drawn so a column of it can be read at a glance (§5). */
const SHIFTS: { value: SceneGrid['polarity']; mark: string; name: string }[] = [
  { value: '', mark: '·', name: N_('Not said') },
  { value: 'up', mark: '+', name: N_('Up') },
  { value: 'down', mark: '−', name: N_('Down') },
  { value: 'mixed', mark: '±', name: N_('Both ways') },
  { value: 'flat', mark: '=', name: N_('Does not move') },
];

interface StoryGridTableProps {
  file: ProjectFile;
  onUpdate(mutate: (current: ProjectFile) => ProjectFile): void;
  onGoToUnit?(unitId: StructuralUnitId): void;
}

export function StoryGridTable({ file, onUpdate, onGoToUnit }: StoryGridTableProps) {
  const [view, setView] = useState<GridView>({ show: '', act: '', sort: 'order' });

  const all = storyGridRows(file);
  const acts = actCommandments(file);
  const rows = viewGridRows(all, view);
  const nouns = nounsFor(file.project.format);

  const set = (unitId: StructuralUnitId, patch: Partial<SceneGrid>) =>
    onUpdate((current) => setSceneGrid(current, unitId, patch));

  return (
    <section className="grid-table-section">
      {/* The polarity column, plotted, before the column itself (§6): the
          shape of the story first, then the fifty rows it is made of. */}
      <ValueGraph rows={all} {...(onGoToUnit ? { onGoToUnit } : {})} />

      <h3>
        {t('The grid')}
        <span className="muted small grid-count">
          {rows.length === all.length
            ? all.length === 1
              ? t('1 scene')
              : t('{count} scenes', { count: all.length })
            : t('{shown} of {count}', { shown: rows.length, count: all.length })}
        </span>
      </h3>
      <p className="muted small commandments-note">
        {t('Every scene, down the page. What is at stake, which way it moves, and the five questions again — read down a column rather than across a row, and the gaps are what you came to see.')}
      </p>

      <div className="grid-controls">
        <label className="toggle">
          {t('Show')}
          <select
            aria-label={t('Which {unitPlural} to show', { unitPlural: nouns.unitPlural.toLowerCase() })}
            value={view.show}
            onChange={(event) => setView({ ...view, show: event.target.value as GridView['show'] })}
          >
            {(Object.keys(GRID_SHOW_NAMES) as GridView['show'][]).map((show) => (
              <option key={show} value={show}>
                {t(GRID_SHOW_NAMES[show])}
              </option>
            ))}
          </select>
        </label>

        {acts.length > 0 ? (
          <label className="toggle">
            {t('In')}
            <select
              aria-label={t('Which act')}
              value={view.act}
              onChange={(event) => setView({ ...view, act: event.target.value })}
            >
              <option value="">{t('The whole story')}</option>
              {acts.map((act) => (
                <option key={act.markerId as string} value={act.label}>
                  {td(act.label)}
                </option>
              ))}
            </select>
          </label>
        ) : null}

        <label className="toggle">
          {t('Order')}
          <select
            aria-label={t('What order')}
            value={view.sort}
            onChange={(event) => setView({ ...view, sort: event.target.value as GridView['sort'] })}
          >
            <option value="order">{t('Reading order')}</option>
            <option value="longest">{t('Longest first')}</option>
            <option value="shortest">{t('Shortest first')}</option>
          </select>
        </label>
      </div>

      {rows.length === 0 ? (
        <p className="muted small">
          {all.length === 0 ? t('No scenes yet.') : t('Nothing matches that — which is an answer of its own.')}
        </p>
      ) : (
        <div className="grid-table-scroll">
          <table className="grid-table">
            <thead>
              <tr>
                <th scope="col" className="grid-num">
                  #
                </th>
                <th scope="col">{nouns.unit}</th>
                <th scope="col" className="grid-num">
                  {t('Length')}
                </th>
                <th scope="col">{t('Story event')}</th>
                <th scope="col">{t('At stake')}</th>
                <th scope="col" className="grid-num" title={t('Which way the value moves')}>
                  {t('Shift')}
                </th>
                {COMMANDMENTS.map((which) => (
                  <th key={which} scope="col" title={t(COMMANDMENT_ASKS[which])}>
                    {t(COMMANDMENT_NAMES[which])}
                  </th>
                ))}
                <th scope="col">{t('POV')}</th>
                <th scope="col">{t('Who, where, when')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <Row
                  key={row.unitId as string}
                  row={row}
                  onSet={(patch) => set(row.unitId, patch)}
                  onSetCommandment={(which, text) =>
                    onUpdate((current) => setSceneCommandment(current, row.unitId, which, text))
                  }
                  {...(onGoToUnit ? { onGo: () => onGoToUnit(row.unitId) } : {})}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function Row({
  row,
  onSet,
  onSetCommandment,
  onGo,
}: {
  row: GridRow;
  onSet(patch: Partial<SceneGrid>): void;
  onSetCommandment(which: (typeof COMMANDMENTS)[number], text: string): void;
  onGo?(): void;
}) {
  const where = [row.characters.join(', '), row.setting, row.time].filter((part) => part.length > 0).join(' · ');
  return (
    <tr className={row.polarity === 'flat' ? 'grid-row flat' : 'grid-row'}>
      <td className="grid-num muted">{row.position}</td>
      <th scope="row">
        {onGo ? (
          <button type="button" className="link" onClick={onGo} title={t('Go to it')}>
            {td(row.label)}
          </button>
        ) : (
          row.label
        )}
        {row.act ? <span className="muted small under">{row.act}</span> : null}
      </th>
      <td className="grid-num muted small">
        {row.pages === 1 ? t('1 p') : t('{count} pp', { count: row.pages })}
        <span className="under">{t('{count} w', { count: row.words })}</span>
      </td>
      <td>
        <input
          aria-label={t('What happens in {label}', { label: td(row.label) })}
          // The read's own words, offered rather than written: a suggestion
          // the writer can ignore, and never mistaken for their answer.
          placeholder={row.suggestedEvent || 'what happens'}
          value={row.event}
          onChange={(event) => onSet({ event: event.target.value })}
        />
      </td>
      <td>
        <input
          aria-label={t('What is at stake in {label}', { label: td(row.label) })}
          placeholder={t('trust / betrayal')}
          value={row.value}
          onChange={(event) => onSet({ value: event.target.value })}
        />
      </td>
      <td className="grid-num">
        <select
          className="grid-shift"
          aria-label={t('Which way {label} moves', { label: td(row.label) })}
          value={row.polarity}
          onChange={(event) => onSet({ polarity: event.target.value as SceneGrid['polarity'] })}
        >
          {SHIFTS.map((shift) => (
            <option key={shift.value} value={shift.value} title={t(shift.name)}>
              {shift.mark}
            </option>
          ))}
        </select>
      </td>
      {COMMANDMENTS.map((which) => {
        const found = row.suggested[which];
        return (
          <td key={which}>
            <input
              aria-label={`${t(COMMANDMENT_NAMES[which])}, ${td(row.label)}`}
              // What the read found, offered rather than written — the same
              // way the event column offers its suggestion. A scene that has
              // been read and has none of this one says so, because an empty
              // cell that is *known* empty is the useful kind (addendum 04 §4).
              placeholder={found || (row.read ? t('none found') : t(COMMANDMENT_ASKS[which]))}
              title={found ? t('The read found: {found}', { found }) : undefined}
              className={found && row.commandments[which].length === 0 ? 'grid-offered' : undefined}
              value={row.commandments[which]}
              onChange={(event) => onSetCommandment(which, event.target.value)}
            />
          </td>
        );
      })}
      <td>
        <input
          aria-label={t('Whose eyes {label} is seen through', { label: td(row.label) })}
          value={row.pov}
          onChange={(event) => onSet({ pov: event.target.value })}
        />
      </td>
      <td className="muted small">{where || <span className="muted">—</span>}</td>
    </tr>
  );
}
