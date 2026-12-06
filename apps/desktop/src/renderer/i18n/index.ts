import { useEffect, useState } from 'react';
import { WRITING_LANGUAGES, setTranslator, type WritingLanguage } from '@vcwriter/domain';
import { BUNDLED_SPANISH_VERSION } from './bundled';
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

export type LanguageId = string;
export type LanguageChoice = LanguageId | 'system';

/** What the program knows about a language it can speak. */
export type Language = {
  id: LanguageId;
  /** Its own name for itself: "Español". */
  name: string;
  englishName: string;
  /** The BCP 47 tag for dates, numbers, the spell checker and dictation. */
  locale: string;
  direction: 'ltr' | 'rtl';
  version: string;
  /** Came with the program, or was installed afterwards (addendum 49 §13). */
  source: 'built-in' | 'installed';
};

const ENGLISH: Language = { id: 'en', name: 'English', englishName: 'English', locale: 'en-US', direction: 'ltr', version: '', source: 'built-in' };

/**
 * The Spanish that ships inside the program. A newer Spanish pack installed
 * from vc-writer.com takes its place; an older one does not.
 */
export const BUNDLED_SPANISH: Language & { phrases: Readonly<Record<string, string>> } = {
  id: 'es',
  name: 'Español',
  englishName: 'Spanish',
  locale: 'es-ES',
  direction: 'ltr',
  version: BUNDLED_SPANISH_VERSION,
  source: 'built-in',
  phrases: ES,
};

/** Each language's table, English phrase to its own. English needs none. */
const PACKS = new Map<LanguageId, { language: Language; phrases: Readonly<Record<string, string>> }>([
  ['es', { language: (({ phrases: _phrases, ...rest }) => rest)(BUNDLED_SPANISH), phrases: ES }],
]);

/** English first, then the others by their English names. */
export const languages = (): Language[] => [
  ENGLISH,
  ...[...PACKS.values()].map((one) => one.language).sort((a, b) => a.englishName.localeCompare(b.englishName)),
];

export const languageOf = (id: LanguageId): Language | undefined => (id === 'en' ? ENGLISH : PACKS.get(id)?.language);

/** The BCP 47 tag for a language, or the language code itself. */
export const localeTag = (id: LanguageId): string => languageOf(id)?.locale ?? id;

const KEY = 'vcwriter.language';
const CHANGED = 'vcwriter-language-changed';

/**
 * A pack read and checked by the main process, put to use. A pack for a
 * language already here is taken only when it is newer, so a stale download
 * never hides the Spanish that came with a later program.
 */
export const takePack = (pack: {
  id: string;
  name: string;
  englishName: string;
  locale: string;
  direction: 'ltr' | 'rtl';
  version: string;
  phrases: Readonly<Record<string, string>>;
}): boolean => {
  if (pack.id === 'en') return false;
  const held = PACKS.get(pack.id);
  if (held && held.language.source === 'built-in' && held.language.version.localeCompare(pack.version, 'en', { numeric: true }) >= 0) return false;
  const { phrases, ...facts } = pack;
  PACKS.set(pack.id, { language: { ...facts, source: 'installed' }, phrases });
  announce();
  return true;
};

/** A removed pack: the built-in table comes back where there is one. */
export const forgetPack = (id: LanguageId): void => {
  if (id === 'es') PACKS.set('es', { language: (({ phrases: _phrases, ...rest }) => rest)(BUNDLED_SPANISH), phrases: ES });
  else PACKS.delete(id);
  announce();
};

const systemLanguage = (): LanguageId => {
  const tags = (typeof navigator !== 'undefined' && (navigator.languages?.length ? navigator.languages : [navigator.language])) || ['en'];
  for (const tag of tags) {
    if (!tag) continue;
    // `pt-BR` first, then `pt`.
    const [base, ...rest] = tag.split('-');
    const exact = [base!.toLowerCase(), ...rest].join('-');
    if (exact === 'en' || PACKS.has(exact)) return exact;
    const short = base!.toLowerCase();
    if (short === 'en' || PACKS.has(short)) return short;
  }
  return 'en';
};

/**
 * The language a new project is written in: the one VC Writer is in, where
 * the writing rules have it (addendum 49 §9), else English. A pack translates
 * the program; it does not bring a spelling dictionary or Edit Check rules.
 */
export const writingDefault = (language: LanguageId = currentLanguage()): WritingLanguage =>
  WRITING_LANGUAGES.some((one) => one.id === language) ? (language as WritingLanguage) : 'en';

export const languageChoice = (): LanguageChoice => {
  try {
    const raw = window.localStorage.getItem(KEY);
    const value = raw ? (JSON.parse(raw) as string) : 'system';
    return typeof value === 'string' && value.length > 0 ? value : 'system';
  } catch {
    return 'system';
  }
};

/** The language the words are in now. A chosen pack since removed is English. */
export const currentLanguage = (): LanguageId => {
  const choice = languageChoice();
  if (choice === 'system') return systemLanguage();
  return choice === 'en' || PACKS.has(choice) ? choice : 'en';
};

/** The page says which language and which way it reads. */
const mark = (): void => {
  try {
    const language = languageOf(currentLanguage()) ?? ENGLISH;
    document.documentElement.lang = language.locale;
    document.documentElement.dir = language.direction;
  } catch {
    // No document (a test).
  }
};

/** The main process speaks the same language: its messages cross the bridge as sentences. */
const tellMain = (): void => {
  try {
    void window.vcwriter?.setLanguage?.(currentLanguage());
  } catch {
    // No bridge (a test).
  }
};

const announce = (): void => {
  mark();
  tellMain();
  try {
    window.dispatchEvent(new Event(CHANGED));
  } catch {
    // No window.
  }
};

export const setLanguageChoice = (choice: LanguageChoice): void => {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(choice));
  } catch {
    // Storage refused: the choice lasts this sitting only.
  }
  announce();
};

/**
 * Before the first screen is drawn: the packs installed on this computer,
 * so a writer who chose one opens in it. A host without packs is English and
 * the built-in Spanish.
 */
export const loadInstalledPacks = async (): Promise<void> => {
  const bridge = typeof window !== 'undefined' ? window.vcwriter?.languagePacks : undefined;
  if (!bridge) {
    tellMain();
    return mark();
  }
  try {
    const listed = await bridge.list();
    if (listed.ok && listed.data) {
      for (const info of listed.data) {
        const read = await bridge.read(info.id);
        if (read.ok && read.data) takePack(read.data);
      }
    }
  } catch {
    // The packs are a nicety: the program speaks English and Spanish without them.
  }
  tellMain();
  mark();
};

const fill = (phrase: string, vars?: Record<string, string | number>): string =>
  vars ? phrase.replace(/\{(\w+)\}/g, (whole, name: string) => (name in vars ? String(vars[name]) : whole)) : phrase;

/**
 * A phrase in the writer's language. Not yet translated, it is the English.
 * `language` is for the tests and for the rare place that must say a phrase
 * in a language other than the chosen one.
 */
export const t = (english: string, vars?: Record<string, string | number>, language: LanguageId = currentLanguage()): string => {
  const pack = language === 'en' ? undefined : PACKS.get(language)?.phrases;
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
  const pack = PACKS.get(language)?.phrases;
  if (!pack) return english;
  if (pack[english]) return pack[english]!;
  const numbered = /^(.*\S) (\d+|[IVXLCDM]+)$/.exec(english);
  if (numbered && pack[numbered[1]!]) return `${pack[numbered[1]!]} ${numbered[2]}`;
  return english;
};

/** Which phrases a pack has: for the completeness test. */
export const packFor = (language: LanguageId): Readonly<Record<string, string>> => PACKS.get(language)?.phrases ?? {};

/**
 * The domain's sentences (`tx()`, addendum 49 §14) are said through the
 * same tables, so a refusal or a report reads in the writer's language too.
 */
setTranslator((phrase, vars) => t(phrase, vars));
