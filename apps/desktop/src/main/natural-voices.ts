import { createWriteStream, existsSync } from 'node:fs';
import { mkdir, open, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { app, BrowserWindow, ipcMain, net, utilityProcess, type UtilityProcess } from 'electron';
import { NATURAL_MODEL, isDamagedModel, naturalModelFiles, whyNotTheModel } from '@vcwriter/domain';
import { t } from './i18n';

/**
 * Natural voices in the main process (addendum 45): fetching the model on
 * request, removing it, and speaking a line through the utility process.
 *
 * **Fetched by themselves when VC Writer starts** (from Ken, 28 November: *it
 * needs to check if the natural voices are installed or not upon
 * installation … if it's there, then it leaves it alone unless there's some
 * type of update to it*). A Mac app is copied into Applications rather than
 * run through an installer, so nothing can happen at install time: the check
 * is made at every start instead (`ensureNaturalVoices`), which comes to the
 * same thing — a fresh install, an update to a new model, or a damaged set
 * thrown away is fetched in the background, and a good set is left alone.
 * The files go to the app's own
 * data folder, one folder per model version, and the folder only counts as
 * installed once every file has arrived — a manifest is written last — so a
 * download cut off half way is fetched again rather than half-used.
 *
 * **Each file is checked before it takes its real name**, which the manifest
 * alone could not do: a filtered network answers every request with its own
 * page, at 200 and with a length, so a complete, plausible, wrong file used
 * to pass every test here and fail hours later inside the ONNX runtime. The
 * rules are `whyNotTheModel`'s; a file that fails them is thrown away with
 * the rest of the folder, so the next attempt starts clean.
 */

export interface NaturalVoicesStatus {
  installed: boolean;
  installing: boolean;
}

export interface NaturalVoicesProgress {
  /** 0–1 across the whole download. */
  fraction: number;
  file: string;
}

/** Where a downloaded set goes: the app's own data folder. */
const folder = (): string => join(app.getPath('userData'), 'natural-voices', NATURAL_MODEL.id);
const manifest = (): string => join(folder(), 'manifest.json');

/**
 * **The set packed in the installer** (addendum 45 §12; from Ken, 5 December:
 * *it needs to be incorporated in the download package*). Beside the program,
 * read-only, checked when it was built. Absent in a development run.
 */
const packed = (): string | null =>
  app.isPackaged && process.resourcesPath ? join(process.resourcesPath, 'natural-voices', NATURAL_MODEL.id) : null;
/** Set when the packed set failed to load: a downloaded one takes over. */
let packedBad = false;
const packedReady = (): boolean => {
  const at = packed();
  return Boolean(at) && !packedBad && existsSync(join(at!, 'manifest.json'));
};
/** The set the voices are read from: a downloaded one (a repair), else the packed one. */
const inUse = (): string => (existsSync(manifest()) || !packedReady() ? folder() : packed()!);

let installing: Promise<void> | null = null;
let worker: UtilityProcess | null = null;
let nextId = 1;
const waiting = new Map<number, { resolve(samples: Float32Array): void; reject(error: Error): void }>();

export const naturalVoicesStatus = (): NaturalVoicesStatus => ({
  installed: existsSync(manifest()) || packedReady(),
  installing: installing !== null,
});

/**
 * The model's files are about 100 MB, nearly all of it the model itself, so
 * progress is weighted by bytes where the server says how many, and the small
 * style files count for little.
 */
/**
 * Look at what actually landed, before it is allowed to become the file.
 *
 * Reading only the head keeps this cheap on a ninety-megabyte model: the size
 * comes from the handle, and sixty-four bytes is more than enough to tell a
 * document from a model.
 */
const check = async (file: string, part: string, declaredLength: number | null): Promise<void> => {
  const handle = await open(part, 'r');
  try {
    const { size } = await handle.stat();
    const head = Buffer.alloc(Math.min(64, Math.max(size, 0)));
    if (head.length > 0) await handle.read(head, 0, head.length, 0);
    const why = whyNotTheModel({ file, size, declaredLength, head });
    if (why) throw new Error(why);
  } finally {
    await handle.close();
  }
};

const install = async (report: (progress: NaturalVoicesProgress) => void): Promise<void> => {
  const files = naturalModelFiles();
  const modelShare = 0.9;
  const otherShare = (1 - modelShare) / (files.length - 1);
  let done = 0;
  try {
    for (const file of files) {
      const share = file === NATURAL_MODEL.modelFile ? modelShare : otherShare;
      const target = join(folder(), file);
      await mkdir(dirname(target), { recursive: true });
      const response = await net.fetch(`${NATURAL_MODEL.repository}/${file}`);
      if (!response.ok || !response.body) throw new Error(t('Could not fetch {file} ({status})', { file, status: response.status }));
      const length = Number(response.headers.get('content-length') ?? 0);
      let received = 0;
      const body = Readable.fromWeb(response.body as never);
      body.on('data', (chunk: Buffer) => {
        received += chunk.length;
        if (length > 0) report({ fraction: done + share * Math.min(received / length, 1), file });
      });
      await pipeline(body, createWriteStream(`${target}.part`));
      // Checked while it is still `.part`, so a block page never holds the
      // name the engine will later open.
      await check(file, `${target}.part`, length > 0 ? length : null);
      await rename(`${target}.part`, target);
      done += share;
      report({ fraction: done, file });
    }
    await writeFile(manifest(), JSON.stringify({ model: NATURAL_MODEL.id, files, installedAt: new Date().toISOString() }));
  } catch (error) {
    // Nothing half-written is left behind. Without this the next attempt
    // finds files it has no reason to doubt and no manifest, and the writer
    // is left re-downloading around whatever is already wrong.
    await rm(folder(), { recursive: true, force: true }).catch(() => undefined);
    throw error;
  }
};

/**
 * Throw the install away, so the next press fetches it again.
 *
 * The reason this exists: a damaged model fails identically for ever, and
 * every screen that offers the voice believes it is installed, because the
 * manifest says so. Nothing short of deleting the folder by hand got out of
 * that, and nothing on screen said so.
 */
const discard = async (): Promise<void> => {
  stopWorker();
  await rm(folder(), { recursive: true, force: true }).catch(() => undefined);
};

const stopWorker = (): void => {
  worker?.kill();
  worker = null;
  for (const pending of waiting.values()) pending.reject(new Error(t('Natural voices were stopped')));
  waiting.clear();
};

const ensureWorker = (): UtilityProcess => {
  if (worker) return worker;
  const child = utilityProcess.fork(join(__dirname, 'natural-voices-worker.js'), [inUse()], {
    serviceName: 'VC Writer natural voices',
  });
  child.on('message', (message: { id: number; samples?: Float32Array; error?: string; cancelled?: boolean }) => {
    const pending = waiting.get(message.id);
    if (!pending) return;
    waiting.delete(message.id);
    if (message.cancelled) {
      pending.reject(new Error(CANCELLED));
      return;
    }
    if (message.samples) {
      pending.resolve(message.samples);
      return;
    }
    const reason = message.error ?? t('The voice could not be generated');
    // A model that will not parse will not parse the next time either. Saying
    // "protobuf parsing failed" to a writer who asked for George is no use to
    // them: the files are damaged, the only cure is to fetch them again, and
    // the app can do that without being asked to.
    if (isDamagedModel(reason)) {
      pending.reject(
        new Error(t('The voice files on this computer were damaged, so they are being downloaded again. Press Read aloud once they are back.')),
      );
      // Thrown away and fetched again at once (from Ken, 4 December: *the
      // voices aren't working for read aloud*): nobody should have to delete a
      // folder by hand, or know to choose the voice again.
      if (inUse() !== folder()) {
        // The packed set itself would not load: a download takes over.
        packedBad = true;
        stopWorker();
        void fetchVoices().catch(() => undefined);
      } else {
        void discard().then(() => fetchVoices().catch(() => undefined));
      }
      return;
    }
    pending.reject(new Error(reason));
  });
  child.on('exit', () => {
    if (worker === child) stopWorker();
  });
  worker = child;
  return child;
};

/** Said for a line dropped because its reading was stopped; never shown. */
export const CANCELLED = 'cancelled';

/** Drop every line not yet started: the reading that asked for them has stopped. */
export const cancelNatural = (): void => {
  worker?.postMessage({ cancel: true });
};

/** Load the model now, so the first line read is not spent loading it. */
export const warmNatural = (): void => {
  if (naturalVoicesStatus().installed) ensureWorker().postMessage({ warm: true });
};

export const speakNatural = (text: string, voice: string, speed: number): Promise<Float32Array> => {
  if (!naturalVoicesStatus().installed) return Promise.reject(new Error(t('Natural voices are not installed')));
  const id = nextId++;
  return new Promise((resolve, reject) => {
    waiting.set(id, { resolve, reject });
    ensureWorker().postMessage({ id, text, voice, speed: Math.min(Math.max(speed, 0.5), 2) });
  });
};

/** Every window hears how far the voices have got, and when they are ready. */
const broadcast = (channel: string, payload?: unknown): void => {
  for (const window of BrowserWindow.getAllWindows()) {
    if (!window.isDestroyed()) window.webContents.send(channel, payload);
  }
};

/** One download at a time, whoever asked for it; every window is told how it goes. */
const fetchVoices = (): Promise<void> => {
  installing ??= install((progress) => broadcast('naturalVoices:progress', progress)).finally(() => {
    installing = null;
    // Arrived or failed, every window looks again: no progress bar is left half way.
    broadcast('naturalVoices:changed');
  });
  return installing;
};

/**
 * **At every start**: the voices this build reads with are on the computer,
 * or they are fetched now, in the background. A folder left by an earlier
 * model (a new voice model ships in an update) is cleared away; a good set of
 * the current one is left alone. A failure here (offline) is quiet: the next
 * start tries again, and Read back offers the download where it is asked for.
 */
export const ensureNaturalVoices = async (): Promise<void> => {
  const root = join(app.getPath('userData'), 'natural-voices');
  for (const name of await readdir(root).catch(() => [] as string[])) {
    if (name !== NATURAL_MODEL.id) await rm(join(root, name), { recursive: true, force: true }).catch(() => undefined);
  }
  // Packed in the installer and nothing downloaded over it: nothing to fetch.
  if (!existsSync(manifest()) && packedReady()) return;
  if (naturalVoicesStatus().installed) {
    // Installed is not the same as sound: a set fetched before the download
    // was checked can be a web page or a cut-off file under the right name,
    // and fails only when a voice is asked for. Read the same way a fresh
    // download is read, and fetched again if it fails.
    if (!(await installedLooksSound())) {
      await discard();
      await fetchVoices().catch(() => undefined);
    }
    return;
  }
  await fetchVoices().catch(() => undefined);
};

/** The smallest the 8-bit model can be (it is about 92 MB): anything less was cut off. */
const MODEL_AT_LEAST = 60 * 1024 * 1024;

const installedLooksSound = async (): Promise<boolean> => {
  try {
    for (const file of naturalModelFiles()) {
      const path = join(folder(), file);
      const handle = await open(path, 'r');
      try {
        const { size } = await handle.stat();
        const head = Buffer.alloc(Math.min(64, Math.max(size, 0)));
        if (head.length > 0) await handle.read(head, 0, head.length, 0);
        if (whyNotTheModel({ file, size, declaredLength: null, head })) return false;
        if (file === NATURAL_MODEL.modelFile && size < MODEL_AT_LEAST) return false;
      } finally {
        await handle.close();
      }
    }
    return true;
  } catch {
    // A file missing from a set that says it is complete.
    return false;
  }
};

const result = async <T>(work: () => Promise<T> | T): Promise<{ ok: boolean; data?: T; error?: string }> => {
  try {
    return { ok: true, data: await work() };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
};

export const registerNaturalVoiceHandlers = (): void => {
  ipcMain.handle('naturalVoices:status', () => result(() => naturalVoicesStatus()));

  ipcMain.handle('naturalVoices:install', () =>
    result(async () => {
      // Joins the one started at start-up, if it is still going.
      if (!naturalVoicesStatus().installed) await fetchVoices();
      return naturalVoicesStatus();
    }),
  );

  ipcMain.handle('naturalVoices:remove', () =>
    result(async () => {
      stopWorker();
      await rm(join(app.getPath('userData'), 'natural-voices'), { recursive: true, force: true });
      return naturalVoicesStatus();
    }),
  );

  ipcMain.handle('naturalVoices:speak', (_event, input: { text: string; voice: string; speed: number }) =>
    result(async () => {
      const samples = await speakNatural(String(input.text), String(input.voice), Number(input.speed) || 1);
      return { samples, sampleRate: NATURAL_MODEL.sampleRate };
    }),
  );

  ipcMain.handle('naturalVoices:cancel', () => result(() => cancelNatural()));
  ipcMain.handle('naturalVoices:warm', () => result(() => warmNatural()));
  /**
   * **One voice at a time, in every window** (from Ken, 6 December: *it
   * starts reading both paragraphs over each other*). A window that starts
   * reading tells the others, and whatever they were reading stops.
   */
  ipcMain.handle('naturalVoices:claim', (event) =>
    result(() => {
      for (const window of BrowserWindow.getAllWindows()) {
        if (!window.isDestroyed() && window.webContents.id !== event.sender.id) window.webContents.send('naturalVoices:claimed');
      }
    }),
  );

  app.on('will-quit', stopWorker);
};

