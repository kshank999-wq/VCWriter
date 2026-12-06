// @vitest-environment jsdom
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { currentLanguage, packFor, setLanguageChoice, t } from '../i18n';
import { menusFor } from '../menus';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { tr } from '../i18n/rich';
import '../i18n/terms';

/**
 * VC Writer in other languages (addendum 49). The English phrase is the key;
 * a pack is a table from it to the language's own.
 */

const here = dirname(fileURLToPath(import.meta.url));
const renderer = join(here, '..');

/** Every phrase the code marks for translation: `t('…')`, `tr('…')` and `N_('…')`. */
const marked = (): string[] => {
  const found = new Set<string>();
  const pattern = /\b(?:t|tr|N_|tx)\(\s*(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)")/g;
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (name === '__tests__' || name === 'node_modules') continue;
      if (statSync(path).isDirectory()) walk(path);
      else if (/\.(ts|tsx)$/.test(name) && name !== 'es.ts') {
        for (const match of readFileSync(path, 'utf8').matchAll(pattern)) {
          found.add((match[1] ?? match[2] ?? '').replace(/\\'/g, "'").replace(/\\"/g, '"'));
        }
      }
    }
  };
  walk(renderer);
  // The main process and the domain say sentences to the writer too (§14).
  walk(join(renderer, '../main'));
  walk(join(renderer, '../../../../packages/domain/src'));
  return [...found];
};

const placeholders = (phrase: string): string[] =>
  [...phrase.matchAll(/\{(\w+)\}|<(\d+)>/g)].map((m) => (m[1] ? m[1] : `<${m[2]}>`)).sort();

afterEach(() => {
  window.localStorage.clear();
  setLanguageChoice('system');
});

describe('the Spanish pack', () => {
  it('has every phrase the code marks for translation', () => {
    const es = packFor('es');
    const missing = marked().filter((phrase) => !(phrase in es));
    expect(missing).toEqual([]);
  });

  it('keeps every {placeholder} and <0>marked run</0> of the English, and adds none', () => {
    const es = packFor('es');
    const wrong = Object.entries(es).filter(([english, spanish]) => placeholders(english).join() !== placeholders(spanish).join());
    expect(wrong).toEqual([]);
  });

  it('has no phrase left empty', () => {
    expect(Object.entries(packFor('es')).filter(([, spanish]) => spanish.trim() === '')).toEqual([]);
  });
});

describe('saying a phrase', () => {
  it('says it in Spanish, filling in the names', () => {
    expect(t('Save as…', undefined, 'es')).toBe('Guardar como…');
    expect(t('VC Writer {version} is up to date.', { version: '1.0.67' }, 'es')).toBe('VC Writer 1.0.67 está actualizado.');
  });

  it('says it in English where a pack has no translation yet', () => {
    expect(t('A phrase nobody has translated', undefined, 'es')).toBe('A phrase nobody has translated');
  });

  it('tells apart one English word used for two things, by the context after the bar', () => {
    expect(t('Down|polarity', undefined, 'en')).toBe('Down');
    expect(t('Down|polarity', undefined, 'es')).toBe('Baja');
    expect(t('Down', undefined, 'es')).toBe('Alto');
  });

  it('follows the language chosen, and this computer’s by default', () => {
    expect(currentLanguage()).toBe('en'); // jsdom's computer speaks English
    setLanguageChoice('es');
    expect(currentLanguage()).toBe('es');
    expect(t('Preferences')).toBe('Preferencias');
    setLanguageChoice('en');
    expect(t('Preferences')).toBe('Preferences');
  });
});

describe('a sentence with its own markup', () => {
  const html = (node: unknown) => renderToStaticMarkup(createElement('p', null, node as never));
  const em = (s: string) => createElement('em', null, s);

  it('keeps the emphasis where the translation puts it, and fills in the values', () => {
    const english = 'Where the picture sits on a {unit} page, how far down the heading falls and how much air stands over the first paragraph belong to <0>that</0> page — double-click it in the book to set them.';
    expect(html(tr(english, { unit: 'chapter', 0: em }))).toContain('belong to <em>that</em> page');
    setLanguageChoice('es');
    const spanish = html(tr(english, { unit: 'capítulo', 0: em }));
    expect(spanish).toContain('página de capítulo');
    expect(spanish).toContain('cosa de <em>esa</em> página');
  });

  it('shows the words of a run it is not given markup for', () => {
    expect(html(tr('Press <0>Go</0> now', {}))).toBe('<p>Press Go now</p>');
  });
});

describe('the menus in Spanish', () => {
  it('are named in Spanish and keep their ids and commands', () => {
    setLanguageChoice('es');
    const menus = menusFor('novel');
    expect(menus.map((menu) => menu.id)).toEqual(['file', 'editor', 'reports', 'window', 'help']);
    expect(menus.map((menu) => menu.label)).toEqual(['Archivo', 'Editor', 'Informes', 'Ventana', 'Ayuda']);
    const file = menus[0]!.items.filter((item) => item !== null);
    expect(file.find((item) => item!.command === 'file.saveAs')!.label).toBe('Guardar como…');
    // A section named for the format: a novel's Manuscript.
    const window = menus[3]!.items.filter((item) => item !== null);
    expect(window.find((item) => item!.command === 'window.script')!.label).toBe('Manuscrito en su propia ventana');
  });
});
