import { t } from './i18n';

/**
 * **A yes-or-no question, in the system's own dialog** (from Ken, December
 * 2026: after *Edit here anyway* a scene's name froze and its caret kept
 * vanishing, on Windows). The page's `confirm()` and `alert()` block the page
 * inside a dialog Electron draws for it, and text boxes can come back from one
 * without a caret; in the desktop program the question is asked by the host
 * and the keyboard handed back. The browser preview has no host and asks as a
 * page does.
 */
export const ask = async (message: string, options: { detail?: string; yes?: string; no?: string } = {}): Promise<boolean> => {
  const yes = options.yes ?? t('OK');
  const no = options.no ?? t('Cancel');
  if (window.vcwriter?.ask) return window.vcwriter.ask({ message, ...(options.detail ? { detail: options.detail } : {}), yes, no });
  return window.confirm(options.detail ? `${message}\n\n${options.detail}` : message);
};

/** A notice with one button, the same way. */
export const tell = async (message: string): Promise<void> => {
  if (window.vcwriter?.ask) {
    await window.vcwriter.ask({ message, yes: t('OK'), no: '' });
    return;
  }
  window.alert(message);
};
