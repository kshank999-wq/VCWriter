import { useState } from 'react';
import {
  adaptationOf,
  bringMaterialOver,
  followRename,
  followSceneMoves,
  keepSceneOrder,
  keepScreenplayName,
  keepScreenplayVersion,
  linkedScreenplayScenes,
  materialChanges,
  renameOffers,
  sceneMoveOffer,
  setScreenplayVersion,
  skipMaterial,
  unlinkChange,
  updateFromNovel,
  type PassageChange,
  type ProjectFile,
} from '@vcwriter/domain';
import { t, useLanguage } from '../i18n';

/**
 * **Changes** on the Adaptation page (the adaptation spec, Phase 4): what
 * happened in the novel since it was sent, and what the writer wants done.
 * The screenplay never updates itself. Every choice here is one undoable step.
 */
export function ChangesPanel({
  file,
  adaptationId,
  changes,
  onUpdate,
  onShow,
  onClose,
}: {
  file: ProjectFile;
  adaptationId: string;
  changes: PassageChange[];
  onUpdate(mutate: (current: ProjectFile) => ProjectFile): void;
  onShow(novelElementId: string, screenplayElementId: string | null): void;
  onClose(): void;
}) {
  useLanguage();
  const adaptation = adaptationOf(file, adaptationId);
  const [asking, setAsking] = useState<string | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [overwrite, setOverwrite] = useState<Set<string>>(new Set());
  if (!adaptation) return null;
  const changed = changes.filter((one) => one.kind === 'changed');
  const removed = changes.filter((one) => one.kind === 'source_removed');
  const move = sceneMoveOffer(file, adaptation);
  const renames = renameOffers(file, adaptation);
  const material = materialChanges(file, adaptation);
  const scenes = linkedScreenplayScenes(adaptation);
  const nothing = changes.length === 0 && !move && renames.length === 0 && material.length === 0;
  const clip = (text: string, size = 220) => (text.length > size ? `${text.slice(0, size)}…` : text);

  return (
    <aside className="il-panel ch-panel" aria-label={t('Changes')}>
      <header className="il-head">
        <h3>{t('Changes')}</h3>
        <span className="muted small">{t('The screenplay never updates itself: you choose.')}</span>
        <button type="button" className="ghost small" onClick={onClose} aria-label={t('Close')}>
          ✕
        </button>
      </header>

      {nothing ? <p className="muted small">{t('Nothing has changed in the novel since it was sent.')}</p> : null}

      {changed.length > 0 ? (
        <section className="ch-section">
          <h4>{t('Changed in the novel ({count})', { count: changed.length })}</h4>
          <ul className="il-list">
            {changed.map((change) => (
              <li key={change.key} className="ch-item">
                <div className="ch-compare">
                  <div>
                    <span className="ch-tag">{t('As sent')}</span>
                    <p className="ch-old">{clip(change.oldText)}</p>
                  </div>
                  <div>
                    <span className="ch-tag">{t('In the novel now')}</span>
                    <p className="ch-new">{clip(change.newText)}</p>
                  </div>
                  {change.screenplayEdited ? (
                    <div>
                      <span className="ch-tag ch-warn">{t('Your screenplay line (edited there)')}</span>
                      <p>{clip(change.screenplayText)}</p>
                    </div>
                  ) : null}
                </div>
                {asking === change.key ? (
                  <p className="ch-ask" role="alert">
                    {t('You edited this line in the screenplay. Replace your version with the novel’s new words?')}
                    <button type="button" className="primary small" onClick={() => { onUpdate((current) => updateFromNovel(current, adaptationId, change.key, { overwrite: true })); setAsking(null); }}>
                      {t('Use the novel’s words')}
                    </button>
                    <button type="button" className="ghost small" onClick={() => setAsking(null)}>
                      {t('Cancel')}
                    </button>
                  </p>
                ) : (
                  <span className="ch-acts">
                    <button
                      type="button"
                      className="primary small"
                      onClick={() => (change.screenplayEdited ? setAsking(change.key) : onUpdate((current) => updateFromNovel(current, adaptationId, change.key)))}
                    >
                      {t('Update')}
                    </button>
                    <button type="button" className="ghost small" onClick={() => onUpdate((current) => keepScreenplayVersion(current, adaptationId, change.key))}>
                      {t('Keep mine')}
                    </button>
                    <button type="button" className="ghost small" onClick={() => onUpdate((current) => unlinkChange(current, adaptationId, change.key))}>
                      {t('Unlink')}
                    </button>
                    <button type="button" className="ghost small" onClick={() => onShow(change.novelElementId, change.links[change.links.length - 1]!.screenplayElementId)}>
                      {t('Show')}
                    </button>
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {removed.length > 0 ? (
        <section className="ch-section">
          <h4>{t('Source removed ({count})', { count: removed.length })}</h4>
          <p className="muted small">{t('These passages were deleted from the novel. The screenplay keeps its lines.')}</p>
          <ul className="il-list">
            {removed.map((change) => (
              <li key={change.key} className="ch-item">
                <p>{clip(change.screenplayText)}</p>
                <span className="ch-acts">
                  <button type="button" className="ghost small" onClick={() => onUpdate((current) => unlinkChange(current, adaptationId, change.key))}>
                    {t('Unlink')}
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {move ? (
        <section className="ch-section">
          <h4>{t('Scenes moved in the novel')}</h4>
          <p className="muted small">{t('The links are kept. Move the matching screenplay scenes into the novel’s order too? Scenes that are only in the screenplay stay where they are.')}</p>
          <span className="ch-acts">
            <button type="button" className="primary small" onClick={() => onUpdate((current) => followSceneMoves(current, adaptationId))}>
              {t('Move them to match')}
            </button>
            <button type="button" className="ghost small" onClick={() => onUpdate((current) => keepSceneOrder(current, adaptationId))}>
              {t('Keep the screenplay’s order')}
            </button>
          </span>
        </section>
      ) : null}

      {renames.length > 0 ? (
        <section className="ch-section">
          <h4>{t('Renamed in the novel')}</h4>
          <ul className="il-list">
            {renames.map((offer) => (
              <li key={offer.novelCharacterId} className="ch-item">
                <p>{t('{from} is {to} in the novel now.', { from: offer.from, to: offer.to })}</p>
                <span className="ch-acts">
                  <button type="button" className="primary small" onClick={() => onUpdate((current) => followRename(current, adaptationId, offer.novelCharacterId))}>
                    {t('Rename to {name}', { name: offer.to })}
                  </button>
                  <button type="button" className="ghost small" onClick={() => onUpdate((current) => keepScreenplayName(current, adaptationId, offer.novelCharacterId))}>
                    {t('Keep {name}', { name: offer.from })}
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {material.length > 0 ? (
        <section className="ch-section">
          <h4>{t('Outliner, Research and Sculptor: {count} new or changed', { count: material.length })}</h4>
          <ul className="il-list">
            {material.map((one) => (
              <li key={one.key} className="ch-item">
                <label className="ch-pick">
                  <input
                    type="checkbox"
                    checked={picked.has(one.key)}
                    onChange={(event) => {
                      const next = new Set(picked);
                      if (event.target.checked) next.add(one.key);
                      else next.delete(one.key);
                      setPicked(next);
                    }}
                  />
                  <strong>{one.key === 'outliner' ? t('The Outliner and the Sculptor') : one.title}</strong>
                  <span className="muted small"> · {one.kind === 'new' ? t('New') : t('Changed')}</span>
                </label>
                {one.both ? (
                  <div className="ch-compare">
                    <div>
                      <span className="ch-tag">{t('In the novel now')}</span>
                      <p>{clip(one.novelSummary)}</p>
                    </div>
                    <div>
                      <span className="ch-tag ch-warn">{t('In the screenplay (edited there)')}</span>
                      <p>{clip(one.screenplaySummary)}</p>
                    </div>
                    <label className="ch-pick">
                      <input
                        type="checkbox"
                        checked={overwrite.has(one.key)}
                        onChange={(event) => {
                          const next = new Set(overwrite);
                          if (event.target.checked) next.add(one.key);
                          else next.delete(one.key);
                          setOverwrite(next);
                        }}
                      />
                      {t('Replace the screenplay’s version with the novel’s')}
                    </label>
                  </div>
                ) : one.novelSummary ? (
                  <p className="muted small">{clip(one.novelSummary, 140)}</p>
                ) : null}
              </li>
            ))}
          </ul>
          <span className="ch-acts">
            <button
              type="button"
              className="primary small"
              disabled={picked.size === 0}
              onClick={() => {
                onUpdate((current) => bringMaterialOver(current, adaptationId, [...picked], [...overwrite]));
                setPicked(new Set());
                setOverwrite(new Set());
              }}
            >
              {t('Bring over the ticked ones')}
            </button>
            <button
              type="button"
              className="ghost small"
              disabled={picked.size === 0}
              onClick={() => {
                onUpdate((current) => skipMaterial(current, adaptationId, [...picked]));
                setPicked(new Set());
              }}
            >
              {t('Not these')}
            </button>
          </span>
        </section>
      ) : null}

      {scenes.length > 0 ? (
        <section className="ch-section">
          <h4>{t('Screenplay version')}</h4>
          <p className="muted small">{t('Mark a scene that tells it differently. It keeps its link to the novel, so Alt-click still finds its source, but raises no change flags. Take the mark off to see what changed meanwhile.')}</p>
          <ul className="il-list">
            {scenes.map((scene) => (
              <li key={scene.unitId}>
                <label className="ch-pick">
                  <input type="checkbox" checked={scene.version} onChange={(event) => onUpdate((current) => setScreenplayVersion(current, adaptationId, scene.unitId, event.target.checked))} />
                  {scene.title}
                </label>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </aside>
  );
}
