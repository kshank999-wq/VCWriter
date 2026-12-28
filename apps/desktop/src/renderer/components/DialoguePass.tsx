import { useMemo, useState } from 'react';
import {
  acceptConfident,
  acceptLine,
  adaptationOf,
  addSceneHeading,
  correctSpeaker,
  detectDialogue,
  finishPass,
  rejectLine,
  setDialogueStyle,
  setNarrator,
  setSuggestParentheticals,
  suggestedHeading,
  formatSceneHeading,
  parseSceneHeading,
  type SceneHeading,
  todaysWriting,
  unitsInStoryOrder,
  type DetectedLine,
  type DialogueStyle,
  type ProjectFile,
  type SpeakerReason,
} from '@vcwriter/domain';
import { N_, t, useLanguage } from '../i18n';
import { HeadingFields } from './HeadingFields';

/**
 * **The dialogue pass** (the adaptation spec, Phase 3): the dialogue the app
 * recognised, each line with its guessed speaker, Confident or Check. Nothing
 * is in the screenplay until the writer accepts it, one line at a time or every
 * Confident line in a chapter at once (one step to undo). Runs offline, by
 * rules.
 */

const REASONS: Record<SpeakerReason, string> = {
  tagged: N_('Named in the speech tag'),
  continued: N_('Same speaker, carried on'),
  named_nearby: N_('Named beside the line, no speech verb'),
  pronoun: N_('“He said” or “she said”: suggested from who is in the scene'),
  alternating: N_('Untagged: suggested by alternating turns'),
  corrected: N_('Your choice'),
  unknown: N_('No speaker found'),
};

const STYLES: { id: DialogueStyle; name: string }[] = [
  { id: 'double', name: N_('Double quotes') },
  { id: 'single', name: N_('Single quotes') },
  { id: 'dash', name: N_('Opening dashes') },
];

export function DialoguePass({
  file,
  adaptationId,
  onUpdate,
  onShow,
}: {
  file: ProjectFile;
  adaptationId: string;
  onUpdate(mutate: (current: ProjectFile) => ProjectFile): void;
  onShow(elementId: string): void;
}) {
  useLanguage();
  const adaptation = adaptationOf(file, adaptationId)!;
  const today = useMemo(() => todaysWriting(file, adaptation), [file, adaptation]);
  const units = unitsInStoryOrder(file);
  const [scope, setScope] = useState<'today' | 'chapter'>(today ? 'today' : 'chapter');
  const [chapterId, setChapterId] = useState<string>((units[0]?.id as string) ?? '');
  const [heading, setHeading] = useState<{ unitId: string; heading: SceneHeading } | null>(null);

  const lines = useMemo(() => {
    if (scope === 'today' && today) {
      const ids = new Set(today);
      const unitIds = [...new Set(file.beats.filter((beat) => beat.manuscript.elements.some((one) => ids.has(one.id as string))).map((beat) => beat.unitId as string))];
      return detectDialogue(file, adaptation, { unitIds, elementIds: ids });
    }
    return chapterId ? detectDialogue(file, adaptation, { unitIds: [chapterId] }) : [];
  }, [file, adaptation, scope, today, chapterId]);

  const people = file.characters.filter((one) => !one.deletedAt);
  const paragraphText = (elementId: string) => {
    for (const beat of file.beats) {
      const found = beat.manuscript.elements.find((one) => (one.id as string) === elementId);
      if (found) return found.text;
    }
    return '';
  };
  const byChapter = units
    .map((unit) => ({ unit, lines: lines.filter((line) => line.unitId === unit.id) }))
    .filter((group) => group.lines.length > 0 || (scope === 'chapter' && group.unit.id === chapterId));

  const shown = (line: DetectedLine) => {
    const text = paragraphText(line.elementId);
    const before = text.slice(Math.max(0, line.start - 60), line.start);
    const after = text.slice(line.end, line.end + 80);
    return (
      <>
        {line.start > 60 ? '…' : ''}
        {before}
        <mark>{text.slice(line.start, line.end)}</mark>
        {after}
        {line.end + 80 < text.length ? '…' : ''}
      </>
    );
  };

  return (
    <div className="dp">
      <div className="dp-bar">
        <span className="chip-group" role="group" aria-label={t('Which passages')}>
          <button type="button" className={scope === 'today' ? 'chip on' : 'chip'} aria-pressed={scope === 'today'} disabled={!today} onClick={() => setScope('today')} title={today ? undefined : t('After your first pass, this shows what you wrote or changed since.')}>
            {today ? t('Today’s writing ({count})', { count: today.length }) : t('Today’s writing')}
          </button>
          <button type="button" className={scope === 'chapter' ? 'chip on' : 'chip'} aria-pressed={scope === 'chapter'} onClick={() => setScope('chapter')}>
            {t('A chapter')}
          </button>
        </span>
        {scope === 'chapter' ? (
          <select aria-label={t('Chapter')} value={chapterId} onChange={(event) => setChapterId(event.target.value)}>
            {units.map((unit, index) => (
              <option key={unit.id} value={unit.id}>
                {unit.title.trim() || t('Chapter {number}', { number: index + 1 })}
              </option>
            ))}
          </select>
        ) : null}
        <select aria-label={t('Dialogue style')} value={adaptation.dialogueStyle} onChange={(event) => onUpdate((current) => setDialogueStyle(current, adaptationId, event.target.value as DialogueStyle))}>
          {STYLES.map((one) => (
            <option key={one.id} value={one.id}>
              {t(one.name)}
            </option>
          ))}
        </select>
        <select aria-label={t('Narrator')} title={t('In a first-person novel, who “I” is: “I said” then names them.')} value={adaptation.narratorId ?? ''} onChange={(event) => onUpdate((current) => setNarrator(current, adaptationId, event.target.value || null))}>
          <option value="">{t('No narrator (“I said”)')}</option>
          {people.map((one) => (
            <option key={one.id} value={one.id}>
              {t('Narrator: {name}', { name: one.name })}
            </option>
          ))}
        </select>
        <label className="adapt-toggle" title={t('Off by default: too many parentheticals read badly.')}>
          <input type="checkbox" checked={adaptation.suggestParentheticals} onChange={(event) => onUpdate((current) => setSuggestParentheticals(current, adaptationId, event.target.checked))} />{' '}
          {t('Parenthetical from the tag (said quietly)')}
        </label>
        <span className="adapt-gap" />
        <button type="button" className="ghost small" onClick={() => onUpdate((current) => finishPass(current, adaptationId))} title={t('What is there now is what the next Today’s writing is measured from.')}>
          {t('Finish this pass')}
        </button>
      </div>
      {scope === 'today' && today && today.length === 0 ? <p className="muted small">{t('Nothing written or changed since your last pass.')}</p> : null}
      {byChapter.map(({ unit, lines: mine }) => {
        const confident = mine.filter((line) => line.confidence === 'confident' && line.speakerId);
        const suggestion = suggestedHeading(file, unit.id as string);
        const parts: SceneHeading = heading?.unitId === unit.id ? heading.heading : suggestion ? parseSceneHeading(suggestion.text) : { setting: 'INT.', place: '', time: 'DAY' };
        const hasScene = adaptation.sceneLinks.some((one) => one.novelUnitId === unit.id);
        return (
          <section key={unit.id} className="dp-chapter">
            <header className="dp-chapter-head">
              <strong>{unit.title || t('Untitled chapter')}</strong>
              <span className="muted small">{t('{count} lines found, {confident} Confident', { count: mine.length, confident: confident.length })}</span>
              <button type="button" className="primary small" disabled={confident.length === 0} onClick={() => onUpdate((current) => acceptConfident(current, adaptationId, confident))}>
                {t('Accept all Confident ({count})', { count: confident.length })}
              </button>
            </header>
            {!hasScene ? (
              <form
                className="dp-heading"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (!parts.place.trim()) return;
                  onUpdate((current) => addSceneHeading(current, adaptationId, unit.id as string, formatSceneHeading(parts)));
                  setHeading(null);
                }}
              >
                <span className="muted small">{suggestion ? t('Scene heading, from {place} on file:', { place: suggestion.place }) : t('Scene heading:')}</span>
                <HeadingFields value={parts} onChange={(next) => setHeading({ unitId: unit.id as string, heading: next })} />
                <button type="submit" className="ghost small" disabled={!parts.place.trim()}>
                  {t('Add heading')}
                </button>
              </form>
            ) : null}
            <ul className="dp-lines">
              {mine.map((line) => (
                <li key={line.key} className={`dp-line dp-${line.confidence}`}>
                  <p className="dp-text">{shown(line)}</p>
                  <span className="dp-acts">
                    <span className={`dp-badge dp-${line.confidence}`}>{line.confidence === 'confident' ? t('Confident') : t('Check')}</span>
                    <select
                      aria-label={t('Who is speaking')}
                      value={line.speakerId ?? ''}
                      onChange={(event) => event.target.value && onUpdate((current) => correctSpeaker(current, adaptationId, line.key, event.target.value))}
                    >
                      <option value="">{t('Choose…')}</option>
                      {people.map((one) => (
                        <option key={one.id} value={one.id}>
                          {one.name}
                        </option>
                      ))}
                    </select>
                    <span className="muted small">{t(REASONS[line.reason])}</span>
                    <button type="button" className="primary small" disabled={!line.speakerId} onClick={() => onUpdate((current) => acceptLine(current, adaptationId, line))}>
                      {t('Accept')}
                    </button>
                    <button type="button" className="ghost small" onClick={() => onUpdate((current) => rejectLine(current, adaptationId, line.key))}>
                      {t('Not dialogue')}
                    </button>
                    <button type="button" className="ghost small" onClick={() => onShow(line.elementId)}>
                      {t('Show')}
                    </button>
                  </span>
                </li>
              ))}
            </ul>
            {mine.length === 0 ? <p className="muted small">{t('No dialogue left to accept here.')}</p> : null}
          </section>
        );
      })}
    </div>
  );
}
