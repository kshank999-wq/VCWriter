import { tr } from '../i18n/rich';
import { t } from '../i18n';
import { useState } from 'react';
import {
  COMMANDMENTS,
  COMMANDMENT_ASKS,
  COMMANDMENT_NAMES,
  actCommandments,
  answeredCount,
  setActCommandments,
  setStoryCommandments,
  storyGridOf,
  type Commandment,
  type Commandments,
  type ProjectFile,
} from '@vcwriter/domain';

/**
 * The five commandments (addendum 04 §4), at the two scales above the scene:
 * the whole story, and each act or region. A scene's five are five columns of
 * the grid below, where they can be read down instead of one at a time.
 *
 * **Nothing derives them.** A story's inciting incident is a judgement, not a
 * measurement, so every box here is the writer's own and starts empty. What
 * the tool contributes is the question, asked in the same five words at every
 * scale, and a shape dense enough that an empty column is visible without
 * anybody counting.
 *
 * The progressive complication is the turn the Final Editor's grid has always
 * asked for. It is the same field, shown here under the name the method uses,
 * so filling it in either place fills it in both.
 */

type Scale = 'story' | 'acts';

interface CommandmentsSectionProps {
  file: ProjectFile;
  onUpdate(mutate: (current: ProjectFile) => ProjectFile): void;
}

export function CommandmentsSection({ file, onUpdate }: CommandmentsSectionProps) {
  const [scale, setScale] = useState<Scale>('story');
  const story = storyGridOf(file).story;
  const acts = actCommandments(file);

  return (
    <section className="grid-commandments">
      <h3>
        {t('The five commandments')}
        <span className="muted small grid-count">
          {tr('{answeredCount} of 5 for the story', { answeredCount: answeredCount(story) })}
        </span>
      </h3>
      <p className="muted small commandments-note">
        {t('The same five questions at every scale. Nothing fills them in — a story’s inciting incident is a judgement, not a measurement — and an empty column is the finding.')}
      </p>

      <div className="scale-switch" role="tablist" aria-label={t('At what scale')}>
        <ScaleTab name={t('The story')} value="story" scale={scale} onPick={setScale} />
        <ScaleTab
          name={t('Each act ({acts})', { acts: acts.length })}
          value="acts"
          scale={scale}
          onPick={setScale}
          disabled={acts.length === 0}
        />
      </div>

      {scale === 'story' ? (
        <div className="commandment-form">
          {COMMANDMENTS.map((which) => (
            <label key={which} className="field-row">
              <span>{t(COMMANDMENT_NAMES[which])}</span>
              <div className="field-input">
                <input
                  aria-label={t('{which}, for the story', { which: t(COMMANDMENT_NAMES[which]) })}
                  placeholder={t(COMMANDMENT_ASKS[which])}
                  value={story[which]}
                  onChange={(event) =>
                    onUpdate((current) => setStoryCommandments(current, { [which]: event.target.value }))
                  }
                />
              </div>
            </label>
          ))}
        </div>
      ) : null}

      {scale === 'acts' ? (
        acts.length === 0 ? (
          <p className="muted small">
            {t('Mark where the acts break and each one can be asked the same five questions.')}
          </p>
        ) : (
          <CommandmentTable
            heading={t('Act')}
            rows={acts.map((act) => ({
              key: act.markerId as string,
              label: act.label,
              under: `scenes ${act.from}–${act.to}`,
              commandments: act.commandments,
              set: (which, text) =>
                onUpdate((current) => setActCommandments(current, act.markerId, { [which]: text })),
            }))}
          />
        )
      ) : null}

    </section>
  );
}

function ScaleTab({
  name,
  value,
  scale,
  onPick,
  disabled,
}: {
  name: string;
  value: Scale;
  scale: Scale;
  onPick(next: Scale): void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={scale === value}
      disabled={disabled ?? false}
      className={scale === value ? 'scale selected' : 'scale'}
      onClick={() => onPick(value)}
    >
      {name}
    </button>
  );
}

interface CommandmentRow {
  key: string;
  label: string;
  /** Where it sits: the scenes an act encloses, or a scene's number and act. */
  under: string;
  commandments: Commandments;
  set(which: Commandment, text: string): void;
  onGo?(): void;
}

/**
 * One row per act or scene, five narrow columns across (§5).
 *
 * Read **down** a column rather than across a row: three scenes in a row with
 * no crisis is a thing you see, not a thing a rule has to announce.
 */
function CommandmentTable({ heading, rows }: { heading: string; rows: CommandmentRow[] }) {
  if (rows.length === 0) return <p className="muted small">{t('Nothing to ask yet.')}</p>;
  return (
    <div className="commandment-scroll">
      <table className="commandment-table">
        <thead>
          <tr>
            <th scope="col">{heading}</th>
            {COMMANDMENTS.map((which) => (
              <th key={which} scope="col" title={t(COMMANDMENT_ASKS[which])}>
                {t(COMMANDMENT_NAMES[which])}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key} className={answeredCount(row.commandments) === 0 ? 'commandment-empty' : undefined}>
              <th scope="row">
                {row.onGo ? (
                  <button type="button" className="link" onClick={row.onGo} title={t('Go to it')}>
                    {row.label}
                  </button>
                ) : (
                  row.label
                )}
                <span className="muted small under">{row.under}</span>
              </th>
              {COMMANDMENTS.map((which) => (
                <td key={which}>
                  <input
                    aria-label={`${t(COMMANDMENT_NAMES[which])}, ${row.label}`}
                    value={row.commandments[which]}
                    onChange={(event) => row.set(which, event.target.value)}
                  />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
