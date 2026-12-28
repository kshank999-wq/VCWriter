import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import Satellite from './Satellite';
import { RoomProvider } from './room';
import type { PaneKey } from './panes';
import './styles.css';
import './workspace.css';
import { loadInstalledPacks } from './i18n';
import { installColumnDividers, installFloatingWindows } from './floating-windows';

const container = document.getElementById('root');
if (!container) throw new Error('Renderer root element is missing');

/**
 * Renderer crashes go to the main process, which decides whether to send them
 * (spec §14). The renderer never posts anything itself: it has no session
 * token, and the opt-in setting lives on the other side of the bridge, so a
 * report can only leave this machine through code that has checked it.
 */
const forward = (name: string, message: string, stack: string): void => {
  void window.vcwriter?.reportError({ name, message, stack }).catch(() => undefined);
};

window.addEventListener('error', (event) => {
  forward(event.error?.name ?? 'Error', event.error?.message ?? event.message, event.error?.stack ?? '');
});

window.addEventListener('unhandledrejection', (event) => {
  const reason = event.reason;
  forward(
    reason instanceof Error ? reason.name : 'UnhandledRejection',
    reason instanceof Error ? reason.message : String(reason ?? ''),
    reason instanceof Error ? (reason.stack ?? '') : '',
  );
});

/**
 * One bundle, two kinds of window (addendum 02 §8). Without `?pane=` this is
 * the workspace, which owns the project; with it, the window holds that one
 * section and edits the workspace's project over the link.
 */
const pane = new URLSearchParams(window.location.search).get('pane');

/**
 * **Room for the Mac's window buttons** (from Ken, 4 December: *need to fix
 * the overlap*). A Mac window here hides its title bar and keeps the red,
 * yellow and green buttons over the top-left corner of the page, where the
 * wordmark and the rooms' names were drawn under them. Said on the page, so
 * the styles can leave that corner clear.
 */
document.documentElement.dataset['platform'] = window.vcwriter?.menu?.native?.() ? 'mac' : 'other';
document.documentElement.dataset['window'] = pane ? 'pane' : 'workspace';

// Every window over the program moves and stretches (from Ken); not a section in a window of its own.
if (!pane) installFloatingWindows();
// Every dividing line drags, in a window of its own too (from Ken).
installColumnDividers();

/**
 * The installed language packs are read before the first screen, so a writer
 * who chose one opens in it rather than in English for a moment (addendum 49
 * §13). Should reading them stall, the screen does not wait past a second.
 */
void Promise.race([loadInstalledPacks(), new Promise((done) => setTimeout(done, 1000))]).then(() =>
  createRoot(container).render(
  // The room wraps both kinds of window: a section pushed onto a second
  // monitor draws the same colours as the workspace it came from.
  <React.StrictMode>
    <RoomProvider>{pane ? <Satellite pane={pane as PaneKey} /> : <App />}</RoomProvider>
  </React.StrictMode>,
  ),
);
