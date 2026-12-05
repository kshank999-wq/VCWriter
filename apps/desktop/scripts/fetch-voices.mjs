#!/usr/bin/env node
/**
 * **The natural voices, packed into the installer** (addendum 45 §12; from
 * Ken, 5 December: *the read out loud function still isn't working … it needs
 * to be incorporated in the download package*).
 *
 * Run by the release workflow before packaging: fetches every file of the
 * voice model into `voices/<model id>/`, checks each the way the app checks a
 * download (`whyNotTheModel`: not a web page, the length the server said, the
 * model at least 60 MB), and writes the manifest last. electron-builder puts
 * the folder beside the program (`extraResources`), and the app reads the
 * voices from there first. A file that fails stops the build: an installer
 * with broken voices is worse than none.
 *
 *   node scripts/fetch-voices.mjs
 */
import { mkdir, open, rename, rm, writeFile, stat } from 'node:fs/promises';
import { createWriteStream } from 'node:fs';
import { dirname, join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { NATURAL_MODEL, naturalModelFiles, whyNotTheModel } from '@vcwriter/domain';

const here = dirname(fileURLToPath(import.meta.url));
const target = join(here, '..', 'voices', NATURAL_MODEL.id);
const MODEL_AT_LEAST = 60 * 1024 * 1024;

const done = await stat(join(target, 'manifest.json')).then(() => true, () => false);
if (done) {
  console.log(`Voices already in ${target}.`);
  process.exit(0);
}

await rm(target, { recursive: true, force: true });
const files = naturalModelFiles();
for (const file of files) {
  const path = join(target, file);
  await mkdir(dirname(path), { recursive: true });
  let lastError = null;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await fetch(`${NATURAL_MODEL.repository}/${file}`);
      if (!response.ok || !response.body) throw new Error(`${file}: HTTP ${response.status}`);
      const length = Number(response.headers.get('content-length') ?? 0);
      await pipeline(Readable.fromWeb(response.body), createWriteStream(`${path}.part`));
      const handle = await open(`${path}.part`, 'r');
      const { size } = await handle.stat();
      const head = Buffer.alloc(Math.min(64, size));
      if (head.length > 0) await handle.read(head, 0, head.length, 0);
      await handle.close();
      const why = whyNotTheModel({ file, size, declaredLength: length > 0 ? length : null, head });
      if (why) throw new Error(why);
      if (file === NATURAL_MODEL.modelFile && size < MODEL_AT_LEAST) throw new Error(`${file} is only ${size} bytes`);
      await rename(`${path}.part`, path);
      console.log(`  ${file}  ${(size / 1024 / 1024).toFixed(1)} MB`);
      lastError = null;
      break;
    } catch (error) {
      lastError = error;
      await rm(`${path}.part`, { force: true });
      console.warn(`  ${file}: ${error instanceof Error ? error.message : error} (try ${attempt} of 3)`);
    }
  }
  if (lastError) {
    console.error(`The voices could not be fetched: ${lastError instanceof Error ? lastError.message : lastError}`);
    process.exit(1);
  }
}
await writeFile(join(target, 'manifest.json'), JSON.stringify({ model: NATURAL_MODEL.id, files, packedAt: new Date().toISOString() }));
console.log(`Voices packed in ${target}.`);
