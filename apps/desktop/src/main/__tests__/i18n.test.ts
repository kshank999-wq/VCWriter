import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { tx } from '@vcwriter/domain';

const userData = mkdtempSync(join(tmpdir(), 'vcw-i18n-'));
vi.mock('electron', () => ({ app: { getPath: () => userData } }));

const { setMainLanguage, t } = await import('../i18n');

afterEach(() => setMainLanguage('en'));

/** The main process's messages in the writer's language (addendum 49 §14). */
describe('the main process', () => {
  it('speaks English until told otherwise, then the built-in Spanish', async () => {
    expect(t('Sign in first.')).toBe('Sign in first.');
    await setMainLanguage('es');
    expect(t('Sign in first.')).toBe('Primero inicia sesión.');
    expect(t('Export {kind}', { kind: 'PDF' })).toBe('Exportar PDF');
  });

  it('says the domain’s sentences in the same language', async () => {
    await setMainLanguage('es');
    expect(tx('Sign in first.')).toBe('Primero inicia sesión.');
  });

  it('uses an installed pack for a language it does not ship', async () => {
    mkdirSync(join(userData, 'language-packs'), { recursive: true });
    writeFileSync(
      join(userData, 'language-packs', 'fr.json'),
      JSON.stringify({ format: 1, id: 'fr', name: 'Français', englishName: 'French', locale: 'fr-FR', version: '1', phrases: { 'Sign in first.': 'Connectez-vous d’abord.' } }),
    );
    await setMainLanguage('fr');
    expect(t('Sign in first.')).toBe('Connectez-vous d’abord.');
    expect(t('Dictation was stopped')).toBe('Dictation was stopped');
  });
});
