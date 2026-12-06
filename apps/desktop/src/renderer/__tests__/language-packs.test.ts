// @vitest-environment jsdom
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { LANGUAGE_PACK_FORMAT, packCatalogSchema, readLanguagePack, type LanguagePack, type PackCatalog } from '@vcwriter/domain';
import { BUNDLED_SPANISH, currentLanguage, forgetPack, languages, localeTag, setLanguageChoice, t, takePack, writingDefault } from '../i18n';
import { ES } from '../i18n/es';

/**
 * Language packs (addendum 49 §13): a language added after the program was
 * built, put to use at once.
 */

const french = (extra: Partial<LanguagePack> = {}) => ({
  id: 'fr',
  name: 'Français',
  englishName: 'French',
  locale: 'fr-FR',
  direction: 'ltr' as const,
  version: '2026.12.06',
  phrases: { 'Save as…': 'Enregistrer sous…' },
  ...extra,
});

afterEach(() => {
  forgetPack('fr');
  forgetPack('ur');
  forgetPack('es');
  window.localStorage.clear();
  setLanguageChoice('system');
});

describe('an installed pack', () => {
  it('is offered, spoken once chosen, and gone when removed', () => {
    expect(takePack(french())).toBe(true);
    expect(languages().map((one) => one.id)).toEqual(['en', 'fr', 'es']);
    setLanguageChoice('fr');
    expect(t('Save as…')).toBe('Enregistrer sous…');
    // What the pack has not translated is English, not a key.
    expect(t('Open…')).toBe('Open…');
    expect(localeTag('fr')).toBe('fr-FR');
    expect(document.documentElement.lang).toBe('fr-FR');
    forgetPack('fr');
    expect(currentLanguage()).toBe('en');
    expect(t('Save as…')).toBe('Save as…');
  });

  it('turns the page right to left for a language that reads that way', () => {
    takePack(french({ id: 'ur', name: 'اردو', englishName: 'Urdu', locale: 'ur-PK', direction: 'rtl', phrases: {} }));
    setLanguageChoice('ur');
    expect(document.documentElement.dir).toBe('rtl');
    setLanguageChoice('en');
    expect(document.documentElement.dir).toBe('ltr');
  });

  it('does not make a French project when the program is in French', () => {
    takePack(french());
    setLanguageChoice('fr');
    expect(writingDefault()).toBe('en');
    expect(writingDefault('es')).toBe('es');
  });

  it('replaces the built-in Spanish only when it is newer', () => {
    const old = { ...french(), id: 'es', name: 'Español', englishName: 'Spanish', locale: 'es-ES', version: '2020.01.01', phrases: { 'Save as…': 'VIEJO' } };
    expect(takePack(old)).toBe(false);
    setLanguageChoice('es');
    expect(t('Save as…')).toBe(ES['Save as…']);
    expect(takePack({ ...old, version: '2099.01.01', phrases: { 'Save as…': 'NUEVO' } })).toBe(true);
    expect(t('Save as…')).toBe('NUEVO');
    forgetPack('es');
    expect(t('Save as…')).toBe(ES['Save as…']);
  });
});

/**
 * **What vc-writer.com publishes** is made from the Spanish in this program,
 * so the two cannot drift. `WRITE_PACKS=1 npx vitest run language-packs`
 * writes the files after the Spanish changes.
 */
describe('the packs on the website', () => {
  const site = join(dirname(fileURLToPath(import.meta.url)), '../../../../web/public/language-packs');
  const spanish: LanguagePack = {
    format: LANGUAGE_PACK_FORMAT,
    id: BUNDLED_SPANISH.id,
    name: BUNDLED_SPANISH.name,
    englishName: BUNDLED_SPANISH.englishName,
    locale: BUNDLED_SPANISH.locale,
    direction: BUNDLED_SPANISH.direction,
    version: BUNDLED_SPANISH.version,
    translators: ['VC Writer'],
    phrases: ES,
  };
  const catalog: PackCatalog = {
    format: LANGUAGE_PACK_FORMAT,
    packs: [
      {
        id: spanish.id,
        name: spanish.name,
        englishName: spanish.englishName,
        locale: spanish.locale,
        direction: spanish.direction,
        version: spanish.version,
        phrases: Object.keys(ES).length,
        coverage: 1,
      },
    ],
  };

  if (process.env['WRITE_PACKS'] === '1') {
    mkdirSync(site, { recursive: true });
    writeFileSync(join(site, 'es.json'), `${JSON.stringify(spanish)}\n`);
    writeFileSync(join(site, 'index.json'), `${JSON.stringify(catalog, null, 2)}\n`);
  }

  it('carry the Spanish this program has', () => {
    expect(existsSync(join(site, 'es.json'))).toBe(true);
    const published = JSON.parse(readFileSync(join(site, 'es.json'), 'utf8')) as unknown;
    expect(published).toEqual(spanish);
    const read = readLanguagePack(published, Object.keys(ES));
    expect(read.ok && read.dropped).toEqual([]);
  });

  it('list every pack they carry', () => {
    const listed = packCatalogSchema.parse(JSON.parse(readFileSync(join(site, 'index.json'), 'utf8')));
    expect(listed).toEqual(catalog);
    for (const entry of listed.packs) expect(existsSync(join(site, `${entry.id}.json`))).toBe(true);
  });
});
