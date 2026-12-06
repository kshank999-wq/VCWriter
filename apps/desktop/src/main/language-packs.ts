import { app } from 'electron';
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  languagePackIdSchema,
  packCatalogSchema,
  packInfo,
  readLanguagePack,
  type LanguagePack,
  type LanguagePackInfo,
  type PackCatalog,
} from '@vcwriter/domain';
import { SITE_URL } from './cloud';
import { t } from './i18n';

/**
 * Language packs on this computer (addendum 49 §13). Each is one JSON file
 * in the program's own data folder, read through the domain's checks before
 * it is kept and again before it is used. English and Spanish come with the
 * program; any other language, and newer Spanish, comes from vc-writer.com
 * or from a file a translator hands over.
 */

const folder = (): string => join(app.getPath('userData'), 'language-packs');
const fileFor = (id: string): string => join(folder(), `${languagePackIdSchema.parse(id)}.json`);

/** Every pack kept here, newest file wins; an unreadable file is passed over. */
export const installedPacks = async (): Promise<LanguagePackInfo[]> => {
  let names: string[];
  try {
    names = await readdir(folder());
  } catch {
    return [];
  }
  const out: LanguagePackInfo[] = [];
  for (const name of names.filter((one) => one.endsWith('.json'))) {
    try {
      const read = readLanguagePack(JSON.parse(await readFile(join(folder(), name), 'utf8')));
      if (read.ok) out.push(packInfo(read.pack));
    } catch {
      // A damaged file is the same as no file: the language is offered again.
    }
  }
  return out.sort((a, b) => a.englishName.localeCompare(b.englishName));
};

export const installedPack = async (id: string): Promise<LanguagePack | null> => {
  try {
    const read = readLanguagePack(JSON.parse(await readFile(fileFor(id), 'utf8')));
    return read.ok ? read.pack : null;
  } catch {
    return null;
  }
};

const keep = async (pack: LanguagePack): Promise<LanguagePackInfo> => {
  await mkdir(folder(), { recursive: true });
  await writeFile(fileFor(pack.id), JSON.stringify(pack), 'utf8');
  return packInfo(pack);
};

export const removePack = async (id: string): Promise<void> => {
  await rm(fileFor(id), { force: true });
};

/** What vc-writer.com offers. */
export const packCatalog = async (): Promise<PackCatalog> => {
  let response: Response;
  try {
    response = await fetch(`${SITE_URL}/language-packs/index.json`, { headers: { 'cache-control': 'no-cache' } });
  } catch {
    throw new Error(t('vc-writer.com could not be reached. The languages already here still work.'));
  }
  if (!response.ok) throw new Error(t('The list of languages could not be read ({status}).', { status: response.status }));
  return packCatalogSchema.parse(await response.json());
};

export const downloadPack = async (id: string): Promise<LanguagePackInfo> => {
  let response: Response;
  try {
    response = await fetch(`${SITE_URL}/language-packs/${languagePackIdSchema.parse(id)}.json`, { headers: { 'cache-control': 'no-cache' } });
  } catch {
    throw new Error(t('vc-writer.com could not be reached. Try again when the connection is back.'));
  }
  if (!response.ok) throw new Error(t('That language could not be downloaded ({status}).', { status: response.status }));
  const read = readLanguagePack(await response.json());
  if (!read.ok) throw new Error(t('The downloaded pack could not be used: {why}', { why: read.why }));
  return keep(read.pack);
};

/** A pack from a file: checked, then kept beside the downloaded ones. */
export const installPackFile = async (path: string): Promise<{ info: LanguagePackInfo; dropped: number }> => {
  let raw: unknown;
  try {
    raw = JSON.parse(await readFile(path, 'utf8'));
  } catch {
    throw new Error(t('That file is not a language pack: it is not JSON.'));
  }
  const read = readLanguagePack(raw);
  if (!read.ok) throw new Error(read.why);
  return { info: await keep(read.pack), dropped: read.dropped.length };
};
