import { describe, expect, it } from 'vitest';
import { packCatalogSchema, packInfo, packIsNewer, phraseProblem, readLanguagePack, translationTemplate } from '../language-pack.js';

const pack = (phrases: Record<string, string>, extra: Record<string, unknown> = {}) => ({
  format: 1,
  id: 'fr',
  name: 'Français',
  englishName: 'French',
  locale: 'fr-FR',
  version: '2026.12.06',
  phrases,
  ...extra,
});

describe('a language pack', () => {
  it('keeps phrases whose blanks and marked runs match the English', () => {
    const read = readLanguagePack(pack({ 'Save': 'Enregistrer', '{count} scenes': '{count} scènes', 'Press <0>Save</0>.': 'Appuyez sur <0>Enregistrer</0>.' }));
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    expect(Object.keys(read.pack.phrases)).toHaveLength(3);
    expect(read.dropped).toEqual([]);
    expect(read.pack.direction).toBe('ltr');
  });

  it('drops a phrase whose blanks differ, so the English shows instead', () => {
    const read = readLanguagePack(pack({ '{count} scenes': '{n} scènes', 'Save': 'Enregistrer' }));
    if (!read.ok) throw new Error(read.why);
    expect(read.pack.phrases).toEqual({ Save: 'Enregistrer' });
    expect(read.dropped[0]!.english).toBe('{count} scenes');
  });

  it('drops a phrase with a missing or unclosed run', () => {
    expect(phraseProblem('Press <0>Save</0>.', 'Appuyez sur Enregistrer.')).not.toBeNull();
    expect(phraseProblem('Press <0>Save</0>.', 'Appuyez sur <0>Enregistrer.')).not.toBeNull();
  });

  it('reads the context off a key before comparing blanks', () => {
    expect(phraseProblem('Top|margin', 'Superior')).toBeNull();
  });

  it('treats a blank as not translated yet, not as a fault', () => {
    const read = readLanguagePack(pack({ Save: '', Open: 'Ouvrir' }));
    if (!read.ok) throw new Error(read.why);
    expect(read.pack.phrases).toEqual({ Open: 'Ouvrir' });
    expect(read.dropped).toEqual([]);
  });

  it('sets aside phrases the program does not have, and says how much it covers', () => {
    const read = readLanguagePack(pack({ Save: 'Enregistrer', 'Gone phrase': 'Disparu' }), ['Save', 'Open']);
    if (!read.ok) throw new Error(read.why);
    expect(read.unknown).toBe(1);
    expect(read.coverage).toBe(0.5);
  });

  it('refuses what is not a pack, and English as a pack', () => {
    expect(readLanguagePack({ hello: 1 }).ok).toBe(false);
    expect(readLanguagePack(pack({}, { id: 'en' })).ok).toBe(false);
    expect(readLanguagePack(pack({}, { id: 'French' })).ok).toBe(false);
    expect(readLanguagePack(pack({}, { direction: 'up' })).ok).toBe(false);
  });

  it('takes right-to-left languages and script subtags', () => {
    expect(readLanguagePack(pack({}, { id: 'ur', direction: 'rtl' })).ok).toBe(true);
    expect(readLanguagePack(pack({}, { id: 'zh-Hans' })).ok).toBe(true);
    expect(readLanguagePack(pack({}, { id: 'pt-BR' })).ok).toBe(true);
  });

  it('compares versions as numbers', () => {
    expect(packIsNewer({ version: '2026.12.10' }, { version: '2026.12.9' })).toBe(true);
    expect(packIsNewer({ version: '2026.12.06' }, { version: '2026.12.06' })).toBe(false);
    expect(packIsNewer({ version: '1' }, null)).toBe(true);
  });

  it('makes a template that loads back as a pack', () => {
    const template = translationTemplate(['Save', 'Open'], { id: 'fr', name: 'Français', englishName: 'French', locale: 'fr-FR', direction: 'ltr', phrases: { Save: 'Enregistrer' } }, '1');
    expect(template.phrases).toEqual({ Save: 'Enregistrer', Open: '' });
    const read = readLanguagePack(JSON.parse(JSON.stringify(template)), ['Save', 'Open']);
    expect(read.ok && read.coverage).toBe(0.5);
    expect(packInfo(template, ['Save', 'Open']).phrases).toBe(2);
  });

  it('reads the published catalog', () => {
    const catalog = packCatalogSchema.parse({ format: 1, packs: [{ id: 'es', name: 'Español', englishName: 'Spanish', locale: 'es-ES', version: '1', phrases: 10 }] });
    expect(catalog.packs[0]!.coverage).toBeNull();
  });
});
