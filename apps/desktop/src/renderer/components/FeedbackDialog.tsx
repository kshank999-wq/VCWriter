import { useEffect, useRef, useState } from 'react';
import { FEEDBACK_KIND_NAMES, FEEDBACK_KINDS, FEEDBACK_MAX, type FeedbackKind } from '@vcwriter/domain';
import { LANGUAGES, LOCALE_TAG, N_, currentLanguage, t, useLanguage } from '../i18n';
import { VIEWS } from './PageBar';

/**
 * **Help → Comments and suggestions** (addendum 50; from Ken, 4 December: *a
 * dialog box where they could suggest features or things that they would like
 * to improve the workflow, or any comments that they have on the program, so
 * we can instantly make adjustments and take in that data from customers*).
 *
 * Four kinds, a message, and a box for whether they would like an answer.
 * What is sent besides is the program's own: its version, the computer, the
 * language, which screen and which kind of project — never the work. A
 * message that fails to send stays in the box.
 */

const HINTS: Record<FeedbackKind, string> = {
  feature: N_('What would you like VC Writer to do? Say what you are trying to get done, and how you would expect it to work.'),
  workflow: N_('Where does the work slow you down? Tell us the steps you take now, and what would make them quicker.'),
  comment: N_('Anything you would like to tell us about VC Writer: what you like, what you do not.'),
  problem: N_('What happened, and what did you expect to happen? The steps that lead to it help us find it.'),
};

export function FeedbackDialog({
  open,
  onClose,
  screen,
  format,
  signedIn,
  accountEmail,
}: {
  open: boolean;
  onClose(): void;
  screen: string;
  format: string | null;
  signedIn: boolean;
  accountEmail: string | null;
}) {
  useLanguage();
  const dialog = useRef<HTMLDialogElement>(null);
  const [kind, setKind] = useState<FeedbackKind>('feature');
  const [message, setMessage] = useState('');
  const [mayContact, setMayContact] = useState(false);
  const [email, setEmail] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  /** The program's own facts, read when the window opens and shown before they are sent (from Ken, 5 December). */
  const [context, setContext] = useState<{ appVersion: string; platform: string; osVersion: string } | null>(null);
  useEffect(() => {
    if (!open) return;
    void window.vcwriter?.feedbackContext?.().then((result) => {
      if (result.ok && result.data) setContext(result.data);
    });
  }, [open]);
  const system = context
    ? `${context.platform === 'macos' ? 'Mac' : context.platform === 'windows' ? 'Windows' : context.platform}${context.osVersion ? ` ${context.osVersion}` : ''}`
    : null;
  const language = LANGUAGES.find((one) => one.id === currentLanguage())?.name ?? currentLanguage();
  const stamp = new Date().toLocaleString(LOCALE_TAG[currentLanguage()], { dateStyle: 'medium', timeStyle: 'short' });

  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    if (open && !node.open) {
      setSent(false);
      setError(null);
      if (typeof node.showModal === 'function') node.showModal();
      else node.setAttribute('open', '');
    } else if (!open && node.open) {
      node.close();
    }
  }, [open]);

  const send = async () => {
    const send = window.vcwriter?.sendFeedback;
    if (!send) {
      setError(t('Comments can be sent from the desktop app, or from vc-writer.com.'));
      return;
    }
    setSending(true);
    setError(null);
    const result = await send({
      kind,
      message: message.trim(),
      mayContact,
      contactEmail: mayContact && !signedIn ? email.trim() : '',
      language: currentLanguage(),
      screen,
      format: format ?? '',
    });
    setSending(false);
    if (!result.ok) {
      setError(result.error ?? t('Your message could not be sent.'));
      return;
    }
    setSent(true);
    setMessage('');
  };

  const tooShort = message.trim().length < 3;
  const needsEmail = mayContact && !signedIn && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

  return (
    <dialog ref={dialog} className="feedback-dialog" aria-label={t('Comments and suggestions')} onClose={onClose}>
      <header>
        <h2>{t('Comments and suggestions')}</h2>
        <button type="button" className="ghost" onClick={onClose} aria-label={t('Close')}>
          ×
        </button>
      </header>

      {sent ? (
        <div className="feedback-sent" role="status">
          <p>
            <strong>{t('Thank you — it has been sent.')}</strong>
          </p>
          <p className="muted">
            {mayContact
              ? t('Every message is read, and we will write back to you.')
              : t('Every message is read, and it goes straight into what we build next.')}
          </p>
          <div className="feedback-actions">
            <button type="button" className="ghost" onClick={() => setSent(false)}>
              {t('Send another')}
            </button>
            <button type="button" className="primary" onClick={onClose}>
              {t('Close')}
            </button>
          </div>
        </div>
      ) : (
        <>
          <p className="muted">
            {t('Tell us what would make VC Writer better for the way you write. Every message is read by the people who make it.')}
          </p>
          <div className="feedback-kinds" role="radiogroup" aria-label={t('What is it?')}>
            {FEEDBACK_KINDS.map((one) => (
              <button
                key={one}
                type="button"
                role="radio"
                aria-checked={kind === one}
                className={kind === one ? 'feedback-kind on' : 'feedback-kind'}
                onClick={() => setKind(one)}
              >
                {t(FEEDBACK_KIND_NAMES[one])}
              </button>
            ))}
          </div>
          <label className="feedback-message">
            <span className="visually-hidden">{t('Your message')}</span>
            <textarea
              value={message}
              maxLength={FEEDBACK_MAX}
              rows={8}
              placeholder={t(HINTS[kind])}
              onChange={(event) => setMessage(event.target.value)}
            />
          </label>
          <label className="check">
            <input type="checkbox" checked={mayContact} onChange={(event) => setMayContact(event.target.checked)} />
            {signedIn && accountEmail
              ? t('You may write back to me at {email}', { email: accountEmail })
              : t('You may write back to me')}
          </label>
          {mayContact && !signedIn ? (
            <label className="feedback-email">
              {t('Your email address')}
              <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder={t('name@example.com')} />
            </label>
          ) : null}
          {/* Gathered by itself, so the message can be just the words (from Ken,
              5 December: *it should … log the version, time and date … whether
              it's Mac or Windows … the language, so they can describe the
              problem without having to go through these steps*). */}
          <p className="feedback-context muted small" aria-label={t('Sent with your message')}>
            {t('Sent with it, by itself:')}{' '}
            {[
              context ? t('VC Writer {appVersion}', { appVersion: context.appVersion }) : null,
              system,
              language,
              t('the {screen} screen', { screen: t(VIEWS.find((one) => one.id === screen)?.label ?? screen) }),
              stamp,
            ]
              .filter(Boolean)
              .join(' · ')}
            . {t('Never your writing.')}
          </p>
          {error ? (
            <p className="error" role="alert">
              {error}
            </p>
          ) : null}
          <div className="feedback-actions">
            <button type="button" className="ghost" onClick={onClose}>
              {t('Cancel')}
            </button>
            <button type="button" className="primary" disabled={sending || tooShort || needsEmail} onClick={() => void send()}>
              {sending ? t('Sending…') : t('Send')}
            </button>
          </div>
        </>
      )}
    </dialog>
  );
}

/** The kinds' names are the domain's; marked here so a language pack must carry them. */
N_('Suggest a feature');
N_('Improve the workflow');
N_('A comment on the program');
N_('Something is not working');
