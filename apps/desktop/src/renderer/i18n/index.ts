import { useEffect, useState } from 'react';
import { ES } from './es';

/**
 * **VC Writer in other languages** (addendum 49; from Ken, 4 December: *create
 * international language packs for international sales … start with
 * Spanish*).
 *
 * The English phrase is its own key, as gettext has it: `t('Save as…')`. The
 * code stays readable in English, a phrase with no translation yet shows in
 * English rather than as a key, and a language pack is one table from the
 * English phrase to its own. `{name}` in a phrase is filled from `vars`.
 *
 * The language is a preference (`vcwriter.language`): *system* (the default)
 * follows the computer's own, where VC Writer has it, else English.
 */

export type LanguageId = 'en' | 'es';
export type LanguageChoice = LanguageId | 'system';

export const LANGUAGES: readonly { id: LanguageId; name: string }[] = [
  { id: 'en', name: 'English' },
  { id: 'es', name: 'Español' },
];

/** Each language's table, English phrase to its own. English needs none. */
const PACKS: Record<Exclude<LanguageId, 'en'>, Readonly<Record<string, string>>> = { es: ES };

/** The BCP 47 tag for dates, numbers, the spell checker and dictation. */
export const LOCALE_TAG: Record<LanguageId, string> = { en: 'en-US', es: 'es-ES' };

const KEY = 'vcwriter.language';
const CHANGED = 'vcwriter-language-changed';

const systemLanguage = (): LanguageId => {
  const tag = (typeof navigator !== 'undefined' && navigator.language) || 'en';
  const base = tag.toLowerCase().split('-')[0];
  return LANGUAGES.some((one) => one.id === base) ? (base as LanguageId) : 'en';
};

export const languageChoice = (): LanguageChoice => {
  try {
    const raw = window.localStorage.getItem(KEY);
    const value = raw ? (JSON.parse(raw) as string) : 'system';
    return value === 'system' || LANGUAGES.some((one) => one.id === value) ? (value as LanguageChoice) : 'system';
  } catch {
    return 'system';
  }
};

/** The language the words are in now. */
export const currentLanguage = (): LanguageId => {
  const choice = languageChoice();
  return choice === 'system' ? systemLanguage() : choice;
};

export const setLanguageChoice = (choice: LanguageChoice): void => {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(choice));
  } catch {
    // Storage refused: the choice lasts this sitting only.
  }
  try {
    document.documentElement.lang = LOCALE_TAG[currentLanguage()];
  } catch {
    // No document (a test).
  }
  window.dispatchEvent(new Event(CHANGED));
};

const fill = (phrase: string, vars?: Record<string, string | number>): string =>
  vars ? phrase.replace(/\{(\w+)\}/g, (whole, name: string) => (name in vars ? String(vars[name]) : whole)) : phrase;

/**
 * A phrase in the writer's language. Not yet translated, it is the English.
 * `language` is for the tests and for the rare place that must say a phrase
 * in a language other than the chosen one.
 */
export const t = (english: string, vars?: Record<string, string | number>, language: LanguageId = currentLanguage()): string => {
  const pack = language === 'en' ? undefined : PACKS[language];
  return fill(pack?.[english] ?? english.replace(CONTEXT, ''), vars);
};

/**
 * A word English uses for two things takes a context after a bar —
 * `t('Down|polarity')` — so a language that says them differently can. The
 * English is the word before the bar.
 */
const CONTEXT = /\|[a-z ]+$/;

/**
 * For a component: re-renders when the language changes, so a choice made in
 * Preferences takes effect at once, without a restart.
 */
export const useLanguage = (): LanguageId => {
  const [language, setLanguage] = useState(currentLanguage);
  useEffect(() => {
    const changed = () => setLanguage(currentLanguage());
    window.addEventListener(CHANGED, changed);
    return () => window.removeEventListener(CHANGED, changed);
  }, []);
  return language;
};

/**
 * Marks a phrase to be translated where it is said rather than where it is
 * written down — a constant read before a language is chosen. It returns the
 * English unchanged; the screen that shows it says `t(phrase)`. The marking is
 * what lets the completeness test find it.
 */
export const N_ = (english: string): string => english;

/**
 * **A name the domain made** — a page kind, a division with its number — in
 * the writer's language. A phrase the pack has is translated; *Chapter 3*
 * is the pack's word for *Chapter* with its number; anything else (a title
 * the writer typed) is shown as it is.
 */
export const td = (english: string, language: LanguageId = currentLanguage()): string => {
  if (language === 'en') return english;
  const pack = PACKS[language];
  if (pack[english]) return pack[english]!;
  const numbered = /^(.*\S) (\d+|[IVXLCDM]+)$/.exec(english);
  if (numbered && pack[numbered[1]!]) return `${pack[numbered[1]!]} ${numbered[2]}`;
  return english;
};

/** Which phrases a pack has: for the completeness test. */
export const packFor = (language: Exclude<LanguageId, 'en'>): Readonly<Record<string, string>> => PACKS[language];
