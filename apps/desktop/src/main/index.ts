import { app, BrowserWindow, shell } from 'electron';
import { join } from 'node:path';
import { registerIpcHandlers } from './ipc';
import { attachEditMenu, registerSpellingHandlers } from './edit-menu';
import { ensureNaturalVoices, registerNaturalVoiceHandlers } from './natural-voices';
import { registerSpeechHandlers } from './speech';
import { restoreSession } from './cloud';
import { installCrashHandlers } from './reporting';
import { createWindowRegistry } from './windows';
import { guardClose } from './close-guard';

/**
 * Electron main process.
 *
 * Windows and macOS run the same shell (spec §14: one shared domain model and
 * product logic, not a fork per platform); only window chrome and lifecycle
 * conventions differ.
 */

/**
 * Page margin boxes (`@page { @top-left … }`), which a document's headers,
 * footers and page numbers print in (addendum 42 §15). Chromium 130, under
 * this Electron, has them built and behind this switch; Chrome turned them on
 * by default in 131. Set before the app is ready, as switches must be.
 */
app.commandLine.appendSwitch('enable-blink-features', 'PageMarginBoxes');

let mainWindow: BrowserWindow | null = null;

const isDevelopment = !app.isPackaged;

/**
 * The windows sections have been moved into (addendum 02 §8). It is created
 * once and outlives any particular workspace window, so a section can be told
 * that the workspace closed rather than being left editing nothing.
 */
const panes = createWindowRegistry({
  getWorkspace: () => mainWindow,
  onChanged: (open) => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('panes:changed', open);
  },
  isDevelopment,
});

const createWindow = (): void => {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 960,
    minHeight: 640,
    show: false,
    backgroundColor: '#0b0b0d',
    // macOS gets the inset traffic lights; Windows keeps its standard frame.
    ...(process.platform === 'darwin' ? { titleBarStyle: 'hiddenInset' as const } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      // The renderer is untrusted: no Node, no remote module, isolated
      // context, and the OS-level sandbox on. The preload needs nothing but
      // `contextBridge` and `ipcRenderer` — the built bundle requires only
      // `electron` — so there is no reason to run the renderer unsandboxed.
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  // Spelling suggestions and Cut, Copy, Paste on a right-click in writing.
  attachEditMenu(mainWindow);
  guardClose(mainWindow);
  mainWindow.on('ready-to-show', () => mainWindow?.show());
  mainWindow.on('closed', () => {
    mainWindow = null;
    // The workspace holds the document; a section on another monitor is a
    // window onto it. With the workspace gone there is nothing for them to
    // edit and nothing to save them, so they go too.
    panes.closeAll();
  });

  // External links open in the browser, never inside the app window.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url);
    return { action: 'deny' };
  });

  const devServerUrl = process.env['ELECTRON_RENDERER_URL'];
  if (isDevelopment && devServerUrl) {
    void mainWindow.loadURL(devServerUrl);
  } else {
    void mainWindow.loadFile(join(__dirname, '../renderer/index.html'));
  }
};

// Installed before anything else runs, so a failure during startup is still
// reported. It sends nothing unless the writer has opted in (spec §14).
installCrashHandlers();

app.whenReady().then(() => {
  registerIpcHandlers(() => mainWindow, panes);
  registerSpellingHandlers();
  registerNaturalVoiceHandlers();
  registerSpeechHandlers();
  createWindow();

  // A stored session is restored in the background: signing in should last
  // between launches, and failing to restore it must not delay the window.
  void restoreSession().catch(() => undefined);

  // The natural voices, checked at every start and fetched if missing,
  // damaged or replaced by a new model (addendum 45 §11). A Mac app has no
  // install step to do it in; a little after the window, so it never slows it.
  setTimeout(() => void ensureNaturalVoices().catch(() => undefined), 4000);

  app.on('activate', () => {
    // macOS convention: clicking the dock icon reopens a window.
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  // Windows and Linux quit with the last window; macOS keeps the app running.
  if (process.platform !== 'darwin') app.quit();
});
