import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  PART_LABEL,
  acceptAiSuggestion,
  adaptationOf,
  chargeForRun,
  creditsLabel,
  keepSuggestions,
  markAiSuggestion,
  MAX_RUN_WORDS,
  openSuggestions,
  paragraphsForReading,
  setAiOn,
  unitsInStoryOrder,
  wordsInParagraphs,
  type AiPart,
  type AiSuggestion,
  type ProjectFile,
} from '@vcwriter/domain';
import { N_, t, useLanguage } from '../i18n';
import { openEditCredits } from '../help-links';

/**
 * **AI labels** (the adaptation spec, Phase 5). Optional, and off until the
 * writer turns it on for this project. A chapter's paragraphs that are not yet
 * handled are read on vc-writer.com and come back as labels to approve —
 * description, action, thought, backstory, setting, a character's
 * introduction. **It never writes**: every suggestion is the writer's own
 * words, quoted exactly, and a quote that is not is dropped. Each reading uses
 * edit credits, apart from the subscription (from Ken).
 */

const PART_NAMES: Record<AiPart, string> = {
  description: N_('Description'),
  action: N_('Action'),
  thought: N_('Thought'),
  backstory: N_('Backstory'),
  setting: N_('Setting'),
  introduction: N_('Introduction'),
};
const LABEL_NAMES: Record<string, string> = {
  description: N_('Description'),
  thought: N_('Thought'),
  scene_heading: N_('Scene heading'),
};

/** A chapter's paragraphs in readings no longer than one run takes. */
const inRuns = (paragraphs: { id: string; text: string }[]) => {
  const runs: { id: string; text: string }[][] = [];
  let run: { id: string; text: string }[] = [];
  let words = 0;
  for (const one of paragraphs) {
    const count = wordsInParagraphs([one]);
    if (run.length > 0 && words + count > MAX_RUN_WORDS) {
      runs.push(run);
      run = [];
      words = 0;
    }
    run.push(one);
    words += count;
  }
  if (run.length > 0) runs.push(run);
  return runs;
};

export function AiLabels({
  file,
  adaptationId,
  onUpdate,
  onShow,
  onHeading,
}: {
  file: ProjectFile;
  adaptationId: string;
  onUpdate(mutate: (current: ProjectFile) => ProjectFile): void;
  onShow(elementId: string): void;
  /** A setting becomes a scene heading through the heading builder. */
  onHeading(selection: { elementId: string; start: number; end: number; text: string }): void;
}) {
  useLanguage();
  const adaptation = adaptationOf(file, adaptationId)!;
  const units = unitsInStoryOrder(file);
  const [chapterId, setChapterId] = useState<string>((units[0]?.id as string) ?? '');
  const [balance, setBalance] = useState<number | null>(null);
  const [say, setSay] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const bridge = window.vcwriter;

  const paragraphs = useMemo(() => (chapterId ? paragraphsForReading(file, adaptation, chapterId) : []), [file, adaptation, chapterId]);
  const runs = useMemo(() => inRuns(paragraphs), [paragraphs]);
  const cost = runs.reduce((sum, run) => sum + chargeForRun(wordsInParagraphs(run)), 0);
  const words = wordsInParagraphs(paragraphs);
  const open = openSuggestions(file, adaptation, chapterId || undefined);

  const refresh = useCallback(() => {
    void bridge?.editCredits?.().then((result) => setBalance(result.ok && result.data ? result.data.balance : null));
  }, [bridge]);
  useEffect(() => {
    if (adaptation.aiOn) refresh();
  }, [adaptation.aiOn, refresh]);

  if (!adaptation.aiOn) {
    return (
      <div className="dp ai-labels">
        <p>{t('AI labels are optional. Turned on, the paragraphs of a chapter you ask about are read by Anthropic’s model on vc-writer.com, and come back as labels for you to approve: description, action, thought, backstory, setting, a character’s introduction.')}</p>
        <p className="muted small">{t('It never writes or rewrites: every suggestion is your own words, quoted exactly. Each reading uses edit credits, which are separate from the subscription. With this off, none of your writing leaves the computer.')}</p>
        <button type="button" className="primary" onClick={() => onUpdate((current) => setAiOn(current, adaptationId, true))}>
          {t('Turn on AI labels for this project')}
        </button>
      </div>
    );
  }

  const read = async () => {
    if (!bridge?.adaptationParts) {
      setSay(t('AI labels need the desktop app or the website, signed in.'));
      return;
    }
    setBusy(true);
    setSay(null);
    const characters = file.characters.filter((one) => !one.deletedAt).map((one) => one.name);
    let dropped = 0;
    let found = 0;
    for (const run of runs) {
      const result = await bridge.adaptationParts({ paragraphs: run, characters });
      if (!result.ok || !result.data) {
        setSay(result.error ?? t('The AI reading failed.'));
        break;
      }
      const answer = result.data;
      setBalance(answer.balance);
      found += answer.suggestions.length;
      onUpdate((current) => {
        const kept = keepSuggestions(current, adaptationId, answer.suggestions);
        dropped += kept.dropped + answer.dropped;
        return kept.file;
      });
    }
    setBusy(false);
    setSay((current) => current ?? t('{count} suggestions to look at.', { count: found }) + (dropped > 0 ? ` ${t('{count} that did not quote your words exactly were left out.', { count: dropped })}` : ''));
  };

  const accept = (one: AiSuggestion) => {
    if (PART_LABEL[one.part] === 'scene_heading') {
      onHeading({ elementId: one.elementId, start: one.start, end: one.end, text: one.quote });
      onUpdate((current) => markAiSuggestion(current, adaptationId, one.id, 'accepted'));
      return;
    }
    onUpdate((current) => acceptAiSuggestion(current, adaptationId, one.id));
  };

  return (
    <div className="dp ai-labels">
      <div className="dp-bar">
        <select aria-label={t('Chapter')} value={chapterId} onChange={(event) => setChapterId(event.target.value)}>
          {units.map((unit, index) => (
            <option key={unit.id} value={unit.id}>
              {unit.title.trim() || t('Chapter {number}', { number: index + 1 })}
            </option>
          ))}
        </select>
        <span className="muted small">
          {t('{words} words not yet handled · {credits} credits', { words: words.toLocaleString(), credits: creditsLabel(cost) })}
          {balance !== null ? ` · ${t('balance {credits} credits', { credits: creditsLabel(balance) })}` : ''}
        </span>
        <button type="button" className="primary small" disabled={busy || paragraphs.length === 0} onClick={() => void read()}>
          {busy ? t('Reading…') : t('Read this chapter for {credits} credits', { credits: creditsLabel(cost) })}
        </button>
        <button type="button" className="ghost small" onClick={() => { openEditCredits(); setTimeout(refresh, 60_000); }}>
          {t('Buy edit credits…')}
        </button>
        <span className="adapt-gap" />
        <button type="button" className="ghost small" onClick={() => onUpdate((current) => setAiOn(current, adaptationId, false))}>
          {t('Turn off')}
        </button>
      </div>
      <p className="muted small">{t('Sent to Anthropic: only this chapter’s paragraphs not yet sent or skipped, and your characters’ names.')}</p>
      {say ? <p className="tp-say" role="status">{say}</p> : null}
      {open.length === 0 ? <p className="muted small">{t('No suggestions waiting in this chapter.')}</p> : null}
      <ul className="dp-lines">
        {open.map((one) => {
          const text = file.beats.flatMap((beat) => beat.manuscript.elements).find((element) => (element.id as string) === one.elementId)?.text ?? '';
          return (
            <li key={one.id} className="dp-line ai-line">
              <p className="dp-text">
                {one.start > 60 ? '…' : ''}
                {text.slice(Math.max(0, one.start - 60), one.start)}
                <mark className={`hl hl-${PART_LABEL[one.part]}`}>{one.quote}</mark>
                {text.slice(one.end, one.end + 60)}
                {one.end + 60 < text.length ? '…' : ''}
              </p>
              <span className="dp-acts">
                <span className="dp-badge dp-check">{t(PART_NAMES[one.part])}</span>
                {one.character ? <span className="muted small">{one.character}</span> : null}
                <span className="muted small">{t('Sends as {label}', { label: t(LABEL_NAMES[PART_LABEL[one.part]] ?? '') })}</span>
                <button type="button" className="primary small" onClick={() => accept(one)}>
                  {t('Accept')}
                </button>
                <button type="button" className="ghost small" onClick={() => onUpdate((current) => markAiSuggestion(current, adaptationId, one.id, 'rejected'))}>
                  {t('Not this')}
                </button>
                <button type="button" className="ghost small" onClick={() => onShow(one.elementId)}>
                  {t('Show')}
                </button>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
