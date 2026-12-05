import { t } from '../i18n';
import { LicensePanel } from "./LicensePanel";
import { SignInForm } from "./SignInForm";
import { ReportingPanel } from "./ReportingPanel";
import type { AccountStatus } from "../../preload/index";

interface AccountPanelProps {
  status: AccountStatus;
  onSignedIn(status: AccountStatus): void;
  onSignOut(): void;
}

/**
 * Sign-in for sync (spec §11, §12.1).
 *
 * A six-digit code typed into the app: no browser round trip, no protocol
 * handler to register per platform, and no password for VC Writer to be
 * responsible for. Sync is optional — the panel says so, because a writer who
 * never signs in still has a complete application.
 */
export function AccountPanel({
  status,
  onSignedIn,
  onSignOut,
}: AccountPanelProps) {
  if (!status.configured) {
    return (
      <>
        <div className="account">
          <h2>{t('Sync is not set up in this build')}</h2>
          <p className="muted">
            {t('VC Writer works fully without it — your projects are files on this computer. Sync and VC Writer Notes need the Supabase keys to be present when the app is built.')}
          </p>
        </div>
        <ReportingPanel />
      </>
    );
  }

  if (status.signedIn) {
    return (
      <>
        <div className="account">
          <h2>{t('Signed in')}</h2>
          <p className="muted">{status.email}</p>
          <p className="muted">
            {t('Notes captured on your phone appear here for review. Nothing is added to a project until you approve it.')}
          </p>
          <button type="button" onClick={onSignOut}>
            {t('Sign out')}
          </button>
        </div>
        <LicensePanel />
        <ReportingPanel />
      </>
    );
  }

  return (
    <>
      <div className="account">
        <h2>{t('Sign in')}</h2>
        <p className="muted">
          {t('Signing in activates this computer, syncs this project and brings in notes captured on your phone. Your projects stay files on this computer either way.')}
        </p>

        <SignInForm onSignedIn={onSignedIn} />
      </div>
      <ReportingPanel />
    </>
  );
}
