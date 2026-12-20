import { app, dialog, type BrowserWindow } from 'electron';
import { t } from './i18n';

/**
 * **Closing VC Writer asks first** (from Ken, December 2026: *I keep
 * accidentally closing VC Writer … it needs to ask me, are you sure do you want
 * to close this? Even though it's saving along the way, say this will close the
 * program*). On a Mac the red button beside a full-screen beat sits where a
 * writer reaches for something else.
 *
 * The workspace window's close, from its button, Cmd+Q or Alt+F4, asks once;
 * Cancel is the default, so a stray Return keeps the program open. Yes closes
 * the program, on a Mac too, where closing the last window would otherwise
 * leave it running without a window. The updater lets the program go without
 * asking, since the writer asked for the update to be installed.
 */

let allowed = false;

/** Close without asking from here on: the writer said yes, or an update is installing. */
export const allowClose = (): void => {
  allowed = true;
};

export const guardClose = (window: BrowserWindow): void => {
  window.on('close', (event) => {
    if (allowed) return;
    const choice = dialog.showMessageBoxSync(window, {
      type: 'question',
      buttons: [t('Close VC Writer'), t('Cancel')],
      defaultId: 1,
      cancelId: 1,
      message: t('Close VC Writer?'),
      detail: t('Your writing is saved as you go. This closes the program.'),
    });
    if (choice !== 0) {
      event.preventDefault();
      return;
    }
    allowed = true;
    // A Mac keeps a program running with no window; the writer asked to close it.
    if (process.platform === 'darwin') setImmediate(() => app.quit());
  });
};
