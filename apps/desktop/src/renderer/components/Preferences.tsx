import { useEffect, useRef, useState } from 'react';
import { isProseFormat, nounsFor, type ProjectFormat } from '@vcwriter/domain';
import { SCHEMES, type SchemeId } from '../themes';
import { usePreference } from '../use-split';
import { LanguagePacks } from './LanguagePacks';
import { languageChoice, languages, setLanguageChoice, t, useLanguage, type LanguageChoice } from '../i18n';

interface PreferencesProps {
  open: boolean;
  onClose(): void;
  scheme: SchemeId;
  onScheme(id: SchemeId): void;
  paper: boolean;
  onPaper(on: boolean): void;
  /**
   * The open project's format, where one is open (addendum 37).
   *
   * Only so this screen can say **where** a script's house style is set. It
   * is not one of these: a format is a fact about the document that travels
   * in the project, and two people opening one play must not print two
   * different page counts — which is what this dialog's own footer says.
   */
  format?: ProjectFormat | null;
}

/**
 * Per-machine preferences (addendum 02 §12). Appearance only for now: the
 * colour scheme and whether the Script is drawn as paper. These are not
 * project settings — a collaborator opening the file should not inherit
 * anyone's colours — so they live in the renderer's storage.
 */
export function Preferences({
  open,
  onClose,
  scheme,
  onScheme,
  paper,
  onPaper,
  format = null,
}: PreferencesProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [autocorrect, setAutocorrect] = usePreference('autocorrect', true);
  /** The language VC Writer speaks (addendum 49): this computer's own by default. */
  useLanguage();
  const [language, setLanguage] = useState<LanguageChoice>(languageChoice);

  /**
   * **The projects folder** (addendum 34 §9, from Ken: *in the preferences,
   * you can set a default path so you have all your projects, no matter where
   * you are… point them all to the same drive*). The same folder the New
   * project screen shows, set here too, and kept once chosen. Absent where the
   * host has no folders (the browser preview).
   */
  const [folder, setFolder] = useState<string | null>(null);
  const [canChoose, setCanChoose] = useState(false);
  useEffect(() => {
    if (!open) return;
    const ask = window.vcwriter?.projectsFolder?.();
    if (!ask) return;
    void ask
      .then((result) => {
        if (result.ok && result.data) {
          setFolder(result.data.path);
          setCanChoose(result.data.canChoose);
        }
      })
      .catch(() => undefined);
  }, [open]);
  const chooseFolder = async () => {
    const result = await window.vcwriter?.chooseProjectsFolder?.();
    if (result?.ok && result.data) setFolder(result.data.path);
  };

  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    if (open && !node.open) {
      if (typeof node.showModal === 'function') node.showModal();
      else node.setAttribute('open', '');
    } else if (!open && node.open) {
      node.close();
    }
  }, [open]);

  return (
    <dialog ref={dialog} className="preferences" aria-label={t('Preferences')} onClose={onClose}>
      <header>
        <h2>{t('Preferences')}</h2>
        <button type="button" className="ghost" onClick={onClose} aria-label={t('Close preferences')}>
          ×
        </button>
      </header>

      <section>
        <h3>{t('Language')}</h3>
        <select
          aria-label={t('Language')}
          value={language}
          onChange={(event) => {
            const next = event.target.value as LanguageChoice;
            setLanguage(next);
            setLanguageChoice(next);
          }}
        >
          <option value="system">{t('Same as this computer')}</option>
          {languages().map((one) => (
            <option key={one.id} value={one.id}>
              {one.name}
            </option>
          ))}
        </select>
        <p className="muted small">
          {t('The menus, buttons and messages. Your writing stays in whatever language you write it in.')}
        </p>
        <LanguagePacks open={open} />
      </section>

      {folder !== null ? (
        <section>
          <h3>{t('Projects folder')}</h3>
          <p className="path">{folder}</p>
          {canChoose ? (
            <button type="button" onClick={() => void chooseFolder()}>
              {t('Change…')}
            </button>
          ) : null}
          <p className="muted small">
            {t(
              'New projects are saved here, and the home screen lists every project in it. Choose a folder in your cloud drive — iCloud Drive, Dropbox, OneDrive or Google Drive — and choose the same one on each computer, and every computer has every project. Open a project on one computer at a time: two computers saving the same file at once leave the cloud drive to choose between them.',
            )}
          </p>
        </section>
      ) : null}

      <section>
        <h3>{t('Colour scheme')}</h3>
        <div className="scheme-grid" role="radiogroup" aria-label={t('Colour scheme')}>
          {SCHEMES.map((option) => (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={option.id === scheme}
              className={option.id === scheme ? 'scheme selected' : 'scheme'}
              onClick={() => onScheme(option.id)}
            >
              <span
                className="scheme-swatch"
                aria-hidden="true"
                style={{ background: option.tokens.ink, borderColor: option.tokens.border }}
              >
                <span style={{ background: option.tokens.panel }} />
                <span style={{ background: option.tokens.gold }} />
                <span style={{ background: option.tokens.text }} />
              </span>
              <span className="scheme-name">{t(option.name)}</span>
              <span className="scheme-description">{t(option.description)}</span>
            </button>
          ))}
        </div>
      </section>

      {/* **AutoCorrect, and the way to turn it off** (from Ken, 21 November:
          *correct common words without asking — but this feature can be
          turned off*). Read each time a word is finished, so this takes hold
          at once, in every window. */}
      <section>
        <h3>{t('Spelling')}</h3>
        <label className="toggle">
          <input type="checkbox" checked={autocorrect} onChange={(event) => setAutocorrect(event.target.checked)} />
          {t('AutoCorrect: put common misspellings right as I type (teh → the, dont → don’t). Backspace straight after undoes one.')}
        </label>
      </section>

      <section>
        <h3>{t('The page')}</h3>
        <label className="toggle">
          <input type="checkbox" checked={paper} onChange={(event) => onPaper(event.target.checked)} />
          {t('Draw the pages on white paper with black text, whatever the scheme')}
        </label>
      </section>

      {/* **The Tracks section is gone** (addendum 02 §4e). It set *Cards
          before a new column*, and beats no longer wrap into a second column
          at all — so it was a control storing a number the board never read,
          which is the fault `columns` on a part's style was taken out for
          (addendum 20 §17). How tall a lane is drawn is a **zoom**, and it
          belongs on the board beside the one that says how wide, not in a
          dialog on another screen. */}
      {/* **A route, and only where the route exists** (addendum 10 §8).
          Ken looked for the stage play's formatting here (addendum 37), which
          is the right instinct and the wrong record: this dialog's own footer
          says why. So it says where instead — on a script alone, a prose
          project having no house style to set. */}
      {format && !isProseFormat(format) ? (
        <section>
          <h3>{t('Script format')}</h3>
          <p className="field-note">
            {t('How this {work} is set on the page — the cue, the speech and the stage directions — is the project’s rather than this computer’s, so it is in', { work: t(nounsFor(format).work).toLowerCase() })}{' '}
            <strong>{t('File ▸ Page setup')}</strong> {t('under')} <em>{t('Script format')}</em>.
          </p>
        </section>
      ) : null}

      <footer className="muted">{t('Preferences are kept on this computer, not in the project.')}</footer>
    </dialog>
  );
}
