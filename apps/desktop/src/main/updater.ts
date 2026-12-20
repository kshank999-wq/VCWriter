import { app, net, shell } from 'electron';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { constants, createWriteStream } from 'node:fs';
import { access, chmod, mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import {
  checksumMatches,
  decideUpdate,
  updateFailureReason,
  updateOutcome,
  type PublishedBuild,
  type UpdateDecision,
} from '@vcwriter/domain';
import { devicePlatform } from './device';
import { macBundleOf, macInstallScript, WINDOWS_INSTALL_ARGS } from './update-install';
import { t } from './i18n';
import { allowClose } from './close-guard';

/**
 * **Updates, as VC Composer does them** (spec §3.3, addendum 48).
 *
 *  - **Check**: `/api/releases` (no sign-in) says whether a newer build is
 *    published for this platform.
 *  - **Download**: through the account (`/api/downloads/<platform>`, a
 *    short-lived link — §19 forbids a permanent public installer URL), into
 *    the app's own Updates folder. The bytes must match the SHA-256 the
 *    catalogue recorded, or they are deleted before anything can run them.
 *  - **Install and restart**: Windows runs the signed installer silently over
 *    this copy and opens the new one; macOS replaces the app from the disk
 *    image once this copy has quit, then opens it (`update-install.ts`).
 *  - **Remembered**: a downloaded update waits in the Updates folder and goes
 *    in at the next start when it could not go in now; the start after an
 *    install says whether it went in, and if not, why.
 */

const SITE_URL = process.env['MAIN_VITE_SITE_URL'] ?? 'https://vc-writer.com';

export interface UpdateStatus {
  decision: UpdateDecision;
  currentVersion: string;
}

/** What the start-up asks: the setting, a download waiting, and how the last install went. */
export interface UpdateState {
  currentVersion: string;
  automatic: boolean;
  /** A downloaded, verified update not yet installed. */
  ready: string | null;
  /** The last install, reported once at the start after it. */
  report: { outcome: 'installed' | 'failed'; version: string; reason: string | null; log: string | null; installer: boolean } | null;
}

interface StoredState {
  automatic?: boolean;
  ready?: { path: string; version: string } | null;
  tried?: { path: string; version: string } | null;
}

const folder = (): string => join(app.getPath('userData'), 'Updates');
const stateFile = (): string => join(folder(), 'state.json');
const logFile = (): string => join(folder(), 'install.log');

const readState = async (): Promise<StoredState> => {
  try {
    return JSON.parse(await readFile(stateFile(), 'utf8')) as StoredState;
  } catch {
    return {};
  }
};

const writeState = async (next: StoredState): Promise<void> => {
  await mkdir(folder(), { recursive: true });
  await writeFile(stateFile(), JSON.stringify(next, null, 2));
};

const exists = async (path: string): Promise<boolean> => {
  try {
    return (await stat(path)).isFile();
  } catch {
    return false;
  }
};

const osVersion = (): string | null => {
  // Electron reports the OS release; on macOS that is already the marketing
  // version, on Windows it is the build number, which is what release rows use.
  const release = process.getSystemVersion?.();
  return typeof release === 'string' && release.length > 0 ? release : null;
};

/**
 * **Asking the network the way the app's windows do** (from Ken, 28 November:
 * on the Mac, Check for Updates said only *fetch failed*). Node's own `fetch`
 * in the main process keeps its own connection rules — not the Mac's or
 * Windows' proxy settings or trusted certificates, a ten-second limit on
 * connecting — and says nothing but *fetch failed* when any of them trips.
 * Electron's `net.fetch` is Chromium's network, the one the browser and the
 * app's windows use. Where `net` is not there (the tests), plain `fetch`.
 */
const request = (url: string, init?: RequestInit): Promise<Response> =>
  typeof net?.fetch === 'function' ? net.fetch(url, init) : fetch(url, init);

/** Why a request failed, in words that say which part and why (never just *fetch failed*). */
export const networkReason = (cause: unknown): string => {
  const error = cause as { message?: string; code?: string; cause?: { code?: string; message?: string } } | null;
  const code = error?.cause?.code ?? error?.code ?? '';
  const detail = error?.cause?.message ?? error?.message ?? String(cause);
  const plain: Record<string, string> = {
    ENOTFOUND: t('the address could not be found — is this computer online?'),
    ECONNRESET: t('the connection was cut off'),
    ECONNREFUSED: t('the connection was refused'),
    ETIMEDOUT: t('the connection timed out'),
    UND_ERR_CONNECT_TIMEOUT: t('the connection timed out'),
    UND_ERR_SOCKET: t('the connection was cut off'),
  };
  if (plain[code]) return plain[code]!;
  if (/ERR_INTERNET_DISCONNECTED/.test(detail)) return t('this computer is offline');
  if (/ERR_NAME_NOT_RESOLVED/.test(detail)) return t('the address could not be found — is this computer online?');
  if (/ERR_CONNECTION_(RESET|CLOSED|ABORTED)|terminated/i.test(detail)) return t('the connection was cut off');
  if (/ERR_TIMED_OUT|timed out/i.test(detail)) return t('the connection timed out');
  if (/CERT|certificate/i.test(detail)) return t('the secure connection could not be checked');
  return code ? `${detail} (${code})` : detail;
};

/** Tries a few times, a little apart: a dropped connection is usually the network, not the update. */
const attempts = async <T>(work: (attempt: number) => Promise<T>, tries = 3): Promise<T> => {
  let last: unknown;
  for (let attempt = 1; attempt <= tries; attempt += 1) {
    try {
      return await work(attempt);
    } catch (cause) {
      last = cause;
      // A refusal (no licence, no build, a checksum that does not match) is an answer, not a dropped line.
      if ((cause as { final?: boolean })?.final) throw cause;
      if (attempt < tries) await new Promise((resolve) => setTimeout(resolve, 1500 * attempt));
    }
  }
  throw last;
};

/** An error that retrying will not change. */
const refusal = (message: string): Error => Object.assign(new Error(message), { final: true });

export const checkForUpdate = async (): Promise<UpdateStatus> => {
  const platform = devicePlatform();
  const currentVersion = app.getVersion();
  if (!platform) return { decision: { action: 'no_build' }, currentVersion };

  let payload: { builds?: PublishedBuild[] };
  try {
    payload = await attempts(async () => {
      const response = await request(`${SITE_URL}/api/releases`);
      if (!response.ok) throw new Error(`it answered ${response.status}`);
      return (await response.json()) as { builds?: PublishedBuild[] };
    });
  } catch (cause) {
    throw new Error(t('vc-writer.com could not be asked about updates: {reason}.', { reason: networkReason(cause) }));
  }
  return {
    decision: decideUpdate({ currentVersion, platform, osVersion: osVersion(), builds: payload.builds ?? [] }),
    currentVersion,
  };
};

/** Begins a refusal that only signing in can answer; the window offers Sign in for it. */
export const NEEDS_SIGN_IN = '[sign-in]';

export interface DownloadedUpdate {
  path: string;
  version: string;
  verified: boolean;
}

/**
 * Fetch the installer through the entitlement-checked download endpoint,
 * reporting progress, and verify it before it is ever run. A verified download
 * is remembered, so it can go in at the next start if not now.
 */
export const downloadUpdate = async (input: {
  /** The signed-in account's token, where there is one. */
  accessToken: string | null;
  /** This computer: an activated one downloads on its licence alone (addendum 48). */
  deviceFingerprint: string | null;
  expectedSha256: string;
  version: string;
  onProgress?: (fraction: number) => void;
}): Promise<DownloadedUpdate> => {
  const platform = devicePlatform();
  if (!platform) throw new Error(t('This platform has no published builds.'));

  // Already here and checked: nothing to fetch again.
  const state = await readState();
  if (state.ready?.version === input.version && (await exists(state.ready.path))) {
    const bytes = await readFile(state.ready.path);
    if (checksumMatches(input.expectedSha256, createHash('sha256').update(bytes).digest('hex'))) {
      input.onProgress?.(1);
      return { path: state.ready.path, version: input.version, verified: true };
    }
  }

  // One installer kept at a time: the old ones are only disk space.
  await mkdir(folder(), { recursive: true });
  for (const name of await readdir(folder())) {
    if (/\.(exe|dmg|part)$/i.test(name)) await rm(join(folder(), name), { force: true });
  }
  const extension = platform === 'windows' ? 'exe' : 'dmg';
  const path = join(folder(), `VC-Writer-${input.version}.${extension}`);
  const partial = `${path}.part`;

  /**
   * Straight to disk, checked as it arrives: an installer is hundreds of
   * megabytes, and holding it in memory first is how a download runs a
   * computer short. It is a `.part` until the checksum matches, so nothing
   * half-fetched or wrong is ever left looking like an installer.
   */
  const fetchOnce = async (): Promise<void> => {
    // A fresh link each try: the signed one lasts minutes.
    /**
     * Signed in, the account answers; otherwise — or where the account says
     * no — this computer's own activation does (from Ken: *if you have a valid
     * serial number that checks, it should just* update). Only a computer that
     * is neither is told to sign in.
     */
    const ask = async (how: 'account' | 'computer'): Promise<Response> => {
      try {
        return how === 'account'
          ? await request(`${SITE_URL}/api/downloads/${platform}`, { headers: { authorization: `Bearer ${input.accessToken}` } })
          : await request(`${SITE_URL}/api/downloads/${platform}`, {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ deviceFingerprint: input.deviceFingerprint }),
            });
      } catch (cause) {
        throw new Error(t('vc-writer.com could not be reached for the download: {reason}', { reason: networkReason(cause) }));
      }
    };
    let authorised = input.accessToken ? await ask('account') : null;
    if ((!authorised || authorised.status === 401 || authorised.status === 403) && input.deviceFingerprint) {
      const byComputer = await ask('computer');
      // The account's refusal stands only where the computer has nothing better to say.
      if (!authorised || byComputer.ok || byComputer.status !== 401) authorised = byComputer;
    }
    if (!authorised) throw refusal(`${NEEDS_SIGN_IN} ${t('Sign in to download the update.')}`);
    const payload = (await authorised.json().catch(() => null)) as { url?: string; error?: string } | null;
    if (!authorised.ok || !payload?.url) {
      const why = (authorised.status === 401 ? `${NEEDS_SIGN_IN} ` : '') + (payload?.error ?? t('The download could not be authorised ({status})', { status: authorised.status }));
      // Signed out or not licensed is an answer; a server hiccup is worth another try.
      if (authorised.status >= 400 && authorised.status < 500) throw refusal(why);
      throw new Error(why);
    }

    let installer: Response;
    try {
      installer = await request(payload.url);
    } catch (cause) {
      throw new Error(t('The update could not be downloaded: {reason}', { reason: networkReason(cause) }));
    }
    if (!installer.ok || !installer.body) throw new Error(t('The update could not be downloaded ({status})', { status: installer.status }));
    const total = Number(installer.headers.get('content-length') ?? 0);
    const hash = createHash('sha256');
    const out = createWriteStream(partial);
    const closed = new Promise<void>((resolve, reject) => {
      out.on('finish', () => resolve());
      out.on('error', reject);
    });
    let received = 0;
    try {
      const reader = installer.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        hash.update(value);
        received += value.byteLength;
        if (!out.write(value)) await new Promise<void>((resolve) => out.once('drain', () => resolve()));
        if (total > 0) input.onProgress?.(Math.min(0.999, received / total));
      }
      out.end();
      await closed;
    } catch (cause) {
      out.destroy();
      await rm(partial, { force: true });
      throw new Error(t('The download stopped part way: {reason}', { reason: networkReason(cause) }));
    }
    if (total > 0 && received < total) {
      await rm(partial, { force: true });
      throw new Error(t('The download stopped part way: the connection was cut off'));
    }
    if (!checksumMatches(input.expectedSha256, hash.digest('hex'))) {
      // What arrived is not what was published; an installer that failed its check left lying about invites running it.
      await rm(partial, { force: true });
      throw new Error(
        t('The downloaded update did not match its published checksum, so it was thrown away. Try again; if it keeps happening, download VC Writer from your account page.'),
      );
    }
    await rename(partial, path);
  };

  await attempts(fetchOnce);
  const verified = true;
  await writeState({ ...(await readState()), ready: { path, version: input.version } });
  input.onProgress?.(1);
  return { path, version: input.version, verified };
};

/** The start-up's question; reading the last install's report also clears it. */
export const updateState = async (): Promise<UpdateState> => {
  const state = await readState();
  const currentVersion = app.getVersion();
  let report: UpdateState['report'] = null;
  const tried = state.tried ?? null;
  const outcome = updateOutcome(tried?.version ?? null, currentVersion);
  if (tried && outcome !== 'none') {
    const log = await readFile(logFile(), 'utf8').catch(() => null);
    report = {
      outcome,
      version: tried.version,
      reason: log ? updateFailureReason(log) : null,
      log: log !== null ? logFile() : null,
      installer: await exists(tried.path),
    };
  }
  let ready = state.ready ?? null;
  // Installed, or gone from the folder: nothing is waiting any more.
  if (ready && (updateOutcome(ready.version, currentVersion) !== 'failed' || !(await exists(ready.path)))) ready = null;
  // A failed install is never retried by itself (that could loop); it is reported, and offered by hand.
  if (report?.outcome === 'failed') ready = null;
  if (report?.outcome === 'installed') {
    for (const name of await readdir(folder()).catch(() => [] as string[])) {
      if (/\.(exe|dmg)$/i.test(name)) await rm(join(folder(), name), { force: true });
    }
  }
  if (tried || ready !== (state.ready ?? null)) await writeState({ ...state, tried: null, ready });
  return { currentVersion, automatic: state.automatic ?? true, ready: ready?.version ?? null, report };
};

export const setAutomaticUpdates = async (on: boolean): Promise<void> => {
  await writeState({ ...(await readState()), automatic: on });
};

/**
 * **Install the waiting update and restart.** Empty on success, and the app
 * then quits for the installer; otherwise why not. On a Mac whose app folder
 * cannot be written the disk image is opened instead, for a drag.
 */
export const installUpdate = async (): Promise<string> => {
  const state = await readState();
  const ready = state.ready;
  if (!ready || !(await exists(ready.path))) return t('There is no downloaded update to install. Check for updates first.');
  if (!app.isPackaged) return t('This copy of VC Writer was not installed by an installer, so it cannot update itself.');
  const platform = devicePlatform();

  if (platform === 'windows') {
    const child = spawn(ready.path, [...WINDOWS_INSTALL_ARGS], { detached: true, stdio: 'ignore' });
    child.unref();
  } else if (platform === 'macos') {
    const bundle = macBundleOf(app.getPath('exe'));
    if (!bundle) return t('VC Writer could not find its own app to replace.');
    try {
      await access(dirname(bundle), constants.W_OK);
      await access(bundle, constants.W_OK);
    } catch {
      await shell.openPath(ready.path);
      return t('VC Writer’s folder cannot be written from here, so the disk image is open instead: drag VC Writer to {folder}, replacing the old one.', { folder: basename(dirname(bundle)) });
    }
    const script = join(folder(), 'install.sh');
    await writeFile(script, macInstallScript({ pid: process.pid, dmg: ready.path, app: bundle, log: logFile() }));
    await chmod(script, 0o755);
    spawn('/bin/bash', [script], { detached: true, stdio: 'ignore' }).unref();
  } else {
    return t('VC Writer updates itself on Windows and macOS.');
  }

  await writeState({ ...state, ready: null, tried: { path: ready.path, version: ready.version } });
  // Out of the installer's way: Windows cannot replace files the running app holds.
  allowClose();
  setTimeout(() => app.quit(), 400);
  return '';
};

/** The installer of the last update, opened by hand (after a failed install). */
export const openUpdateInstaller = async (): Promise<string> => {
  const files = (await readdir(folder()).catch(() => [] as string[])).filter((name) => /\.(exe|dmg)$/i.test(name));
  if (files.length === 0) {
    await shell.openExternal(`${SITE_URL}/account`);
    return '';
  }
  return shell.openPath(join(folder(), files[0]!));
};

/** The install log, shown in its folder. */
export const showUpdateLog = (): void => {
  shell.showItemInFolder(logFile());
};
