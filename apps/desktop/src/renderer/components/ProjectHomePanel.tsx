import { useMemo, useRef, useState } from 'react';
import {
  PROJECT_STATUSES,
  asDuration,
  clearPoster,
  describeGaps,
  oneSheet,
  projectHome,
  setPoster,
  setProjectDetails,
  statusName,
  setWritingLanguage,
  writingLanguageOf,
  WRITING_LANGUAGES,
  type WritingLanguage,
  type BeatId,
  type ProjectFile,
  type ProjectStatus,
} from '@vcwriter/domain';
import { PICTURE_ACCEPT, pictureRefusal } from '../read-picture';
import { t, useLanguage } from '../i18n';

/**
 * The project home (master spec §4, addendum 17).
 *
 * Two halves of one page. On the left, **what the writer has said about the
 * work** — the seven fields that have been in the schema since the beginning
 * and have never had anywhere to be typed. On the right, **what the document
 * says about itself**: every figure counted when the page is drawn, none of it
 * stored.
 *
 * The figures are deliberately not framed as targets. *Nineteen of forty
 * written* is a fact; *48% complete* with a bar creeping toward a goal is the
 * software having an opinion about somebody's morning.
 */
interface ProjectHomePanelProps {
  file: ProjectFile;
  onUpdate(mutate: (current: ProjectFile) => ProjectFile): void;
  /** Go back to the writing, at the beat the reading points to. */
  onGoToBeat?(beatId: BeatId): void;
  /** Go and look at the research nothing points at (§4's unresolved items). */
  onShowUnusedResearch?(): void;
  /** Go and look at the setups with no payoff. */
  onShowSetups?(): void;
  /** Print the one-sheet, and save it as a PDF (§4). */
  onPrintOneSheet?(): void;
  onExportOneSheet?(): void;
  /** True while a document is being made, so the buttons say so. */
  busy?: boolean;
  /** What went wrong, where something did. */
  message?: string | null;
}

/** Reads a chosen picture into a data URI and its own dimensions. */
const readPicture = (file: File): Promise<{ data: string; width: number; height: number }> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(t('Could not read the file.')));
    reader.onload = () => {
      const data = String(reader.result ?? '');
      const image = new Image();
      image.onload = () => resolve({ data, width: image.naturalWidth, height: image.naturalHeight });
      image.onerror = () => resolve({ data, width: 0, height: 0 });
      image.src = data;
    };
    reader.readAsDataURL(file);
  });

export function ProjectHomePanel({
  file,
  onUpdate,
  onGoToBeat,
  onShowUnusedResearch,
  onShowSetups,
  onPrintOneSheet,
  onExportOneSheet,
  busy = false,
  message = null,
}: ProjectHomePanelProps) {
  useLanguage();
  const home = useMemo(() => projectHome(file), [file]);
  const gaps = useMemo(() => describeGaps(file), [file]);
  const [dragging, setDragging] = useState(false);
  const [sending, setSending] = useState(false);
  const picker = useRef<HTMLInputElement>(null);

  const write = (patch: Parameters<typeof setProjectDetails>[1]) =>
    onUpdate((current) => setProjectDetails(current, patch));

  const takePoster = async (chosen: FileList | null) => {
    const one = chosen?.[0];
    if (!one || pictureRefusal(one)) return;
    try {
      const read = await readPicture(one);
      onUpdate((current) => setPoster(current, { name: one.name, ...read }).file);
    } catch {
      // A picture that will not read leaves the poster as it was.
    }
  };

  return (
    <div className="home">
      <section className="home-details">
        <div className="panel-header">
          <h3>{t('The project')}</h3>
          <span className="muted small">{t('Everything here is yours to write. Nothing reads it but the one-sheet.')}</span>
        </div>

        <label className="field">
          <span>{t('Title')}</span>
          <input
            aria-label={t('Project title')}
            value={home.details.title}
            onChange={(event) => write({ title: event.target.value })}
          />
        </label>

        <div className="home-pair">
          <label className="field">
            <span>{t('Author')}</span>
            <input
              aria-label={t('Author')}
              placeholder={t('Whose work this is')}
              value={home.details.author}
              onChange={(event) => write({ author: event.target.value })}
            />
          </label>
          <label className="field">
            <span>{t('Genre')}</span>
            <input
              aria-label={t('Genre')}
              placeholder={t('Thriller, memoir, textbook…')}
              value={home.details.genre}
              onChange={(event) => write({ genre: event.target.value })}
            />
          </label>
          <label className="field">
            <span>{t('Written in')}</span>
            <select
              aria-label={t('The language this project is written in')}
              value={writingLanguageOf(file)}
              onChange={(event) => onUpdate((current) => setWritingLanguage(current, event.target.value as WritingLanguage))}
            >
              {WRITING_LANGUAGES.map((one) => (
                <option key={one.id} value={one.id}>
                  {one.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="field">
          <span>{t('Logline')}</span>
          <textarea
            aria-label={t('Logline')}
            rows={2}
            placeholder={t('The whole story in a sentence')}
            value={home.details.logline}
            onChange={(event) => write({ logline: event.target.value })}
          />
        </label>

        <label className="field">
          <span>{t('Elevator pitch')}</span>
          <textarea
            aria-label={t('Elevator pitch')}
            rows={3}
            placeholder={t('What you would say in the time it takes to go up four floors')}
            value={home.details.elevatorPitch}
            onChange={(event) => write({ elevatorPitch: event.target.value })}
          />
        </label>

        <label className="field">
          <span>{t('Synopsis')}</span>
          <textarea
            aria-label={t('Synopsis')}
            rows={6}
            placeholder={t('What happens, in as much as somebody needs')}
            value={home.details.synopsis}
            onChange={(event) => write({ synopsis: event.target.value })}
          />
        </label>

        <label className="field">
          <span>{t('Notes')}</span>
          <textarea
            aria-label={t('Project notes')}
            rows={3}
            placeholder={t('Anything about the project rather than the story')}
            value={home.details.notes}
            onChange={(event) => write({ notes: event.target.value })}
          />
        </label>

        <label className="field">
          <span>{t('Status')}</span>
          <select
            aria-label={t('Project status')}
            value={home.details.status}
            onChange={(event) => write({ status: event.target.value as ProjectStatus })}
          >
            {PROJECT_STATUSES.map((one) => (
              <option key={one} value={one}>
                {t(statusName(one))}
              </option>
            ))}
          </select>
        </label>
        {/* Said plainly, because the control invites the opposite assumption. */}
        <p className="muted small">
          {t('Nothing in the application reads the status. It is here so you can say where you are, not so the software can decide what you may do.')}
        </p>
      </section>

      <section className="home-side">
        {/* ------------------------------------------------ the key art */}
        <div
          className={dragging ? 'home-poster over' : 'home-poster'}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            void takePoster(event.dataTransfer.files);
          }}
        >
          {home.poster ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={home.poster.data} alt={t('Key art for {title}', { title: home.details.title })} />
          ) : (
            <p className="muted small">{t('Drop key art here')}</p>
          )}
          <div className="home-poster-actions">
            <button type="button" className="ghost small" onClick={() => picker.current?.click()}>
              {home.poster ? t('Replace…') : t('Choose a picture…')}
            </button>
            {home.poster ? (
              <button
                type="button"
                className="ghost small"
                // Forgetting the poster is not deleting the picture (§4).
                title={t('The picture stays with the project')}
                onClick={() => onUpdate((current) => clearPoster(current))}
              >
                {t('Remove')}
              </button>
            ) : null}
            <input
              ref={picker}
              type="file"
              accept={PICTURE_ACCEPT}
              aria-label={t('Choose key art')}
              style={{ display: 'none' }}
              onChange={(event) => {
                void takePoster(event.target.files);
                event.target.value = '';
              }}
            />
          </div>
        </div>

        {/* ------------------------------------------------ where you are */}
        <div className="home-card">
          <h4>{t('Where you left off')}</h4>
          {home.where ? (
            <>
              <p className="home-where">{home.where.says}</p>
              <p className="muted small">{home.where.beatTitle}</p>
              {onGoToBeat ? (
                <button type="button" className="ghost small" onClick={() => onGoToBeat(home.where!.beatId)}>
                  {t('Go back to it')}
                </button>
              ) : null}
            </>
          ) : (
            <p className="muted small">
              {t('Nothing written yet. This says where the writing last happened, so it will fill itself in.')}
            </p>
          )}
        </div>

        {/* -------------------------------------------------- the figures */}
        <div className="home-card">
          <h4>{t('Where it stands')}</h4>
          <dl className="home-figures">
            <dt>{t(home.nouns.unitPlural)}</dt>
            <dd>{home.progress.units}</dd>
            <dt>{t(home.nouns.subPlural)}</dt>
            <dd>{t('{written} of {total} written', { written: home.progress.written, total: home.progress.subs })}</dd>
            <dt>{t('Words')}</dt>
            <dd>{home.progress.words.toLocaleString()}</dd>
            <dt>{t('Assets')}</dt>
            <dd>{home.assets}</dd>
          </dl>
        </div>

        {/* ---------------------------------------------- what is waiting */}
        <div className="home-card">
          <h4>{t('Still open')}</h4>
          {home.unresolved.research === 0 && home.unresolved.setups === 0 ? (
            <p className="muted small">{t('Nothing is waiting.')}</p>
          ) : (
            <ul className="home-open">
              {home.unresolved.research > 0 ? (
                <li>
                  <span>
                    {home.unresolved.research === 1
                      ? t('1 research note nothing points at')
                      : t('{count} research notes nothing points at', { count: home.unresolved.research })}
                  </span>
                  {onShowUnusedResearch ? (
                    <button type="button" className="ghost small" onClick={onShowUnusedResearch}>
                      {t('Look')}
                    </button>
                  ) : null}
                </li>
              ) : null}
              {home.unresolved.setups > 0 ? (
                <li>
                  <span>
                    {home.unresolved.setups === 1
                      ? t('1 setup without a payoff')
                      : t('{count} setups without a payoff', { count: home.unresolved.setups })}
                  </span>
                  {onShowSetups ? (
                    <button type="button" className="ghost small" onClick={onShowSetups}>
                      {t('Look')}
                    </button>
                  ) : null}
                </li>
              ) : null}
            </ul>
          )}
        </div>

        {/* ------------------------------------------------- recent work */}
        <div className="home-card">
          <h4>{t('Recent work')}</h4>
          {home.recent.days === 0 ? (
            <p className="muted small">{t('No sittings recorded yet.')}</p>
          ) : (
            <>
              <dl className="home-figures">
                <dt>{t('Days')}</dt>
                <dd>{home.recent.days}</dd>
                <dt>{t('Time')}</dt>
                <dd>{asDuration(home.recent.minutes)}</dd>
                <dt>{t('Streak')}</dt>
                <dd>{home.recent.streak > 0 ? t('{count} days', { count: home.recent.streak }) : t('Not today')}</dd>
              </dl>
              {/* Bars against the busiest day rather than against a target:
                  a goal nobody set is a goal nobody agreed to. */}
              <ul className="home-days" aria-label={t('Words written on recent days')}>
                {home.days.map((one) => {
                  const most = Math.max(...home.days.map((day) => Math.abs(day.words)), 1);
                  return (
                    <li key={one.day} title={t('{day}: {words} words in {time}', { day: one.day, words: one.words, time: asDuration(one.minutes) })}>
                      <span
                        className={one.words < 0 ? 'home-bar cut' : 'home-bar'}
                        style={{ height: `${Math.round((Math.abs(one.words) / most) * 100)}%` }}
                      />
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </div>

        {/* ---------------------------------------------- the one-sheet */}
        {onPrintOneSheet || onExportOneSheet ? (
          <div className="home-card">
            <h4>{t('One-sheet')}</h4>
            <p className="muted small">
              {t('One page, made from what is above. Nothing is kept — it is built again each time, so it can never be out of date with the fields.')}
            </p>
            <div className="home-sheet-actions">
              {onPrintOneSheet ? (
                <button type="button" className="ghost small" disabled={busy} onClick={onPrintOneSheet}>
                  {busy ? t('Working…') : t('Print')}
                </button>
              ) : null}
              {onExportOneSheet ? (
                <button type="button" className="ghost small" disabled={busy} onClick={onExportOneSheet}>
                  {t('Save as PDF…')}
                </button>
              ) : null}
              <button type="button" className="ghost small" onClick={() => setSending((one) => !one)}>
                {sending ? t('Not now') : t('Email it…')}
              </button>
            </div>

            {sending ? <SendOneSheet file={file} onDone={() => setSending(false)} /> : null}
            {/* A fact about the sheet, never a grade about the writer (§3). */}
            {gaps ? <p className="muted small home-gaps">{gaps}</p> : null}
            {message ? (
              <p className="error small" role="alert">
                {message}
              </p>
            ) : null}
          </div>
        ) : gaps ? (
          <p className="muted small home-gaps">{gaps}</p>
        ) : null}
      </section>
    </div>
  );
}

/**
 * Sending the one-sheet to somebody (master spec §4's last bullet).
 *
 * **The fields go, not the page.** The server renders and escapes the markup,
 * so nothing typed here can become HTML in a message sent over vc-writer.com's
 * own domain — and the poster does not travel at all, a few hundred kilobytes
 * of data URI being most of a message-size limit spent on something half the
 * clients refuse to show.
 *
 * A failure is **said**, unlike a room notice that can fail quietly because the
 * work it accompanies is already saved. This has no other half: the writer
 * pressed send and either it went or it did not.
 */
function SendOneSheet({ file, onDone }: { file: ProjectFile; onDone(): void }) {
  const [to, setTo] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const send = async () => {
    setBusy(true);
    setProblem(null);
    const sheet = oneSheet(file);
    const result = await window.vcwriter.sendOneSheet({
      to: to.trim(),
      message,
      sheet: {
        title: sheet.title,
        author: sheet.author,
        standfirst: sheet.standfirst,
        logline: sheet.logline,
        elevatorPitch: sheet.elevatorPitch,
        synopsis: sheet.synopsis,
        notes: sheet.notes,
        status: sheet.status,
        figures: sheet.figures,
      },
    });
    setBusy(false);
    if (!result.ok) {
      setProblem(result.error ?? t('The one-sheet could not be sent.'));
      return;
    }
    setSent(true);
  };

  if (sent) {
    return (
      <div className="home-send">
        <p className="muted small">{t('Sent to {address}.', { address: to.trim() })}</p>
        <button type="button" className="ghost small" onClick={onDone}>
          {t('Done')}
        </button>
      </div>
    );
  }

  return (
    <div className="home-send">
      <label className="field">
        <span>{t('To')}</span>
        <input
          autoFocus
          type="email"
          aria-label={t('Send the one-sheet to')}
          placeholder={t('somebody@example.com')}
          value={to}
          onChange={(event) => setTo(event.target.value)}
        />
      </label>
      <label className="field">
        <span>{t('A line with it')}</span>
        <textarea
          aria-label={t('A line with it')}
          rows={2}
          placeholder={t('Optional')}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
        />
      </label>
      {/* Said before they press it rather than discovered afterwards. */}
      <p className="muted small">{t('The sheet goes in the body of the email. The key art does not travel.')}</p>
      {problem ? (
        <p className="error small" role="alert">
          {problem}
        </p>
      ) : null}
      <div className="home-sheet-actions">
        <button
          type="button"
          className="ghost small"
          disabled={busy || !/.+@.+\..+/.test(to.trim())}
          onClick={() => void send()}
        >
          {busy ? t('Sending…') : t('Send it')}
        </button>
        <button type="button" className="ghost small" onClick={onDone}>
          {t('Cancel')}
        </button>
      </div>
    </div>
  );
}
