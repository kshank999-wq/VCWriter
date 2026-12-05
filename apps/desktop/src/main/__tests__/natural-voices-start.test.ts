import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, truncate, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { NATURAL_MODEL, naturalModelFiles } from '@vcwriter/domain';

/**
 * The natural voices at every start (addendum 45 §11; from Ken, 28 November:
 * a Mac app is dropped into Applications, so nothing installs the voices —
 * check every time it starts, leave a good set alone, fetch what is missing).
 */

let userData = '';
let packaged = false;
const sent: string[] = [];
const fetchMock = vi.fn(async () => {
  throw new Error('offline');
});
vi.mock('electron', () => ({
  app: { getPath: () => userData, on: () => undefined, get isPackaged() { return packaged; } },
  ipcMain: { handle: () => undefined },
  net: { fetch: (...args: unknown[]) => fetchMock(...(args as [])) },
  utilityProcess: { fork: () => undefined },
  BrowserWindow: {
    getAllWindows: () => [{ isDestroyed: () => false, webContents: { send: (channel: string) => sent.push(channel) } }],
  },
}));

const load = async () => {
  userData = await mkdtemp(join(tmpdir(), 'vcw-voices-'));
  vi.resetModules();
  fetchMock.mockClear();
  sent.length = 0;
  return import('../natural-voices');
};

describe('the voices at start-up', () => {
  /** A set as a good download leaves it: every file, the model its full size. */
  const install = async (model: 'good' | 'web page' | 'cut off') => {
    const here = join(userData, 'natural-voices', NATURAL_MODEL.id);
    for (const file of naturalModelFiles()) {
      const path = join(here, file);
      await mkdir(join(path, '..'), { recursive: true });
      if (file === NATURAL_MODEL.modelFile) {
        await writeFile(path, model === 'web page' ? '<!doctype html><title>Blocked</title>' : 'ONNX');
        if (model !== 'web page') await truncate(path, model === 'good' ? 92 * 1024 * 1024 : 4 * 1024 * 1024);
      } else {
        await writeFile(path, '{"ok":true}');
      }
    }
    await writeFile(join(here, 'manifest.json'), '{}');
    return here;
  };

  it('leaves a good set alone', async () => {
    const { ensureNaturalVoices } = await load();
    await install('good');
    await ensureNaturalVoices();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('throws a damaged set away and fetches it again, without being asked (from Ken)', async () => {
    for (const damage of ['web page', 'cut off'] as const) {
      const { ensureNaturalVoices } = await load();
      const here = await install(damage);
      await ensureNaturalVoices();
      expect(fetchMock).toHaveBeenCalled();
      expect(existsSync(join(here, 'manifest.json'))).toBe(false);
    }
  });

  it('fetches a missing set by itself, quietly if offline, and tells the windows', async () => {
    const { ensureNaturalVoices } = await load();
    await ensureNaturalVoices();
    expect(fetchMock).toHaveBeenCalled();
    expect(sent).toContain('naturalVoices:changed');
  });

  it('clears away an earlier model’s folder', async () => {
    const { ensureNaturalVoices } = await load();
    const old = join(userData, 'natural-voices', 'some-older-model');
    await mkdir(old, { recursive: true });
    await ensureNaturalVoices();
    expect(existsSync(old)).toBe(false);
  });

  it('reads the voices packed in the installer, and fetches nothing (from Ken)', async () => {
    const { ensureNaturalVoices, naturalVoicesStatus } = await load();
    const resources = await mkdtemp(join(tmpdir(), 'vcw-resources-'));
    const inside = join(resources, 'natural-voices', NATURAL_MODEL.id);
    await mkdir(inside, { recursive: true });
    await writeFile(join(inside, 'manifest.json'), '{}');
    const was = process.resourcesPath;
    Object.defineProperty(process, 'resourcesPath', { value: resources, configurable: true });
    packaged = true;
    try {
      expect(naturalVoicesStatus().installed).toBe(true);
      await ensureNaturalVoices();
      expect(fetchMock).not.toHaveBeenCalled();
    } finally {
      packaged = false;
      Object.defineProperty(process, 'resourcesPath', { value: was, configurable: true });
    }
  });
});
