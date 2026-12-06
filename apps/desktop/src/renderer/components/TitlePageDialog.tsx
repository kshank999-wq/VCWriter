import { tr } from '../i18n/rich';
import { t } from '../i18n';
import { useEffect, useRef, useState } from 'react';
import {
  MAX_TITLE_IMAGE_BYTES,
  MUSICAL_CREDIT_ROLES,
  defaultByline,
  isMusical,
  titleDescriptors,
  episodeNumberClash,
  setEpisodeTitlePage,
  setTitlePage,
  titlePageOf,
  titlePageSchema,
  type Episode,
  type ProjectFile,
  type TitlePage,
} from '@vcwriter/domain';
import { useModal } from '../use-modal';
import { TitleSheet } from './TitleSheet';
import { PICTURE_ACCEPT } from '../read-picture';

interface TitlePageDialogProps {
  file: ProjectFile;
  open: boolean;
  /**
   * The episode this page belongs to, where it belongs to one. Absent, the
   * page is the project's; given, it is that episode's own, falling back to
   * the series' field by field (addendum 02 §17).
   */
  episode?: Episode | null;
  onClose(): void;
  onUpdate(mutate: (current: ProjectFile) => ProjectFile): void;
}

/**
 * The title page (spec §6.1), from **File → Title page**.
 *
 * It is a page of the document, not a heading over the work, which is the
 * whole point of it having a screen of its own: the writing screen never
 * shows it, and it prints only where Page setup asks for it.
 *
 * The page itself is drawn beside the fields, at the shape it will print. A
 * title page is a *layout* — where the title falls, what sits under it, what
 * is at the foot — and a column of labelled boxes tells you nothing about
 * whether it looks right.
 *
 * Left empty, the title and the name are the project's own, so a project made
 * five minutes ago already has a title page and nobody types their own name
 * twice.
 *
 * Unlike the rest of the application, this screen does **not** save as you
 * type. What is typed is a draft, drawn on the sheet as it goes; **Update
 * page** puts it in the document and **Cancel** throws it away. A title page
 * is the front of a thing that goes out to people, and trying a credit line
 * on for size should not be the same act as changing it.
 */
export function TitlePageDialog({ file, open, episode, onClose, onUpdate }: TitlePageDialogProps) {
  const dialog = useModal(open);
  const picker = useRef<HTMLInputElement>(null);
  const [imageError, setImageError] = useState<string | null>(null);

  // An episode's page, or the project's. An episode that has never been
  // filled in starts from the series' rather than from nothing.
  const saved = episode ? (episode.marker.titlePage ?? titlePageSchema.parse({})) : file.settings.titlePage;
  /**
   * What is being typed, which is not yet what the document says. Started
   * afresh each time the screen opens, so a cancelled edit is not waiting
   * there the next time it is opened.
   */
  const [stored, setStored] = useState<TitlePage>(saved);
  useEffect(() => {
    if (open) setStored(saved);
    // Only when the screen opens: re-reading it on every keystroke of the
    // draft would undo the typing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const write = (patch: Partial<TitlePage>) => setStored((current) => ({ ...current, ...patch }));
  // The sheet is drawn from the draft, so it shows what Update page would do.
  const page = episode
    ? titlePageOf(file.project, file.settings, stored)
    : titlePageOf(file.project, { ...file.settings, titlePage: stored });

  /**
   * The episode already carrying the number being typed, if there is one.
   *
   * An episode is numbered on its own front page (§17), so two of them
   * claiming the same number is something to be told about while typing it —
   * not something that throws when Update page is pressed.
   */
  const clash = episode ? episodeNumberClash(file, episode.marker.id, stored.episode) : null;

  /**
   * **The builder** (addendum 38 §5): what a play's front page carries that a
   * screenplay's does not — what the work is, the words over the author, and
   * a musical's other writers. On a play alone, so a screen script's page and
   * its screen are exactly what they were.
   */
  const play = file.project.format === 'stage_play';
  const credits = stored.credits ?? [];
  const writeCredit = (at: number, patch: Partial<TitlePage['credits'][number]>) =>
    write({ credits: credits.map((one, index) => (index === at ? { ...one, ...patch } : one)) });
  const missingMusicalRoles = MUSICAL_CREDIT_ROLES.filter(
    (role) => !credits.some((one) => one.role.trim().toLowerCase() === role.toLowerCase()),
  );

  const cancel = () => {
    setStored(saved);
    onClose();
  };

  const commit = () => {
    if (clash) return;
    onUpdate((current) =>
      episode ? setEpisodeTitlePage(current, episode.marker.id, stored) : setTitlePage(current, stored),
    );
    onClose();
  };

  /**
   * A logotype in place of the typed title. Held in the project as a data URI
   * so the page travels with the file: a title page that pointed at a folder
   * on one machine would print blank on the next.
   */
  const chooseImage = (list: FileList | null) => {
    const picked = list?.[0];
    if (!picked) return;
    if (picked.size > MAX_TITLE_IMAGE_BYTES) {
      setImageError(t('That is {picked}MB. A title graphic holds up to 5MB.', { picked: (picked.size / (1024 * 1024)).toFixed(1) }));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setImageError(null);
      write({ titleImage: String(reader.result) });
    };
    reader.onerror = () => setImageError(t('That file could not be read.'));
    reader.readAsDataURL(picked);
  };

  return (
    <dialog ref={dialog} className="track-dialog title-page-dialog" aria-label={t('Title page')} onClose={cancel}>
      {open ? (
        <>
          <header className="track-dialog-title">
            <span className="bar-title">
              {episode ? t('{label} — title page', { label: episode.label }) : t('Title page')}
            </span>
            {/* The × is Cancel: closing without saying "update" keeps the
                page the document already has. */}
            <button type="button" className="ghost" aria-label={t('Close without saving')} onClick={cancel}>
              ×
            </button>
          </header>

          <div className="title-page-layout">
            <div className="title-page-fields">
              <label className="field-row">
                <span>{t('Title')}</span>
                <div className="title-art-picker">
                  {page.titleImage ? (
                    <div className="title-art-held">
                      <img src={page.titleImage} alt={t('The title graphic')} />
                      <button
                        type="button"
                        className="ghost danger"
                        aria-label={t('Remove the title graphic')}
                        title={t('Remove the graphic and go back to the typed title')}
                        onClick={() => write({ titleImage: '' })}
                      >
                        ×
                      </button>
                    </div>
                  ) : (
                    <input
                      aria-label={t('Title')}
                      value={stored.title}
                      placeholder={page.title}
                      onChange={(event) => write({ title: event.target.value })}
                    />
                  )}
                  <button type="button" className="ghost small" onClick={() => picker.current?.click()}>
                    {page.titleImage ? t('Replace graphic…') : t('Use a graphic…')}
                  </button>
                  <input
                    ref={picker}
                    type="file"
                    accept={PICTURE_ACCEPT}
                    className="visually-hidden"
                    aria-label={t('Choose a title graphic')}
                    onChange={(event) => {
                      chooseImage(event.target.files);
                      event.target.value = '';
                    }}
                  />
                </div>
              </label>
              {imageError ? (
                <p className="error small" role="alert">
                  {imageError}
                </p>
              ) : null}
              {page.titleImage ? (
                <p className="muted small">
                  {tr('The graphic prints in place of the title — it <0>is</0> the title, so the words are not set under it as well.', { 0: (s) => <em>{s}</em> })}
                </p>
              ) : null}

              <Field
                label={t('Episode')}
                value={stored.episode}
                placeholder={t('Episode 4 — The Lamp')}
                onChange={(episode) => write({ episode })}
                problem={clash ? t('{label} already carries that number.', { label: clash.label }) : null}
              />
              {play ? (
                <>
                  <Field
                    label={t('What it is')}
                    value={stored.descriptor ?? ''}
                    placeholder={titleDescriptors(file)[0] ?? t('A Play in Two Acts')}
                    onChange={(descriptor) => write({ descriptor })}
                  />
                  {/* Offered from the play itself — its acts, and whether
                      the musical preset sets it — and never imposed. */}
                  <div className="title-builder-chips" aria-label={t('Suggestions for what it is')}>
                    {titleDescriptors(file).map((one) => (
                      <button
                        key={one}
                        type="button"
                        className={stored.descriptor === one ? 'chip on' : 'chip'}
                        onClick={() => write({ descriptor: one })}
                      >
                        {one}
                      </button>
                    ))}
                  </div>
                  <Field
                    label={t('Credit words')}
                    value={stored.byline ?? ''}
                    placeholder={defaultByline(file.project.format)}
                    onChange={(byline) => write({ byline })}
                  />
                </>
              ) : null}
              {/* The page sets the credit's words on their own lines above
                  this, so the field holds the name and nothing else. */}
              <Field
                label={play ? t('Author') : t('Written by')}
                value={stored.author}
                placeholder={page.author || t('Your name')}
                onChange={(author) => write({ author })}
              />
              {play ? (
                <div className="title-credits" aria-label={t('Other credits')}>
                  {credits.map((one, at) => (
                    <div key={at} className="title-credit-row">
                      <input
                        aria-label={t('Credit {at} words', { at: at + 1 })}
                        value={one.role}
                        placeholder={t('Music by')}
                        onChange={(event) => writeCredit(at, { role: event.target.value })}
                      />
                      <input
                        aria-label={t('Credit {at} name', { at: at + 1 })}
                        value={one.name}
                        placeholder={t('Name')}
                        onChange={(event) => writeCredit(at, { name: event.target.value })}
                      />
                      <button
                        type="button"
                        className="ghost small"
                        aria-label={t('Remove credit {at}', { at: at + 1 })}
                        onClick={() => write({ credits: credits.filter((_, index) => index !== at) })}
                      >
                        ×
                      </button>
                    </div>
                  ))}
                  <div className="title-builder-chips">
                    <button
                      type="button"
                      className="ghost small"
                      onClick={() => write({ credits: [...credits, { role: '', name: '' }] })}
                    >
                      {t('Add a credit')}
                    </button>
                    {isMusical(file) && missingMusicalRoles.length > 0 ? (
                      <button
                        type="button"
                        className="ghost small"
                        onClick={() =>
                          write({ credits: [...credits, ...missingMusicalRoles.map((role) => ({ role, name: '' }))] })
                        }
                      >
                        {t('Add book, music and lyrics')}
                      </button>
                    ) : null}
                  </div>
                </div>
              ) : null}
              <Field
                label={t('Source')}
                value={stored.source}
                placeholder={t('based on the novel')}
                onChange={(source) => write({ source })}
              />
              <Field
                label={t('Source author')}
                value={stored.sourceAuthor}
                placeholder={t('Daniel Wallace')}
                onChange={(sourceAuthor) => write({ sourceAuthor })}
              />
              <Field
                label={t('Contact')}
                value={stored.contact}
                placeholder={t('Agent, telephone, email')}
                lines={4}
                onChange={(contact) => write({ contact })}
              />
              <Field
                label={t('Draft date')}
                value={stored.draftDate}
                placeholder={t('12 March 2026')}
                onChange={(draftDate) => write({ draftDate })}
                action={{
                  label: 'Today',
                  onPick: () =>
                    write({
                      draftDate: new Date().toLocaleDateString(undefined, {
                        day: 'numeric',
                        month: 'long',
                        year: 'numeric',
                      }),
                    }),
                }}
              />
              <Field label={t('Revision')} value={stored.revision} placeholder={t('Second draft')} onChange={(revision) => write({ revision })} />
              <Field
                label={t('Notes')}
                value={stored.notes}
                placeholder={t('Final production draft')}
                lines={3}
                onChange={(notes) => write({ notes })}
              />
            </div>

            {/* The page at the shape it prints, so the layout can be judged. */}
            <div className="title-page-preview" aria-label={t('The title page as it will print')}>
              <TitleSheet page={page} />
            </div>
          </div>

          <footer className="track-dialog-foot">
            <p className="muted small">
              {episode
                ? t('Anything left empty is the series’ own. The writing screen never shows this; it prints with the episode.')
                : t('The writing screen never shows this. It prints when Print the title page is ticked in File → Page setup.')}
            </p>
            <div className="dialog-buttons">
              <button type="button" className="ghost" onClick={cancel}>
                {t('Cancel')}
              </button>
              <button type="button" className="primary" onClick={commit} disabled={clash !== null}>
                {t('Update page')}
              </button>
            </div>
          </footer>
        </>
      ) : null}
    </dialog>
  );
}

function Field({
  label,
  value,
  placeholder,
  onChange,
  lines: rows = 1,
  action,
  problem = null,
}: {
  label: string;
  value: string;
  placeholder: string;
  onChange(next: string): void;
  lines?: number;
  /** A shortcut beside the box, where one obvious answer exists. */
  action?: { label: string; onPick(): void };
  /** What is wrong with what is typed, said beside the box rather than after. */
  problem?: string | null;
}) {
  return (
    <label className={problem ? 'field-row wrong' : 'field-row'}>
      <span>{label}</span>
      <div className="field-input">
        {rows > 1 ? (
          <textarea
            rows={rows}
            aria-label={label}
            value={value}
            placeholder={placeholder}
            onChange={(event) => onChange(event.target.value)}
          />
        ) : (
          <input
            aria-label={label}
            value={value}
            placeholder={placeholder}
            onChange={(event) => onChange(event.target.value)}
          />
        )}
        {action ? (
          <button type="button" className="ghost small" onClick={action.onPick}>
            {action.label}
          </button>
        ) : null}
      </div>
      {problem ? <p className="field-problem">{problem}</p> : null}
    </label>
  );
}
