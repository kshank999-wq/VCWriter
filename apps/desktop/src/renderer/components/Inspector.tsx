import { useState } from 'react';
import {
  addMarker,
  countWords,
  findBeat,
  findTrack,
  findUnit,
  trackKindSchema,
  tracksInOrder,
  markerForUnit,
  moveUnit,
  pagesForUnit,
  ref,
  removeMarker,
  speakersIn,
  storyMarkerKindSchema,
  structuralUnitStatusSchema,
  switchRevision,
  updateBeat,
  updateTrack,
  updateMarker,
  updateUnit,
  type Beat,
  type BeatId,
  type BeatRevisionId,
  type Track,
  type ProjectFile,
  type StructuralUnit,
  isInstructional,
  nounsFor,
} from '@vcwriter/domain';
import { RelatedPanel } from './RelatedPanel';
import { CharacterWorkPanel } from './CharacterWorkPanel';
import { LearningAidsPanel } from './LearningAidsPanel';
import { BEAT_STATUSES } from './status';
import { ShotFields, shotRow } from './ShotFields';
import { N_, t, useLanguage } from '../i18n';

/** The domain's lists, as the drop-downs say them (addendum 49). */
export const INSPECTOR_TERMS = [
  N_('planned'), N_('drafting'), N_('written'), N_('revised'), N_('cut'),
  N_('outline'), N_('draft complete'), N_('final'),
  N_('main plot'), N_('subplot'), N_('character arc'), N_('theme'), N_('mystery'), N_('relationship'), N_('custom'),
  N_('act'), N_('episode'), N_('sequence'), N_('chapter'), N_('part'), N_('note'), N_('scene'), N_('section'),
];

interface InspectorProps {
  file: ProjectFile;
  selectedBeatId: BeatId | null;
  onUpdate(mutate: (current: ProjectFile) => ProjectFile): void;
}

/**
 * Properties of the selection (addendum 02 §7): the beat, its scene, its
 * track and the act the scene starts, as collapsible sections. Every field
 * writes through the same domain mutation the Script and the timeline use,
 * so an edit here is visible there on the next render.
 */
export function Inspector({ file, selectedBeatId, onUpdate }: InspectorProps) {
  const beat = selectedBeatId ? findBeat(file, selectedBeatId) : undefined;
  const unit = beat ? findUnit(file, beat.unitId) : undefined;
  const track = unit ? findTrack(file, unit.trackId) : undefined;
  useLanguage();

  if (!beat || !unit || !track) {
    return (
      <aside className="inspector" aria-label={t('Inspector')}>
        <p className="muted empty-state">
          {t('Select a {thing} to see its properties.', { thing: t(nounsFor(file.project.format).sub).toLowerCase() })}
        </p>
      </aside>
    );
  }

  // Short form: a shot and its segment, and nothing a screenplay needs —
  // no track, no act, no setups and payoffs (addendum 05).
  if (file.project.format === 'short_form') {
    const row = shotRow(file, beat.id);
    return (
      <aside className="inspector" aria-label={t('Inspector')}>
        <Section title={row ? t('Shot {number}', { number: row.number }) : t('Shot')}>
          {row ? <ShotFields row={row} onUpdate={onUpdate} showNumber={false} /> : null}
          <label className="field">
            {t('Status')}
            <select
              value={beat.status}
              onChange={(event) => onUpdate((current) => updateBeat(current, beat.id, { status: event.target.value as Beat['status'] }))}
            >
              {BEAT_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {t(status)}
                </option>
              ))}
            </select>
          </label>
        </Section>
        <Section title={t('Segment')}>
          <label className="field">
            {t('Name')}
            <input
              value={unit.title}
              placeholder={t('Name of the segment')}
              onChange={(event) => onUpdate((current) => updateUnit(current, unit.id, { title: event.target.value }))}
            />
          </label>
          <label className="field">
            {t('What it is for')}
            <textarea
              rows={2}
              value={unit.summary}
              onChange={(event) => onUpdate((current) => updateUnit(current, unit.id, { summary: event.target.value }))}
            />
          </label>
        </Section>
      </aside>
    );
  }

  return (
    <aside className="inspector" aria-label={t('Inspector')}>
      <BeatSection file={file} beat={beat} onUpdate={onUpdate} />
      <UnitSection file={file} unit={unit} onUpdate={onUpdate} />
      <TrackSection track={track} onUpdate={onUpdate} />
      <ActSection file={file} unit={unit} onUpdate={onUpdate} />
    </aside>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(true);
  return (
    <section className={open ? 'inspector-section open' : 'inspector-section'}>
      <header>
        <button type="button" className="ghost twisty" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? '▾' : '▸'}
        </button>
        <h3>{title}</h3>
      </header>
      {open ? <div className="inspector-fields">{children}</div> : null}
    </section>
  );
}

function BeatSection({
  file,
  beat,
  onUpdate,
}: {
  file: ProjectFile;
  beat: Beat;
  onUpdate: InspectorProps['onUpdate'];
}) {
  // The same reading of the cues the Threads view and the cast dots use.
  const speakers = speakersIn(beat);
  // §14: the section is called whatever this format calls the thing.
  const nouns = nounsFor(file.project.format);
  return (
    <Section title={t(nouns.sub)}>
      <label className="field">
        {t('Title')}
        <input
          value={beat.title}
          placeholder={t('What happens in this {thing}', { thing: t(nouns.sub).toLowerCase() })}
          onChange={(event) => onUpdate((current) => updateBeat(current, beat.id, { title: event.target.value }))}
        />
      </label>
      {/* **Its heading in the book, on or off** (from Ken, 21 November: *where
          can I turn on and off the sub headings*). Off, its words run on as
          paragraphs with no heading and no number; the first one in a
          section, off, is the section's own text. */}
      {isInstructional(file.project.format) ? (
        <label className="toggle heading-toggle-field" title={t('Off: no heading and no number in the book; the words run on from what comes before')}>
          <input
            type="checkbox"
            checked={beat.headingShown !== false}
            onChange={(event) => onUpdate((current) => updateBeat(current, beat.id, { headingShown: event.target.checked }))}
          />
          {t('Heading in the book')}
        </label>
      ) : null}
      <label className="field">
        {t('Status')}
        <select
          value={beat.status}
          onChange={(event) => onUpdate((current) => updateBeat(current, beat.id, { status: event.target.value as Beat['status'] }))}
        >
          {BEAT_STATUSES.map((status) => (
            <option key={status} value={status}>
              {t(status)}
            </option>
          ))}
        </select>
      </label>
      <div className="field-row">
        <label className="field swatch-field">
          {t('Colour')}
          <input
            type="color"
            aria-label={t('{thing} colour', { thing: t(nouns.sub) })}
            value={beat.color ?? '#c9a45c'}
            onChange={(event) => onUpdate((current) => updateBeat(current, beat.id, { color: event.target.value }))}
          />
        </label>
        <button
          type="button"
          className="ghost"
          disabled={beat.color === null}
          onClick={() => onUpdate((current) => updateBeat(current, beat.id, { color: null }))}
        >
          {t('No colour')}
        </button>
      </div>
      {beat.revisions.length > 0 ? (
        <label className="field">
          {t('Version')}
          <select
            aria-label={t('{thing} version', { thing: t(nouns.sub) })}
            value="__working__"
            onChange={(event) => onUpdate((current) => switchRevision(current, beat.id, event.target.value as BeatRevisionId))}
          >
            <option value="__working__">{beat.revisionName}</option>
            {beat.revisions.map((revision) => (
              <option key={revision.id} value={revision.id}>
                {revision.name}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <label className="field">
        {t('Summary')}
        <textarea
          rows={3}
          value={beat.summary}
          onChange={(event) => onUpdate((current) => updateBeat(current, beat.id, { summary: event.target.value }))}
        />
      </label>
      <dl className="inspector-facts">
        <dt>{t('Words')}</dt>
        <dd>{countWords(beat.manuscript)}</dd>
        <dt>{t('Speaks')}</dt>
        <dd>{speakers.length > 0 ? speakers.join(', ') : <span className="muted">{t('No dialogue yet')}</span>}</dd>
      </dl>
      <RelatedPanel file={file} target={ref('beat', beat.id)} onUpdate={onUpdate} />
      {/* An instructional book's section ends in aids rather than beginning a
          scene, and a novel has no use for a quiz — so the panel is absent
          rather than empty elsewhere (addendum 16 §10). */}
      {isInstructional(file.project.format) ? (
        <LearningAidsPanel file={file} beatId={beat.id} onUpdate={onUpdate} />
      ) : (
        /* What the Character Creator has landed here, and what is waiting for
           the people in it (addendum 08 §10). */
        <CharacterWorkPanel file={file} beatId={beat.id} onUpdate={onUpdate} />
      )}
    </Section>
  );
}

function UnitSection({
  file,
  unit,
  onUpdate,
}: {
  file: ProjectFile;
  unit: StructuralUnit;
  onUpdate: InspectorProps['onUpdate'];
}) {
  const noun = unit.kind === 'chapter' ? 'Chapter' : unit.kind === 'section' ? 'Section' : 'Scene';
  const pages = pagesForUnit(file, unit.id);
  return (
    <Section title={t(noun)}>
      <div className="field-row">
        <label className="field">
          {t('Label')}
          <input
            value={unit.sequenceLabel}
            placeholder={unit.kind === 'chapter' ? t('Ch. 1') : t('Sc. 1')}
            onChange={(event) => onUpdate((current) => updateUnit(current, unit.id, { sequenceLabel: event.target.value }))}
          />
        </label>
        <label className="field">
          {t('Status')}
          <select
            value={unit.status}
            onChange={(event) =>
              onUpdate((current) => updateUnit(current, unit.id, { status: event.target.value as StructuralUnit['status'] }))
            }
          >
            {structuralUnitStatusSchema.options.map((status) => (
              <option key={status} value={status}>
                {t(status.replace(/_/g, ' '))}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="field">
        {t('Title')}
        <input
          value={unit.title}
          placeholder={t('Untitled {thing}', { thing: t(unit.kind) })}
          onChange={(event) => onUpdate((current) => updateUnit(current, unit.id, { title: event.target.value }))}
        />
      </label>
      <label className="field">
        {t('Track')}
        <select
          aria-label={t('{thing} track', { thing: t(noun) })}
          value={unit.trackId}
          onChange={(event) =>
            onUpdate((current) =>
              moveUnit(current, { unitId: unit.id, toTrackId: event.target.value as Track['id'], keepPosition: true }),
            )
          }
        >
          {tracksInOrder(file).map((track) => (
            <option key={track.id} value={track.id}>
              {track.name}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        {t('Summary')}
        <textarea
          rows={2}
          value={unit.summary}
          onChange={(event) => onUpdate((current) => updateUnit(current, unit.id, { summary: event.target.value }))}
        />
      </label>
      <label className="field">
        {t('Notes')}
        <textarea
          rows={3}
          value={unit.notes}
          onChange={(event) => onUpdate((current) => updateUnit(current, unit.id, { notes: event.target.value }))}
        />
      </label>
      <dl className="inspector-facts">
        <dt>{t('Pages')}</dt>
        <dd>{pages < 0.05 ? '0' : pages.toFixed(1)}</dd>
      </dl>
    </Section>
  );
}

function TrackSection({ track, onUpdate }: { track: Track; onUpdate: InspectorProps['onUpdate'] }) {
  return (
    <Section title={t('Track')}>
      <div className="field-row">
        <label className="field">
          {t('Name')}
          <input
            value={track.name}
            onChange={(event) => onUpdate((current) => updateTrack(current, track.id, { name: event.target.value || t('Track') }))}
          />
        </label>
        <label className="field swatch-field">
          {t('Colour')}
          <input
            type="color"
            value={track.color}
            aria-label={t('Track colour')}
            onChange={(event) => onUpdate((current) => updateTrack(current, track.id, { color: event.target.value }))}
          />
        </label>
      </div>
      <label className="field">
        {t('Kind')}
        <select
          value={track.kind}
          onChange={(event) => onUpdate((current) => updateTrack(current, track.id, { kind: event.target.value as Track['kind'] }))}
        >
          {trackKindSchema.options.map((kind) => (
            <option key={kind} value={kind}>
              {t(kind.replace(/_/g, ' '))}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        {t('Description')}
        <textarea
          rows={2}
          value={track.description}
          onChange={(event) => onUpdate((current) => updateTrack(current, track.id, { description: event.target.value }))}
        />
      </label>
    </Section>
  );
}

function ActSection({
  file,
  unit,
  onUpdate,
}: {
  file: ProjectFile;
  unit: StructuralUnit;
  onUpdate: InspectorProps['onUpdate'];
}) {
  const marker = markerForUnit(file, unit.id);
  return (
    <Section title={t('Act')}>
      {marker ? (
        <>
          <div className="field-row">
            <label className="field">
              {t('Title')}
              <input
                value={marker.title}
                placeholder={t('Act I')}
                onChange={(event) => onUpdate((current) => updateMarker(current, marker.id, { title: event.target.value }))}
              />
            </label>
            <label className="field">
              {t('Kind')}
              <select
                value={marker.kind}
                onChange={(event) =>
                  onUpdate((current) => updateMarker(current, marker.id, { kind: event.target.value as typeof marker.kind }))
                }
              >
                {storyMarkerKindSchema.options.map((kind) => (
                  <option key={kind} value={kind}>
                    {t(kind)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <button type="button" className="ghost danger" onClick={() => onUpdate((current) => removeMarker(current, marker.id))}>
            {t('Remove marker')}
          </button>
        </>
      ) : (
        <p className="muted">
          {t('This {thing} starts no act.', { thing: t(unit.kind) })}{' '}
          <button
            type="button"
            className="link"
            onClick={() => onUpdate((current) => addMarker(current, { unitId: unit.id, title: 'New act' }).file)}
          >
            {t('Start one here')}
          </button>
        </p>
      )}
    </Section>
  );
}
