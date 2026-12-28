import { tr } from '../i18n/rich';
import { N_, t } from '../i18n';
import { useMemo, useRef, useState } from 'react';
import { usePreference } from '../use-split';
import {
  MOTIF_TYPES,
  THEMATIC_STATES,
  addMotif,
  addTheme,
  buriedThematicNamed,
  countOf,
  motifsInOrder,
  motifsOfTheme,
  noteOccurrence,
  occurrencesOf,
  relateMotifToTheme,
  removeMotif,
  removeTheme,
  restoreFromGraveyard,
  describeDeleting,
  themesInOrder,
  themesOfMotif,
  unrelateMotifFromTheme,
  untagPassage,
  updateMotif,
  updateTheme,
  type BeatId,
  type MotifType,
  type ProjectFile,
  type ResearchMotifId,
  type ResearchThemeId,
  type ThematicKind,
  type ThematicState,
} from '@vcwriter/domain';

/**
 * Themes & Motifs (addendum 12 §§3, 6, 7).
 *
 * **Two tabs, not one list with a filter.** The spec says so twice and it is
 * the decision the whole module rests on: a theme develops and a motif recurs,
 * and the screen that let them share a list would be the place the difference
 * started to go. Each tab shows its own kind's own fields — a theme's intended
 * arc, a motif's type — and neither field appears on the other.
 *
 * **The occurrence list is the point of the screen.** §6 and §7 ask for the same
 * thing of each kind: every tagged moment in story order, with its scene, its
 * beat, what the passage said and what the writer thought it contributed. It is
 * read off the usage links every time, so a scene reordered changes the order
 * here with nothing running, and a passage that has been cut says so instead of
 * disappearing.
 *
 * **Nothing here counts against a target.** §12 forbids prescriptive scoring,
 * and the counts are facts — *met 9 times, 1 of them gone* — with no opinion
 * attached about whether nine is enough.
 */
interface ThemesPanelProps {
  file: ProjectFile;
  onUpdate(mutate: (current: ProjectFile) => ProjectFile): void;
  /** Go and look at a tagged passage. Absent in the popped-out window. */
  onGoTo?(beatId: BeatId): void;
}

const STATE_WORDS: Record<ThematicState, string> = {
  active: N_('Working on it'),
  resolved: N_('Landed'),
  set_aside: N_('Set aside'),
};

export function ThemesPanel({ file, onUpdate, onGoTo }: ThemesPanelProps) {
  const grid = useRef<HTMLDivElement>(null);
  const [listWidth, setListWidth] = usePreference('thematics.listWidth', 260);
  const [kind, setKind] = useState<ThematicKind>('theme');
  const [themeId, setThemeId] = useState<ResearchThemeId | null>(null);
  const [motifId, setMotifId] = useState<ResearchMotifId | null>(null);
  const [draft, setDraft] = useState('');

  // The readings rather than the collections: a buried record keeps its place
  // in the file (addendum 24 §2), so `file.themes` still holds what was
  // deleted — and this list drew it, which is the fault §2 warns about.
  const themes = themesInOrder(file);
  const motifs = motifsInOrder(file);
  const theme = themes.find((one) => one.id === themeId) ?? themes[0] ?? null;
  const motif = motifs.find((one) => one.id === motifId) ?? motifs[0] ?? null;

  const ownerId = kind === 'theme' ? ((theme?.id ?? '') as string) : ((motif?.id ?? '') as string);
  const occurrences = useMemo(
    () => (ownerId ? occurrencesOf(file, kind, ownerId) : []),
    [file, kind, ownerId],
  );
  const count = ownerId ? countOf(file, kind, ownerId) : { total: 0, resolved: 0, orphans: 0 };

  // One of this name in the graveyard (addendum 24 §5m): typing it again used
  // to make a rival with its own occurrence list.
  const alreadyBuried = buriedThematicNamed(file, kind, draft);

  const make = () => {
    const name = draft.trim();
    if (name.length === 0) return;
    onUpdate((current) => {
      const buried = buriedThematicNamed(current, kind, name);
      if (buried) return restoreFromGraveyard(current, { kind, id: buried.id as string });
      return kind === 'theme' ? addTheme(current, { name }).file : addMotif(current, { name }).file;
    });
    setDraft('');
  };

  return (
    <div className="thematics" ref={grid} style={{ gridTemplateColumns: `${listWidth}px minmax(0, 1fr)` }}>
      <aside className="thematics-list">
        {/* **The list widens** (from Ken: *the area where you add a theme needs to
            be draggable so you can expand it*): drag its edge; remembered. */}
        <div
          className="thematics-grip"
          role="separator"
          aria-orientation="vertical"
          aria-label={t('Drag to widen the list')}
          title={t('Drag to widen the list · double-click to put it back')}
          onDoubleClick={() => setListWidth(260)}
          onPointerDown={(event) => {
            const box = grid.current?.getBoundingClientRect();
            if (!box) return;
            event.preventDefault();
            const move = (one: PointerEvent) => setListWidth(Math.round(Math.min(Math.max(200, one.clientX - box.left), box.width - 280)));
            const up = () => {
              window.removeEventListener('pointermove', move);
              window.removeEventListener('pointerup', up);
            };
            window.addEventListener('pointermove', move);
            window.addEventListener('pointerup', up);
          }}
        />
        <div className="panel-header">
          <div className="tabs" role="tablist" aria-label={t('Themes or motifs')}>
            {(['theme', 'motif'] as const).map((option) => (
              <button
                key={option}
                type="button"
                role="tab"
                aria-selected={kind === option}
                className={kind === option ? 'tab selected' : 'tab'}
                onClick={() => setKind(option)}
              >
                {option === 'theme' ? `Themes (${themes.length})` : `Motifs (${motifs.length})`}
              </button>
            ))}
          </div>
        </div>

        <ul className="item-list">
          {(kind === 'theme' ? themes : motifs).map((one) => (
            <ThematicRow
              key={one.id}
              file={file}
              kind={kind}
              id={one.id as string}
              name={one.name}
              chosen={kind === 'theme' ? one.id === theme?.id : one.id === motif?.id}
              onChoose={() =>
                kind === 'theme'
                  ? setThemeId(one.id as ResearchThemeId)
                  : setMotifId(one.id as ResearchMotifId)
              }
              onDelete={() =>
                onUpdate((current) =>
                  kind === 'theme'
                    ? removeTheme(current, one.id as ResearchThemeId)
                    : removeMotif(current, one.id as ResearchMotifId),
                )
              }
            />
          ))}
        </ul>

        <form
          className="inline-form"
          onSubmit={(event) => {
            event.preventDefault();
            make();
          }}
        >
          <input
            aria-label={kind === 'theme' ? 'New theme' : 'New motif'}
            placeholder={kind === 'theme' ? t('What a town owes its dead') : t('the bell')}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
          />
          <button type="submit">
            {alreadyBuried ? t('Put it back') : kind === 'theme' ? t('Add theme') : t('Add motif')}
          </button>
        </form>
        {alreadyBuried ? (
          <p className="muted small">
            {tr('{name} is in the graveyard. This puts it back with everything that was on it rather than starting a second one.', { name: alreadyBuried.name })}
          </p>
        ) : null}
      </aside>

      <section className="thematics-detail">
        {kind === 'theme' && theme ? (
          <>
            <input
              className="detail-title"
              aria-label={t('Theme name')}
              value={theme.name}
              onChange={(event) => onUpdate((current) => updateTheme(current, theme.id, { name: event.target.value }))}
            />
            <label className="field">
              <span>{t('What it is')}</span>
              <textarea
                aria-label={t('Theme description')}
                rows={2}
                placeholder={t('The idea, the question, the value at issue')}
                value={theme.description}
                onChange={(event) =>
                  onUpdate((current) => updateTheme(current, theme.id, { description: event.target.value }))
                }
              />
            </label>
            {/* A theme's own field. A motif has nowhere for this to mean
                anything, which is why they are two kinds. */}
            <label className="field">
              <span>{t('Where it is meant to go')}</span>
              <textarea
                aria-label={t('Intended arc')}
                rows={2}
                placeholder={t('Introduced, complicated, contradicted, paid off')}
                value={theme.arcNotes}
                onChange={(event) =>
                  onUpdate((current) => updateTheme(current, theme.id, { arcNotes: event.target.value }))
                }
              />
            </label>
            <StateRow
              state={theme.state}
              onChange={(state) => onUpdate((current) => updateTheme(current, theme.id, { state }))}
            />

            {/* Its motifs, named as a relationship and never as a merge. */}
            <h3>{t('Its motifs')}</h3>
            <ul className="thematic-related">
              {motifsOfTheme(file, theme.id).map((one) => (
                <li key={one.id}>
                  <span>
                    {one.name} <span className="muted small">{one.motifType}</span>
                  </span>
                  <button
                    type="button"
                    className="ghost small"
                    onClick={() => onUpdate((current) => unrelateMotifFromTheme(current, theme.id, one.id))}
                  >
                    {t('Unlink')}
                  </button>
                </li>
              ))}
            </ul>
            <select
              aria-label={t('Add a motif to this theme')}
              value=""
              onChange={(event) => {
                const id = event.target.value as ResearchMotifId;
                if (!id) return;
                onUpdate((current) => relateMotifToTheme(current, theme.id, id));
              }}
            >
              <option value="">{t('Link a motif…')}</option>
              {motifs.map((one) => (
                <option key={one.id} value={one.id as string}>
                  {one.name || t('Untitled motif')}
                </option>
              ))}
            </select>
          </>
        ) : null}

        {kind === 'motif' && motif ? (
          <>
            <input
              className="detail-title"
              aria-label={t('Motif name')}
              value={motif.name}
              onChange={(event) => onUpdate((current) => updateMotif(current, motif.id, { name: event.target.value }))}
            />
            <label className="field">
              <span>{t('What recurs')}</span>
              <textarea
                aria-label={t('Motif description')}
                rows={2}
                placeholder={t('The image, the object, the phrase, the sound')}
                value={motif.description}
                onChange={(event) =>
                  onUpdate((current) => updateMotif(current, motif.id, { description: event.target.value }))
                }
              />
            </label>
            {/* A motif's own field, for the same reason. */}
            <label className="field">
              <span>{t('What kind of thing')}</span>
              <select
                aria-label={t('Motif type')}
                value={motif.motifType}
                onChange={(event) =>
                  onUpdate((current) =>
                    updateMotif(current, motif.id, { motifType: event.target.value as MotifType }),
                  )
                }
              >
                {MOTIF_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </label>
            <StateRow
              state={motif.state}
              onChange={(state) => onUpdate((current) => updateMotif(current, motif.id, { state }))}
            />

            <h3>{t('Themes it belongs to')}</h3>
            <ul className="thematic-related">
              {themesOfMotif(file, motif.id).map((one) => (
                <li key={one.id}>
                  <span>{one.name}</span>
                  <button
                    type="button"
                    className="ghost small"
                    onClick={() => onUpdate((current) => unrelateMotifFromTheme(current, one.id, motif.id))}
                  >
                    {t('Unlink')}
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : null}

        {ownerId ? (
          <>
            <h3>
              {t('Where it appears ({total})', { total: count.total })}
              {count.orphans > 0 ? <span className="thematic-lost">{tr('· {orphans} lost', { orphans: count.orphans })}</span> : null}
            </h3>
            <p className="muted small">
              {t('In story order, read off the writing every time — reorder the scenes and this follows.')}
            </p>
            <ul className="thematic-occurrences">
              {occurrences.map((one) => (
                <li key={one.link.id} className={one.resolved ? '' : 'gone'}>
                  <span className="thematic-where">{one.where}</span>
                  <span className="thematic-text">{one.text || one.link.quote || '—'}</span>
                  <input
                    aria-label={t('What this moment does')}
                    placeholder={t('What it contributes')}
                    value={one.link.note}
                    onChange={(event) =>
                      onUpdate((current) => noteOccurrence(current, one.link.id, event.target.value))
                    }
                  />
                  {onGoTo && one.resolved ? (
                    <button type="button" className="ghost small" onClick={() => onGoTo(one.link.beatId)}>
                      {t('Go to it')}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="ghost small"
                    title={t('Untag — the writing is untouched')}
                    onClick={() => onUpdate((current) => untagPassage(current, one.link.id))}
                  >
                    {t('Untag')}
                  </button>
                </li>
              ))}
            </ul>
            {occurrences.length === 0 ? (
              <p className="muted">
                {tr('Nowhere yet. Right-click a passage in the writing and choose <0>Tag a theme or a motif…</0>.', { 0: (s) => <em>{s}</em> })}
              </p>
            ) : null}
          </>
        ) : (
          <p className="muted empty">
            {kind === 'theme' ? t('Name a theme to work on it.') : t('Name a motif to work on it.')}
          </p>
        )}
      </section>
    </div>
  );
}

/** The state, shared by both kinds — the one field that is. */
function StateRow({
  state,
  onChange,
}: {
  state: ThematicState;
  onChange(state: ThematicState): void;
}) {
  return (
    <div className="thematic-state">
      <label className="field">
        <span>{t('How it is going')}</span>
        <select aria-label={t('State')} value={state} onChange={(event) => onChange(event.target.value as ThematicState)}>
          {THEMATIC_STATES.map((one) => (
            <option key={one} value={one}>
              {t(STATE_WORDS[one])}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

/**
 * A theme or a motif on the list, with the × on it (addendum 24 §5d).
 *
 * The delete used to sit in the detail beside *How it is going*, where Ken did
 * not find it — a delete belongs on **the row of the thing it deletes**, which
 * is where he has asked for it on a story, an episode and the cast. There is
 * one of them rather than two, because two controls for one act on one screen
 * is two answers to *how do I get rid of this*.
 *
 * §3 asks that removal be confirmed and that what goes with it be clear. What
 * goes is the taggings, and they are **kept** rather than cut, which is what
 * lets restoring give back what was there — so the sentence is the graveyard's
 * own rather than this screen's.
 */
function ThematicRow({
  file,
  kind,
  id,
  name,
  chosen,
  onChoose,
  onDelete,
}: {
  file: ProjectFile;
  kind: ThematicKind;
  id: string;
  name: string;
  chosen: boolean;
  onChoose(): void;
  onDelete(): void;
}) {
  const [asking, setAsking] = useState(false);
  const met = countOf(file, kind, id);
  return (
    <li>
      <div className="item-row">
        <button type="button" className={chosen ? 'item selected' : 'item'} onClick={onChoose}>
          <span className="item-title">{name || 'Untitled'}</span>
          {/* A fact, with no opinion about whether it is enough. */}
          <span className="muted count">{met.total}</span>
          {met.orphans > 0 ? <span className="thematic-lost">{tr('{orphans} lost', { orphans: met.orphans })}</span> : null}
        </button>
        <button
          type="button"
          className="ghost small danger item-x"
          aria-label={t('Delete {name}', { name: name || t('Untitled') })}
          title={t('Delete {name}', { name: name || t('Untitled') })}
          onClick={() => setAsking(true)}
        >
          ×
        </button>
      </div>
      {asking ? (
        <div className="row-ask">
          <span className="muted small">{describeDeleting(file, { kind, id })}</span>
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
