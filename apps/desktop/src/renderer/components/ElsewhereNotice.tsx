import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { t } from '../i18n';
import type { ProjectElsewhere } from '../use-project';

/**
 * **Why this window will not take a keystroke, when the reason is another
 * computer** (addendum 29 §12, from Ken: *if you're working off of a Google
 * Drive and you have multiple copies on different computers … I want to make
 * sure I'm not overwriting on one computer or another the latest version*).
 *
 * The lapse's bar (WritingNotice) in its refusing state, because it is the same
 * news — read-only, and why — and it cannot be dismissed for the same reason:
 * it is the explanation of a window that will not type.
 *
 * - **Open elsewhere.** *Check again* once it is closed there; *Edit here
 *   anyway* for a computer the writer knows is closed (one that crashed, or
 *   slept with the project open), after saying what it means.
 * - **Saved elsewhere since.** *Open the latest*, after saying that writing
 *   here not yet saved is not kept; *Save a copy* keeps it first.
 */
export function ElsewhereNotice({
  elsewhere,
  unsaved,
  onClaim,
  onSaveCopy,
  refused = 0,
}: {
  elsewhere: ProjectElsewhere | null;
  unsaved: boolean;
  /** Edits refused so far; each one flashes the bar (the key restarts the animation). */
  refused?: number;
  onClaim: (force: boolean) => void;
  onSaveCopy: () => void;
}) {
  // The beat's writer is a modal dialog: drawn over everything else, and
  // nothing outside it can be pressed. So the bar goes inside whichever modal
  // is open, and into the page's body when none is.
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (!elsewhere) return;
    const find = () => {
      const modals = [...document.querySelectorAll('dialog')].filter((dialog) => dialog.matches(':modal'));
      setHost(modals[modals.length - 1] ?? document.body);
    };
    find();
    const watch = new MutationObserver(find);
    watch.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['open'] });
    return () => watch.disconnect();
  }, [elsewhere]);
  if (!elsewhere) return null;
  const by = elsewhere.heldBy;
  const computer = by?.computer || t('another computer');

  const said =
    elsewhere.why === 'changed'
      ? t('Read-only: this project was saved somewhere else after you opened it here, so saving here would overwrite the latest work.')
      : by?.sameComputer
        ? t('Read-only: this project is already open in another VC Writer window on this computer.')
        : t('Read-only: this project is open on {computer}. Close it there, then Check again, so neither computer saves over the other.', {
            computer,
          });
  const kept = unsaved ? ` ${t('What you wrote here since the last save is still here: Save a copy to keep it.')}` : '';

  const openLatest = () => {
    if (unsaved && !window.confirm(t('Open the latest? What you wrote here since the last save will not be kept. Save a copy first to keep it.'))) return;
    onClaim(false);
  };
  const editAnyway = () => {
    const question = by?.sameComputer
      ? t('Edit here anyway? Only do this if the other VC Writer window is closed. If it is still open, it will stop saving.')
      : t('Edit here anyway? Only do this if VC Writer is closed on {computer}, or it crashed there. If it is still open there, it will stop saving.', {
          computer,
        });
    if (window.confirm(question)) onClaim(true);
  };

  if (!host) return null;
  return createPortal(
    <p key={refused} className={`notice banner writing-notice lapsed elsewhere-notice${refused > 0 ? ' refused' : ''}`} role="alert">
      <span>
        {said}
        {kept}
      </span>
      <span className="notice-acts">
        {elsewhere.why === 'changed' ? (
          <button type="button" className="ghost" onClick={openLatest}>
            {t('Open the latest')}
          </button>
        ) : (
          <>
            <button type="button" className="ghost" onClick={() => onClaim(false)}>
              {t('Check again')}
            </button>
            <button type="button" className="ghost" onClick={editAnyway}>
              {t('Edit here anyway')}
            </button>
          </>
        )}
        {unsaved || elsewhere.why === 'changed' ? (
          <button type="button" className="ghost" onClick={onSaveCopy}>
            {t('Save a copy')}
          </button>
        ) : null}
      </span>
    </p>,
    host,
  );
}
