import { tr } from '../i18n/rich';
import { t, useLanguage } from '../i18n';
import { useEffect, useState } from 'react';
import {
  beatsForUnit,
  bringIntoScene,
  cueOffer,
  findTrack,
  findUnit,
  isProseFormat,
  nounsFor,
  pagesForUnit,
  promisesIn,
  sceneCast,
  sceneHeadingOf,
  setSceneHeading,
  SETTINGS,
  splitUnit,
  UNIT_STATUSES,
  unitStatusWords,
  timecode,
  TIMES,
  addLocation,
  describeDeleting,
  insertDescription,
  locationOfScene,
  locationsInOrder,
  removeLocation,
  sceneGridSchema,
  setPolarity,
  useLocationInScene,
  turnOf,
  updateUnit,
  workingCast,
  type Beat,
  type BeatId,
  type ProjectFile,
  type SceneHeading,
  type StructuralUnit,
  type StructuralUnitId,
  type LocationDescriptionId,
  type LocationId,
  type PolarityValue,
  notesForPart,
  moveNoteBeside,
  type ResearchItemId,
} from '@vcwriter/domain';
import { useModal } from '../use-modal';
import { PolarityPair } from './PolarityGraph';
import { PlantSetupOrPayoff } from './BeatBody';
import { ElementNotes } from './ElementNotes';
import { NoteRewrite } from './NoteRewrite';

interface SceneDialogProps {
  file: ProjectFile;
  unitId: StructuralUnitId | null;
  onClose(): void;
  onUpdate(mutate: (current: ProjectFile) => ProjectFile): void;
  /** A beat in the list was double-clicked: open it in the writing screen. */
  onOpenBeat?(beatId: BeatId): void;
  /** A beat became the selection, so the rest of the workspace follows. */
  onSelectBeat?(beatId: BeatId): void;
}

/**
 * The scene pop-up (addendum 02 §4): opened from a scene block, laid out
 * the way an editing program's clip dialog is. The scene's name sits top
 * centre; under it, for a script, the slugline as three fields that read
 * from and write to the scene's first scene heading; a switch takes the
 * scene out of the script without deleting it. The left column fills
 * itself from the text — who speaks, which promises are made or kept
 * here — and the rest is the scene's summary and notes.
 */
export function SceneDialog({ file, unitId, onClose, onUpdate, onOpenBeat, onSelectBeat }: SceneDialogProps) {
  useLanguage();
  const unit = unitId ? findUnit(file, unitId) : undefined;
  const dialog = useModal(Boolean(unit));
  // The unit's own kind, which is a fact about this unit rather than about the
  // format — a project may hold both. Its sub-unit and its manuscript are the
  // format's, and come off the table like everywhere else (§14).
  const nouns = nounsFor(file.project.format);
  // With no unit selected there is no kind to read, and the fallback must be
  // the **format's** noun rather than the word "Scene" — otherwise a closed
  // dialog on a book is labelled Scene, which is what the sweep is about.
  const noun = unit
    ? unit.kind === 'chapter'
      ? t('Chapter')
      : unit.kind === 'section'
        ? t('Section')
        : t('Scene')
    : t(nouns.unit);

  return (
    <dialog ref={dialog} className="track-dialog scene-dialog" aria-label={noun} onClose={onClose}>
      {unit ? (
        <SceneDialogBody
          file={file}
          unit={unit}
          noun={noun}
          nouns={nouns}
          onClose={onClose}
          onUpdate={onUpdate}
          onOpenBeat={onOpenBeat}
          onSelectBeat={onSelectBeat}
        />
      ) : null}
    </dialog>
  );
}

function SceneDialogBody({
  file,
  unit,
  noun,
  nouns,
  onClose,
  onUpdate,
  onOpenBeat,
  onSelectBeat,
}: {
  file: ProjectFile;
  unit: StructuralUnit;
  noun: string;
  nouns: ReturnType<typeof nounsFor>;
  onClose(): void;
  onUpdate: SceneDialogProps['onUpdate'];
  onOpenBeat: SceneDialogProps['onOpenBeat'];
  onSelectBeat: SceneDialogProps['onSelectBeat'];
}) {
  const track = findTrack(file, unit.trackId);
  const prose = isProseFormat(file.project.format);
  const cast = sceneCast(file, unit.id);
  const promises = promisesIn(file, { unitId: unit.id });
  // Read rather than stored: flat is start === end (addendum 13 §1).
  const turn = turnOf(sceneGridSchema.parse(unit.grid ?? {}));
  const beats = beatsForUnit(file, unit.id);
  const pages = pagesForUnit(file, unit.id);
  const [selectedBeatId, setSelectedBeatId] = useState<BeatId | null>(null);
  /** The two acts the side column's *+ Add* buttons open (§4b). */
  const [adding, setAdding] = useState(false);
  const [linking, setLinking] = useState(false);
  /** The note open in the rewrite screen, from the notes down the right. */
  const [rewriting, setRewriting] = useState<ResearchItemId | null>(null);
  // Its own notes, then its chapter's (from Ken, 6 December).
  const partNotes = notesForPart(file, { unitId: unit.id as string });
  const filedHere = partNotes.map(({ note }) => note);
  /** Where this scene's writing ends: a cue and a promise both anchor there. */
  const lastBeat = beats[beats.length - 1] ?? null;

  /** Cut the scene at the selected beat; the rest becomes the next scene. */
  const split = () => {
    const at = beats.findIndex((beat) => beat.id === selectedBeatId);
    if (at < 1 || !selectedBeatId) return;
    onUpdate((current) => splitUnit(current, unit.id, selectedBeatId).file);
    setSelectedBeatId(null);
  };

  return (
    <>
      {/* The breadcrumb is **two lines** (§4a): what this is, then which plot
          it is on with the plot's own colour beside it. On one line the two
          facts ran together and the dot had nothing to sit against. */}
      <header style={{ borderLeftColor: track?.color }} className={unit.inScript ? '' : 'off'}>
        <span className="scene-dialog-where">
          <span className="scene-dialog-kind">{unit.sequenceLabel || noun}</span>
          {track ? (
            <span className="scene-dialog-track">
              <span className="scene-dialog-dot" style={{ background: track.color }} aria-hidden="true" />
              {track.name}
            </span>
          ) : null}
        </span>
        <input
          className="scene-dialog-name"
          aria-label={t('{thing} name', { thing: noun })}
          placeholder={t('Untitled {thing}', { thing: noun.toLowerCase() })}
          value={unit.title}
          onChange={(event) => onUpdate((current) => updateUnit(current, unit.id, { title: event.target.value }))}
        />
        {/* A pill that says what it *is* rather than *Off* (§4a): a switch
            whose label changes to a word meaning nothing on its own is one a
            writer has to toggle to understand. */}
        <button
          type="button"
          className={unit.inScript ? 'scene-dialog-ms on' : 'scene-dialog-ms'}
          role="switch"
          aria-checked={unit.inScript}
          aria-label={`In ${nouns.manuscript.toLowerCase()}`}
          title={t('Off: the {noun} stays here and leaves the {manuscript}', { noun: noun.toLowerCase(), manuscript: nouns.manuscript.toLowerCase() })}
          onClick={() => onUpdate((current) => updateUnit(current, unit.id, { inScript: !unit.inScript }))}
        >
          <span className="scene-dialog-ms-track" aria-hidden="true">
            <span />
          </span>
          {unit.inScript ? `In ${nouns.manuscript.toLowerCase()}` : t('Not in the {manuscript}', { manuscript: nouns.manuscript.toLowerCase() })}
        </button>
        <button type="button" className="ghost scene-dialog-x" aria-label={t('Close')} onClick={onClose}>
          ×
        </button>
      </header>

      {prose ? null : <HeadingFields file={file} unit={unit} onUpdate={onUpdate} />}

      <div className="scene-dialog-with-notes">
      <div>
      <div className="scene-dialog-body">
        {/* Both of these stay **readings** — the cast off the cues, the
            promises off the passages that were tagged — so neither *+ Add*
            keeps a list of its own. Each does the act that makes the
            reading true: one writes a cue, the other opens the tag menu
            (§4b, from Ken). */}
        <aside className="scene-dialog-side" aria-label={t('In this {thing}', { thing: noun.toLowerCase() })}>
          <section>
            <h4>
              Characters <span className="scene-dialog-count">{cast.length}</span>
            </h4>
            {cast.length > 0 ? (
              <ul>
                {cast.map((name) => (
                  <li key={name}>{name}</li>
                ))}
              </ul>
            ) : (
              <p className="muted small">{t('No one speaks yet. A name appears here when they do.')}</p>
            )}
            {/* Absent rather than greyed on prose, where there is no cue to
                write — a novel's characters are in its sentences. */}
            {prose ? null : adding ? (
              <AddCharacter
                file={file}
                unitId={unit.id}
                onUpdate={onUpdate}
                onDone={(beatId) => {
                  setAdding(false);
                  if (beatId) onOpenBeat?.(beatId);
                }}
              />
            ) : (
              <button type="button" className="scene-dialog-add" onClick={() => setAdding(true)}>
                {t('+ Add character')}
              </button>
            )}
          </section>
          <section>
            <h4>
              Setups &amp; payoffs <span className="scene-dialog-count">{promises.length}</span>
            </h4>
            {promises.length > 0 ? (
              <ul>
                {promises.map((promise, index) => (
                  <li key={`${promise.record.id}-${promise.role}-${index}`}>
                    <span className={`promise-role ${promise.role}`}>{promise.role}</span> {promise.record.title}
                    {promise.point?.description ? <span className="muted"> · {promise.point.description}</span> : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted small">{t('Nothing set up or paid off here. Tag a passage and it appears.')}</p>
            )}
            {/* The same dialog the manuscript's right-click opens, anchored
                to where this scene's writing ends. A scene with nothing
                written has no beat to anchor to, so the button is absent
                rather than refusing. */}
            {lastBeat ? (
              <button type="button" className="scene-dialog-add" onClick={() => setLinking(true)}>
                {t('+ Link a setup')}
              </button>
            ) : null}
          </section>
        </aside>

        {/* **What it is** before **how it turns** (§4a): the status and the
            label name the scene, and the polarity is a reading about it. The
            pair used to come first, which put the most derived thing at the
            top of the screen. */}
        <div className="scene-dialog-main scene-dialog-middle">
          <div className="field-row">
            <label className="field">
              {t('Status')}
              <span className="scene-status">
                <span
                  className="scene-status-dot"
                  style={{ background: unitStatusWords(unit.status).colour }}
                  aria-hidden="true"
                />
                <select
                  value={unit.status}
                  onChange={(event) =>
                    onUpdate((current) => updateUnit(current, unit.id, { status: event.target.value as StructuralUnit['status'] }))
                  }
                >
                  {UNIT_STATUSES.map((status) => (
                    <option key={status.value} value={status.value}>
                      {status.label}
                    </option>
                  ))}
                </select>
              </span>
            </label>
            <label className="field">
              {t('Label')}
              <input
                value={unit.sequenceLabel}
                placeholder={unit.kind === 'chapter' ? t('Ch. 1') : t('Sc. 1')}
                onChange={(event) => onUpdate((current) => updateUnit(current, unit.id, { sequenceLabel: event.target.value }))}
              />
            </label>
          </div>

          {/* Where the scene begins and where it ends (addendum 13 §2). Here
              because this is the scene's own screen, and because a control a
              writer has to go and find is a control they set once. Whether it
              is flat follows from the pair; there is nothing to answer. */}
          <div className="field">
            <span className="field-head">{t('Scene polarity')}</span>
            <div className="scene-polarity">
              <PolarityPair
                start={(unit.grid?.polarityStart ?? '') as PolarityValue}
                end={(unit.grid?.polarityEnd ?? '') as PolarityValue}
                onChange={(patch) => onUpdate((current) => setPolarity(current, unit.id, patch))}
              />
              {turn.said ? (
                <span className={turn.flat ? 'polarity-flat-chip' : 'muted small'}>
                  {turn.flat ? t('Flat — it ends where it started') : turn.direction === 1 ? t('Turns up') : t('Turns down')}
                </span>
              ) : null}
            </div>
          </div>

          <label className="field">
            {t('Summary')}
            <textarea
              className="scene-prose"
              rows={3}
              placeholder={t('What happens in this {noun}?', { noun: noun.toLowerCase() })}
              value={unit.summary}
              onChange={(event) => onUpdate((current) => updateUnit(current, unit.id, { summary: event.target.value }))}
            />
          </label>
          {/* Notes take whatever height is left, so the panel has no dead
              space under it at any size. */}
          <label className="field scene-dialog-notes">
            {t('Notes')}
            <textarea
              className="scene-prose"
              placeholder={t('Anything to remember while writing it')}
              value={unit.notes}
              onChange={(event) => onUpdate((current) => updateUnit(current, unit.id, { notes: event.target.value }))}
            />
          </label>
        </div>

        <BeatList
          beats={beats}
          sub={nouns.sub}
          subPlural={nouns.subPlural}
          noun={noun}
          selected={selectedBeatId}
          onSelect={(beatId) => {
            setSelectedBeatId(beatId);
            onSelectBeat?.(beatId);
          }}
          onOpen={onOpenBeat}
          onSplit={split}
        />
      </div>
      </div>
      {/* The notes filed to this scene or section, down the right (from
          Ken): opened, rewritten and added as a beat here. */}
      <ElementNotes
        file={file}
        notes={filedHere}
        reachOf={(note) => (partNotes.find((one) => one.note.id === note.id)?.from === 'chapter' ? 'chapter' : 'here')}
        onMove={(note, to) => onUpdate((current) => moveNoteBeside(current, note.id, to))}
        placeWord={t('add it as a {thing} here', { thing: t(nouns.sub).toLowerCase() })}
        onOpen={(note) => setRewriting(note.id)}
      />
      </div>
      <NoteRewrite
        file={file}
        item={rewriting ? (file.researchItems.find((one) => one.id === rewriting) ?? null) : null}
        currentBeatId={null}
        onClose={() => setRewriting(null)}
        onUpdate={onUpdate}
        placeLabel={t('Add as {sub} in {noun}', { sub: nouns.sub.toLowerCase(), noun: unit.title || noun.toLowerCase() })}
      />

      {/* The figures were a grey sentence under the notes, where they read as
          another field's help text (§4a). A status bar puts them where a
          reader expects a count, with the numbers bold and the sentence about
          saving on the other side. */}
      <footer className="scene-dialog-foot">
        <span>
          {tr('{count} {thing}', {
            count: <strong>{beats.length}</strong>,
            thing: beats.length === 1 ? t(nouns.sub).toLowerCase() : t(nouns.subPlural).toLowerCase(),
          })}
        </span>
        <span className="scene-dialog-rule" aria-hidden="true" />
        <span>
          {tr('{count} pages', { count: <strong>{pages < 0.05 ? '0' : pages.toFixed(1)}</strong> })}
        </span>
        <span className="scene-dialog-rule" aria-hidden="true" />
        <span>
          {tr('{time} read time', { time: <strong>{timecode(pages)}</strong> })}
        </span>
        {unit.inScript ? null : (
          <>
            <span className="scene-dialog-rule" aria-hidden="true" />
            <span className="scene-dialog-off">
              {tr('Not in the {manuscript}, the preview or the exports', { manuscript: nouns.manuscript.toLowerCase() })}
            </span>
          </>
        )}
        <span className="scene-dialog-spacer" />
        <span className="scene-dialog-saved">{t('✓ Saved as you type')}</span>
      </footer>

      {/* The manuscript's own tag menu, opened from here against the beat
          this scene's writing ends in. No passage is selected — a writer
          standing in the scene's screen has not pointed at a line — so the
          note they type is the description. */}
      {linking && lastBeat ? (
        <PlantSetupOrPayoff
          file={file}
          beatId={lastBeat.id}
          passage=""
          onUpdate={onUpdate}
          onClose={() => setLinking(false)}
        />
      ) : null}
    </>
  );
}

/**
 * Putting somebody in the scene (§4b, from Ken: *wire them to the cue*).
 * The cast the writer already has is offered, and a name they type is
 * taken as well — `bringIntoScene` writes the cue either way, and the
 * reading above picks them up because the cue is in the manuscript.
 *
 * It **never files a character record**: `notedCast` does that from the
 * cues, so doing it here would be a second answer about who the project
 * knows.
 */
function AddCharacter({
  file,
  unitId,
  onUpdate,
  onDone,
}: {
  file: ProjectFile;
  unitId: StructuralUnitId;
  onUpdate: SceneDialogProps['onUpdate'];
  onDone(beatId: BeatId | null): void;
}) {
  const [name, setName] = useState('');
  const cast = workingCast(file);
  const offer = cueOffer(file, unitId, name);
  return (
    <div className="scene-dialog-adding">
      <label className="field">
        <span>{t('Who')}</span>
        <input
          aria-label={t('Who speaks here')}
          list="scene-dialog-cast"
          value={name}
          autoFocus
          placeholder={t('A name')}
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape') onDone(null);
          }}
        />
      </label>
      <datalist id="scene-dialog-cast">
        {cast.map((person) => (
          <option key={person.id} value={person.name} />
        ))}
      </datalist>
      {/* The domain answers before the act can be asked for: either a
          refusal a writer can act on, or the sentence saying what a press
          would do. */}
      <p className="muted small">{offer.refusal ?? offer.sentence}</p>
      <div className="scene-dialog-adding-acts">
        <button
          type="button"
          className="raised small"
          disabled={offer.refusal !== null}
          onClick={() => {
            const beatId = offer.beatId;
            onUpdate((current) => bringIntoScene(current, unitId, name));
            onDone(beatId);
          }}
        >
          {t('Write the cue')}
        </button>
        <button type="button" className="ghost small" onClick={() => onDone(null)}>
          {t('Cancel')}
        </button>
      </div>
    </div>
  );
}

/**
 * The beats of the scene, down the right (addendum 02 §5). Selecting one and
 * cutting there splits the scene: this beat and everything after it become
 * the next scene along, the way a cut in an editing timeline leaves the
 * second half of a clip to be named.
 */
function BeatList({
  beats,
  noun,
  sub,
  subPlural,
  selected,
  onSelect,
  onOpen,
  onSplit,
}: {
  beats: Beat[];
  /** The unit this list belongs to, for the split control. */
  noun: string;
  sub: string;
  subPlural: string;
  selected: BeatId | null;
  onSelect(beatId: BeatId): void;
  onOpen?: (beatId: BeatId) => void;
  onSplit(): void;
}) {
  const at = beats.findIndex((beat) => beat.id === selected);
  return (
    <aside className="scene-dialog-beats" aria-label={subPlural}>
      <h4>
        {subPlural} <span className="scene-dialog-count">{beats.length}</span>
      </h4>
      {beats.length > 0 ? (
        <ul>
          {beats.map((beat, position) => (
            <li key={beat.id}>
              <button
                type="button"
                className={beat.id === selected ? 'beat-entry selected' : 'beat-entry'}
                aria-current={beat.id === selected ? 'true' : undefined}
                data-beat={beat.id}
                data-keys={onOpen ? t('Click to select · double-click to write in it') : undefined}
                onClick={() => onSelect(beat.id)}
                onDoubleClick={() => onOpen?.(beat.id)}
              >
                {/* The number is a mark rather than a word beside the name,
                    so a list of ten reads as a list rather than as prose. */}
                <span className="beat-entry-no">{position + 1}</span>
                <span className="beat-entry-title">{beat.title || `Untitled ${sub.toLowerCase()}`}</span>
                {beat.color ? <span className="beat-entry-dot" style={{ background: beat.color }} aria-hidden="true" /> : null}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted small">{tr('No {subPlural} yet.', { subPlural: subPlural.toLowerCase() })}</p>
      )}
      <button
        type="button"
        className="split"
        disabled={at < 1}
        title={
          at < 1
            ? t('Select a {sub} after the first to cut this {noun} there', { sub: sub.toLowerCase(), noun: noun.toLowerCase() })
            : t('Cut here: this {sub} and the ones after it become the next {noun}', { sub: sub.toLowerCase(), noun: noun.toLowerCase() })
        }
        onClick={onSplit}
      >
        {tr('Split at this {sub}', { sub: sub.toLowerCase() })}
      </button>
    </aside>
  );
}

/**
 * INT/EXT, place and time. The place is typed freely and written to the
 * scene heading when the field is left or Return is pressed, so a space
 * typed mid-way is not trimmed from under the cursor; the two selects
 * write at once.
 */
function HeadingFields({
  file,
  unit,
  onUpdate,
}: {
  file: ProjectFile;
  unit: StructuralUnit;
  onUpdate: SceneDialogProps['onUpdate'];
}) {
  const heading = sceneHeadingOf(file, unit.id) ?? { setting: '', place: '', time: '' };
  const [place, setPlace] = useState(heading.place);
  useEffect(() => setPlace(heading.place), [unit.id, heading.place]);
  const hasBeats = beatsForUnit(file, unit.id).length > 0;

  const write = (patch: Partial<SceneHeading>) =>
    onUpdate((current) => setSceneHeading(current, unit.id, { ...heading, place, ...patch }));

  const settings = heading.setting && !SETTINGS.includes(heading.setting as (typeof SETTINGS)[number]) ? [heading.setting, ...SETTINGS] : SETTINGS;
  const times = heading.time && !TIMES.includes(heading.time as (typeof TIMES)[number]) ? [heading.time, ...TIMES] : TIMES;

  return (
    <div className="scene-heading-fields" aria-label={t('Scene heading')}>
      <select aria-label={t('Setting')} value={heading.setting} disabled={!hasBeats} onChange={(event) => write({ setting: event.target.value })}>
        <option value="">—</option>
        {settings.map((setting) => (
          <option key={setting} value={setting}>
            {setting}
          </option>
        ))}
      </select>
      <input
        aria-label={t('Location')}
        placeholder={hasBeats ? t('LOCATION') : t('Add a beat to give this scene a heading')}
        value={place}
        disabled={!hasBeats}
        onChange={(event) => setPlace(event.target.value)}
        onBlur={() => {
          if (place.trim().toUpperCase() !== heading.place) write({ place });
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            write({ place });
          }
        }}
      />
      <select aria-label={t('Time')} value={heading.time} disabled={!hasBeats} onChange={(event) => write({ time: event.target.value })}>
        <option value="">—</option>
        {times.map((time) => (
          <option key={time} value={time}>
            {time}
          </option>
        ))}
      </select>

      {/* The library, beside the heading it fills in (addendum 14 §4.1).
          Choosing one writes the place and, where the scene has not said,
          the setting and the time — and from then on the heading is the
          scene's, because a scene here at night is a scene. */}
      <LocationPicker file={file} unit={unit} onUpdate={onUpdate} disabled={!hasBeats} />
    </div>
  );
}

/**
 * Choose a prepared place, make a new one, or insert one of its descriptions
 * (addendum 14 §§4.1–4.3).
 *
 * **A new location is made without leaving the scene** — §5's requirement, and
 * the reason the module is usable while writing at all: a writer who has to go
 * to Research to name a house will type the heading by hand instead, and the
 * library will be empty forever.
 *
 * **Nothing is inserted because a place was chosen.** §3.3 is explicit. The
 * description is a separate, named act, and what it puts in the scene is a
 * snapshot — the writer's prose from that moment on.
 *
 * **And what is made here can go from here** (addendum 24 §5h): this is the
 * one screen that could put a place in the library, and until now the only way
 * out of it was Research ▸ Locations — so a name typed wrong while writing was
 * a trip to another room to undo. The × is the library's own, asking the same
 * question, and the sentence leads with the thing a writer at this screen is
 * actually worried about: the heading keeps the name.
 */
function LocationPicker({
  file,
  unit,
  onUpdate,
  disabled,
}: {
  file: ProjectFile;
  unit: StructuralUnit;
  onUpdate: SceneDialogProps['onUpdate'];
  disabled: boolean;
}) {
  const places = locationsInOrder(file);
  const here = locationOfScene(file, unit.id);
  const [making, setMaking] = useState(false);
  const [asking, setAsking] = useState(false);
  const [name, setName] = useState('');

  return (
    <span className="scene-location">
      <select
        aria-label={t('Prepared location')}
        disabled={disabled}
        value={here ? (here.id as string) : ''}
        onChange={(event) => {
          const value = event.target.value;
          if (value === '__new') {
            setMaking(true);
            return;
          }
          if (value === '') return;
          onUpdate((current) => useLocationInScene(current, unit.id, value as LocationId));
        }}
      >
        <option value="">{t('Prepared location…')}</option>
        {places.map((one) => (
          <option key={one.id} value={one.id as string}>
            {one.name} — {one.setting} {one.time}
          </option>
        ))}
        <option value="__new">{t('New location…')}</option>
      </select>

      {/* The × for the place this scene names, so a location made here can go
          from here. It never touches the heading — that is the scene's. */}
      {here && !disabled ? (
        <button
          type="button"
          className="ghost small danger"
          aria-label={t('Delete {name}', { name: here.name })}
          title={t('Delete {name}', { name: here.name })}
          onClick={() => setAsking(true)}
        >
          ×
        </button>
      ) : null}

      {asking && here ? (
        <span className="row-ask scene-location-ask">
          <span className="muted small">
            {tr('This scene’s heading keeps the name. {describeDeleting}', { describeDeleting: describeDeleting(file, { kind: 'location', id: here.id as string }) })}
          </span>
          <span className="row-ask-buttons">
            <button
              type="button"
              className="ghost small danger"
              onClick={() => {
                onUpdate((current) => removeLocation(current, here.id));
                setAsking(false);
              }}
            >
              {t('Delete')}
            </button>
            <button type="button" className="ghost small" onClick={() => setAsking(false)}>
              {t('Keep')}
            </button>
          </span>
        </span>
      ) : null}

      {/* Its prepared descriptions, where it has any. Inserting is its own
          press, and says what it does. */}
      {here && here.descriptions.length > 0 ? (
        <select
          aria-label={t('Insert a description')}
          disabled={disabled}
          value=""
          onChange={(event) => {
            const id = event.target.value;
            if (!id) return;
            onUpdate((current) => insertDescription(current, unit.id, here.id, id as LocationDescriptionId));
          }}
        >
          <option value="">{t('Insert a description…')}</option>
          {here.descriptions.map((one) => (
            <option key={one.id} value={one.id as string}>
              {one.title || t('Untitled')}
            </option>
          ))}
        </select>
      ) : null}

      {making ? (
        <span className="scene-location-new">
          <input
            autoFocus
            aria-label={t('New location name')}
            placeholder={t('MILLER HOUSE')}
            value={name}
            onChange={(event) => setName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') setMaking(false);
              if (event.key !== 'Enter') return;
              event.preventDefault();
              const wanted = name.trim();
              if (wanted.length === 0) return;
              onUpdate((current) => {
                const made = addLocation(current, { name: wanted });
                return useLocationInScene(made.file, unit.id, made.location.id);
              });
              setName('');
              setMaking(false);
            }}
          />
          <button type="button" className="ghost small" onClick={() => setMaking(false)}>
            {t('Cancel')}
          </button>
        </span>
      ) : null}
    </span>
  );
}
