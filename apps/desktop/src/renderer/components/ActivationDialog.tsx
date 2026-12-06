import { tr } from '../i18n/rich';
import { t } from '../i18n';
import { useEffect, useState } from 'react';
import type { AccountStatus } from '../../preload/index';
import { useModal } from '../use-modal';
import { ACTIVATED_EVENT } from '../use-writing-access';
import { SignInForm } from './SignInForm';

interface ActivationDialogProps {
  open: boolean;
  account: AccountStatus;
  onSignedIn(status: AccountStatus): void;
  onClose(): void;
}

/**
 * **Activate this computer** (addendum 41 §10, from Ken: *read-only until
 * activated*).
 *
 * It opens by itself the first time a copy that was never activated starts,
 * and again from the notice's *Activate* button. It has two steps: sign in
 * with the account the licence was bought on, then one button. No serial is
 * needed, because the server tries the account's own licences, though one can
 * still be typed for an account with several.
 *
 * Closing it is allowed. The copy stays read-only, and the notice at the top
 * says so and keeps the button.
 */
export function ActivationDialog({ open, account, onSignedIn, onClose }: ActivationDialogProps) {
  const dialog = useModal(open);
  const [serial, setSerial] = useState('');
  const [withSerial, setWithSerial] = useState(false);
  /** Signing in instead of typing the serial. */
  const [byEmail, setByEmail] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setDone(false);
  }, [open]);

  const activate = async () => {
    setBusy(true);
    setError(null);
    const result = await window.vcwriter.activateLicense(serial.trim());
    setBusy(false);
    if (!result.ok || !result.data) {
      setError(result.error ?? t('Activation failed. Check your connection and try again.'));
      return;
    }
    if (!result.data.activated) {
      setError(result.data.message ?? t('No seat is free on this licence.'));
      return;
    }
    setDone(true);
    setSerial('');
    window.dispatchEvent(new Event(ACTIVATED_EVENT));
  };

  return (
    <dialog ref={dialog} className="track-dialog activation-dialog" aria-label={t('Activate VC Writer')} onClose={onClose}>
      {open ? (
        <>
          <header className="track-dialog-title">
            <span className="bar-title">{t('Activate VC Writer')}</span>
            <button type="button" className="ghost" aria-label={t('Close')} onClick={onClose}>
              ×
            </button>
          </header>

          <div className="account">
            {done ? (
              <>
                <p className="notice">{t('This computer is activated. You can write.')}</p>
                <button type="button" className="primary" onClick={onClose}>
                  {t('Start writing')}
                </button>
              </>
            ) : !account.signedIn && !byEmail ? (
              <>
                {/* From Ken, 5 December: *it should activate it with my code,
                    not an email*. The serial from the purchase email is enough
                    on its own; signing in is the other way, for whoever has
                    the account but not the serial to hand. */}
                <p>
                  {t('Enter the serial number from your purchase email. Until this computer is activated, your work opens, prints and exports, but cannot be changed.')}
                </p>
                <form
                  className="inline-form"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void activate();
                  }}
                >
                  <input
                    value={serial}
                    onChange={(event) => setSerial(event.target.value)}
                    placeholder={t('VCW-XXXXX-XXXXX-XXXXX-XXXXX')}
                    aria-label={t('License serial')}
                    autoFocus
                  />
                  <button type="submit" className="primary" disabled={busy || serial.trim().length < 6}>
                    {busy ? t('Activating…') : t('Activate')}
                  </button>
                </form>
                <button type="button" className="ghost" onClick={() => setByEmail(true)}>
                  {t('No serial to hand? Sign in with your email instead')}
                </button>
              </>
            ) : !account.signedIn ? (
              <>
                <p>
                  {t('Sign in with the email address you bought VC Writer with. Use the code in the email; the link in it is for the website.')}
                </p>
                <SignInForm onSignedIn={onSignedIn} />
                <button type="button" className="ghost" onClick={() => setByEmail(false)}>
                  {t('Use my serial number instead')}
                </button>
              </>
            ) : (
              <>
                <p>
                  {tr('Signed in as {email}. Activating uses one of your licence’s seats, and works offline from then on.', { email: account.email })}
                </p>
                <form
                  className="inline-form"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void activate();
                  }}
                >
                  {withSerial ? (
                    <input
                      value={serial}
                      onChange={(event) => setSerial(event.target.value)}
                      placeholder={t('VCW-XXXXX-XXXXX-XXXXX-XXXXX')}
                      aria-label={t('License serial')}
                    />
                  ) : null}
                  <button type="submit" className="primary" disabled={busy}>
                    {busy ? t('Activating…') : t('Activate this computer')}
                  </button>
                </form>
                {withSerial ? null : (
                  <button type="button" className="ghost" onClick={() => setWithSerial(true)}>
                    {t('Use a serial number instead')}
                  </button>
                )}
                <p className="muted">
                  {tr('No licence yet? <0>Buy VC Writer</0>. A computer you no longer use can be freed on <1>your account page</1>.', { 0: (s) => <a href="https://vc-writer.com/purchase" target="_blank" rel="noreferrer">{s}</a>, 1: (s) => <a href="https://vc-writer.com/account" target="_blank" rel="noreferrer">{s}</a> })}
                </p>
              </>
            )}
            {error ? (
              <p className="error" role="alert">
                {error}
              </p>
            ) : null}
          </div>
        </>
      ) : null}
    </dialog>
  );
}
