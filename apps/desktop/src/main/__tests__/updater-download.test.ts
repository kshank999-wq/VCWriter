import { createHash } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import { mkdtemp, readFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

/**
 * The update download (addendum 48), against a real server on this machine
 * (from Ken, 28 November: the Mac said only *fetch failed*). A connection cut
 * part way is tried again and the file lands whole; a file that is not the
 * published one is refused and nothing is left; a refusal from the site is
 * said, not retried; and a failure says what failed.
 */

let userData = '';
vi.mock('electron', () => ({
  app: { getPath: () => userData, getVersion: () => '1.0.62', isPackaged: false, quit: () => undefined },
  shell: {},
  net: undefined,
}));
vi.mock('../device', () => ({ devicePlatform: () => 'macos' }));

const installer = Buffer.alloc(3 * 1024 * 1024, 7);
const sha = createHash('sha256').update(installer).digest('hex');
let cutNext = 0;
let downloads = 0;
let server: Server;

beforeAll(async () => {
  server = createServer((req, res) => {
    const port = (server.address() as { port: number }).port;
    if (req.url?.startsWith('/api/downloads/')) {
      if (req.headers.authorization !== 'Bearer good') {
        res.writeHead(401, { 'content-type': 'application/json' });
        return res.end(JSON.stringify({ error: 'Sign in to download VC Writer' }));
      }
      res.writeHead(200, { 'content-type': 'application/json' });
      return res.end(JSON.stringify({ url: `http://127.0.0.1:${port}/file` }));
    }
    if (req.url === '/file') {
      downloads += 1;
      res.writeHead(200, { 'content-length': String(installer.length), 'content-type': 'application/octet-stream' });
      if (cutNext > 0) {
        cutNext -= 1;
        res.write(installer.subarray(0, 1024 * 1024));
        return setTimeout(() => res.destroy(), 20);
      }
      return res.end(installer);
    }
    res.writeHead(404).end();
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  process.env['MAIN_VITE_SITE_URL'] = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
});
afterAll(() => server.close());

const load = async () => {
  userData = await mkdtemp(join(tmpdir(), 'vcw-updater-'));
  vi.resetModules();
  return import('../updater');
};

describe('downloading an update', () => {
  it('tries again when the connection is cut part way, and the file lands whole', async () => {
    const { downloadUpdate } = await load();
    cutNext = 1;
    downloads = 0;
    const seen: number[] = [];
    const got = await downloadUpdate({ accessToken: 'good', expectedSha256: sha, version: '1.0.63', onProgress: (p) => seen.push(p) });
    expect(downloads).toBe(2);
    expect((await readFile(got.path)).equals(installer)).toBe(true);
    expect(seen.at(-1)).toBe(1);
    expect((await readdir(join(userData, 'Updates'))).filter((name) => name.endsWith('.part'))).toEqual([]);
  }, 20_000);

  it('refuses a file that is not the published one, and leaves nothing', async () => {
    const { downloadUpdate } = await load();
    await expect(downloadUpdate({ accessToken: 'good', expectedSha256: 'f'.repeat(64), version: '1.0.63' })).rejects.toThrow(
      /did not match its published checksum/,
    );
    expect((await readdir(join(userData, 'Updates'))).filter((name) => /\.(dmg|part)$/.test(name))).toEqual([]);
  }, 20_000);

  it('says the site’s refusal at once rather than trying again', async () => {
    const { downloadUpdate } = await load();
    downloads = 0;
    await expect(downloadUpdate({ accessToken: 'bad', expectedSha256: sha, version: '1.0.63' })).rejects.toThrow('Sign in to download VC Writer');
    expect(downloads).toBe(0);
  });

  it('never says only "fetch failed"', async () => {
    const { networkReason } = await load();
    expect(networkReason(Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNRESET' } }))).toBe('the connection was cut off');
    expect(networkReason(new Error('net::ERR_INTERNET_DISCONNECTED'))).toBe('this computer is offline');
    expect(networkReason(Object.assign(new TypeError('fetch failed'), { cause: { code: 'UND_ERR_CONNECT_TIMEOUT' } }))).toBe('the connection timed out');
  });
});
