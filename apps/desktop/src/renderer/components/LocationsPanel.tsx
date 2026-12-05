import { tr } from '../i18n/rich';
import { t } from '../i18n';
import { useMemo, useState } from 'react';
import {
  SETTINGS,
  TIMES,
  addDescription,
  addLocation,
  buriedPlacesInScript,
  describeDeleting,
  describeLocations,
  locationsInOrder,
  placesWithoutRecords,
  removeDescription,
  removeLocation,
  renameLocation,
  restoreFromGraveyard,
  timesUsed,
  updateDescription,
  updateLocation,
  usedIn,
  type LocationId,
  type ProjectFile,
  type StructuralUnitId,
} from '@vcwriter/domain';

/**
 * The location library (addendum 14 §3).
 *
 * A place is a project asset like a character: one record, used by any number
 * of scenes, edited here. The two things worth knowing about the screen:
 *
 * **The scenes it lists are read from their headings**, never from a stored
 * membership list — so a heading retyped by hand moves a scene between places
 * with nothing running, and this list cannot drift out of step with what the
 * script says.
 *
 * **Several prepared descriptions, not one paragraph.** A place is described
 * differently the second time it is seen, and one field would make the writer
 * overwrite the first description to write the second. Nothing inserts one; the
 * writer chooses, in the scene.
 */
interface LocationsPanelProps {
  file: ProjectFile;
  onUpdate(mutate: (current: ProjectFile) => ProjectFile): void;
  onGoToUnit?(unitId: StructuralUnitId): void;
}

export function LocationsPanel({ file, onUpdate, onGoToUnit }: LocationsPanelProps) {
  const locations = useMemo(() => locationsInOrder(file, true), [file]);
  const unrecorded = useMemo(() => placesWithoutRecords(file), [file]);
  const buried = useMemo(() => buriedPlacesInScript(file), [file]);
  const [chosenId, setChosenId] = useState<LocationId | null>(null);
  const [draft, setDraft] = useState('');

  const chosen = locations.find((one) => one.id === chosenId) ?? locations[0] ?? null;
  const scenes = chosen ? usedIn(file, chosen.id) : [];

  return (
    <div className="locations">
      <aside className="locations-list">
        <div className="panel-header">
          <span className="muted small">{describeLocations(file)}</span>
        </div>

        <ul className="item-list">
          {locations.map((one) => (
            <LocationRow
              key={one.id}
              file={file}
              location={one}
              chosen={one.id === chosen?.id}
              onChoose={() => setChosenId(one.id)}
              onDelete={() => onUpdate((current) => removeLocation(current, one.id))}
            />
          ))}
        </ul>

        <form
          className="inline-form"
          onSubmit={(event) => {
            event.preventDefault();
            const name = draft.trim();
            if (name.length === 0) return;
            onUpdate((current) => addLocation(current, { name }).file);
            setDraft('');
          }}
        >
          <input
            aria-label={t('New location')}
            placeholder={t('Miller House')}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
          />
          <button type="submit">{t('Add')}</button>
        </form>

        {/* Places the script already names that have no record. Offered so a
            writer who has been typing headings can adopt them rather than
            retyping them — the only honest way into a module that arrives
            after the script has started. */}
        {unrecorded.length > 0 ? (
          <div className="locations-found">
            <h4>{t('Already in the script')}</h4>
            <ul>
              {unrecorded.map((place) => (
                <li key={place}>
                  <span>{place}</span>
                  <button
                    type="button"
                    className="ghost small"
                    onClick={() => onUpdate((current) => addLocation(current, { name: place }).file)}
                  >
                    {t('Make a record')}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {/* Places the script still names whose record was deleted. These used
            to fall in with the list above, where *Make a record* would have
            made a second one of the same name (addendum 24 §5l) — so they are
            their own list, and the act is the one that gives the record back
            with everything on it. */}
        {buried.length > 0 ? (
          <div className="locations-found">
            <h4>{t('Deleted, but still in the script')}</h4>
            <ul>
              {buried.map((place) => (
                <li key={place.id}>
                  <span>{place.name}</span>
                  <button
                    type="button"
                    className="ghost small"
                    onClick={() =>
                      onUpdate((current) =>
                        restoreFromGraveyard(current, { kind: 'location', id: place.id as string }),
                      )
                    }
                  >
                    {t('Restore')}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </aside>

      <section className="locations-detail">
        {chosen ? (
          <>
            <input
              className="detail-title"
              aria-label={t('Location name')}
              value={chosen.name}
              // Renaming carries the new name into the scenes that use it —
              // their headings are structural lines, not prose.
              onChange={(event) => onUpdate((current) => renameLocation(current, chosen.id, event.target.value))}
            />

            <div className="locations-defaults">
              <label className="field">
                <span>{t('Usually')}</span>
                <select
                  aria-label={t('Default setting')}
                  value={chosen.setting}
                  onChange={(event) => onUpdate((current) => updateLocation(current, chosen.id, { setting: event.target.value }))}
                >
                  {SETTINGS.map((one) => (
                    <option key={one} value={one}>
                      {one}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>{t('Usually at')}</span>
                <select
                  aria-label={t('Default time')}
                  value={chosen.time}
                  onChange={(event) => onUpdate((current) => updateLocation(current, chosen.id, { time: event.target.value }))}
                >
                  {TIMES.map((one) => (
                    <option key={one} value={one}>
                      {one}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <p className="muted small">
              {t('Defaults for a heading, not facts about the place — a scene here at night is a scene, and setting one does not change this record.')}
            </p>

            <label className="field">
              <span>{t('Notes')}</span>
              <textarea
                aria-label={t('Location notes')}
                rows={3}
                placeholder={t('Research, geography, what it smells like, production notes')}
                value={chosen.notes}
                onChange={(event) => onUpdate((current) => updateLocation(current, chosen.id, { notes: event.target.value }))}
              />
            </label>

            <h3>{tr('Prepared descriptions ({length})', { length: chosen.descriptions.length })}</h3>
            <p className="muted small">
              {t('Written ahead, chosen in the scene. Nothing is inserted just because the place is used.')}
            </p>
            <ul className="locations-descriptions">
              {chosen.descriptions.map((one) => (
                <li key={one.id}>
                  <input
                    aria-label={t('Description title')}
                    value={one.title}
                    placeholder={t('Initial reveal')}
                    onChange={(event) =>
                      onUpdate((current) => updateDescription(current, chosen.id, one.id, { title: event.target.value }))
                    }
                  />
                  <textarea
                    aria-label={one.title ? t('Description: {title}', { title: one.title }) : t('Description: untitled')}
                    rows={3}
                    value={one.body}
                    onChange={(event) =>
                      onUpdate((current) => updateDescription(current, chosen.id, one.id, { body: event.target.value }))
                    }
                  />
                  <button
                    type="button"
                    className="ghost small danger"
                    onClick={() => onUpdate((current) => removeDescription(current, chosen.id, one.id))}
                  >
                    {t('Remove')}
                  </button>
                </li>
              ))}
            </ul>
            <button
              type="button"
              className="ghost small"
              onClick={() => onUpdate((current) => addDescription(current, chosen.id, { title: 'Untitled' }))}
            >
              {t('+ Another description')}
            </button>

            <h3>{tr('Where it is used ({length})', { length: scenes.length })}</h3>
            <p className="muted small">{t('Read from the scene headings, so this follows what the script says.')}</p>
            {scenes.length === 0 ? (
              <p className="muted">{t('Not in the script yet.')}</p>
            ) : (
              <ul className="locations-scenes">
                {scenes.map((unit, at) => (
                  <li key={unit.id}>
                    <span className="muted small">{tr('Scene {at}', { at: at + 1 })}</span>
                    <span>{unit.title || t('Untitled')}</span>
                    {onGoToUnit ? (
                      <button type="button" className="ghost small" onClick={() => onGoToUnit(unit.id)}>
                        {t('Go to it')}
                      </button>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}

            {/* Put away rather than deleted where scenes still name it (§8). */}
            <div className="locations-actions">
              <label className="check">
                <input
                  type="checkbox"
                  checked={chosen.archived}
                  onChange={(event) => onUpdate((current) => updateLocation(current, chosen.id, { archived: event.target.checked }))}
                />
                <span>{t('Put away')}</span>
              </label>
            </div>
          </>
        ) : (
          <p className="muted empty">{t('Name a place to prepare it.')}</p>
        )}
      </section>
    </div>
  );
}

/**
 * A place on the list, with the × on it (addendum 24 §5d).
 *
 * It used to be *Remove this location* at the foot of the detail, which is a
 * scroll away from the row a writer is pointing at; the row is where every
 * other delete in the room now lives. The question keeps this screen's own
 * fact — the scenes that name it keep their headings — ahead of the
 * graveyard's sentence, because that is the thing somebody removing a place
 * is actually worried about.
 */
function LocationRow({
  file,
  location,
  chosen,
  onChoose,
  onDelete,
}: {
  file: ProjectFile;
  location: { id: LocationId; name: string; setting: string };
  chosen: boolean;
  onChoose(): void;
  onDelete(): void;
}) {
  const [asking, setAsking] = useState(false);
  const used = timesUsed(file, location.id);
  return (
    <li>
      <div className="item-row">
        <button type="button" className={chosen ? 'item selected' : 'item'} onClick={onChoose}>
          <span className="item-title">{location.name || 'Unnamed'}</span>
          <span className="muted small">{location.setting}</span>
          {/* A fact, not a grade: a place written once is not a fault. */}
          <span className={used === 0 ? 'locations-unused' : 'muted count'}>{used === 0 ? 'not used' : used}</span>
        </button>
        <button
          type="button"
          className="ghost small danger item-x"
          aria-label={location.name ? t('Delete {name}', { name: location.name }) : t('Delete Unnamed')}
          title={location.name ? t('Delete {name}', { name: location.name }) : t('Delete Unnamed')}
          onClick={() => setAsking(true)}
        >
          ×
        </button>
      </div>
      {asking ? (
        <div className="row-ask">
          <span className="muted small">
            {used > 0
              ? `${used === 1 ? t('1 scene names it, and their headings keep the name.') : t('{count} scenes name it, and their headings keep the name.', { count: used })} `
              : t('Nothing uses it. ')}
            {describeDeleting(file, { kind: 'location', id: location.id as string })}
          </span>
          <span className="row-ask-buttons">
            <button
              type="button"
              className="ghost small danger"
              onClick={() => {
                onDelete();
                setAsking(false);
              }}
            >
              {t('Delete')}
            </button>
            <button type="button" className="ghost small" onClick={() => setAsking(false)}>
              {t('Keep')}
            </button>
          </span>
        </div>
      ) : null}
    </li>
  );
}
