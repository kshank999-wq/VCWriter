import nspell from 'nspell';
import { lookUpVerb, strongerVerbsFor, type VerbData } from '@vcwriter/domain';
import aff from './dictionary/en.aff?raw';
import dic from './dictionary/en.dic?raw';

/**
 * Spelling and the thesaurus for every right-click menu in the program (from
 * Ken: *when you right click, it should give you suggestions, thesaurus, and
 * all that, just like the word processor… across every module*).
 *
 * **Why a dictionary of our own.** The menus used to ask Electron's in-page
 * checker (`webFrame.isWordMisspelled`). That checker only has a dictionary
 * where Electron uses Hunspell; on macOS and Windows the red underline comes
 * from the operating system instead, so the underline was there and the menu
 * was told the word was fine, and offered nothing. Here the menu reads an
 * English Hunspell dictionary bundled with the app (dictionary-en, MIT/BSD,
 * see `dictionary/LICENSE-dictionary-en`), the same on every platform and in
 * the browser preview. The thesaurus is Moby Thesaurus II (public domain),
 * cut to sixteen synonyms a word ranked by closeness, and loaded after start-up.
 *
 * The words a writer adds are kept on this machine and also handed to the
 * operating system's dictionary, so its underline goes too.
 */

type Checker = ReturnType<typeof nspell>;
/**
 * **Which language the words are checked in** (addendum 49 §9): the open
 * project's writing language, set by the app as projects open. English
 * until a project says otherwise. Spanish is read from its own files the
 * first time it is wanted — about eight hundred kilobytes, and a second to
 * build — so an English writer never pays for it.
 */
export type SpellingLanguage = 'en' | 'es';
let language: SpellingLanguage = 'en';
const checkers: Partial<Record<SpellingLanguage, Checker>> = {};
let spanish: { aff: string; dic: string } | null = null;
let loadingSpanish: Promise<void> | null = null;

const loadSpanish = (): Promise<void> => {
  if (spanish) return Promise.resolve();
  loadingSpanish ??= Promise.all([import('./dictionary/es.aff?raw'), import('./dictionary/es.dic?raw')]).then(([a, d]) => {
    spanish = { aff: a.default, dic: d.default };
  });
  loadingSpanish.catch(() => {
    loadingSpanish = null;
  });
  return loadingSpanish;
};

/** The language words are checked in now. */
export const spellingLanguage = (): SpellingLanguage => language;

/** Check, suggest and look up synonyms in this language from now on. */
export const setSpellingLanguage = (next: SpellingLanguage): void => {
  if (next === language) return;
  language = next;
  if (next === 'es') {
    void loadSpanish().catch(() => undefined);
    void loadThesaurus().catch(() => undefined);
  }
};

/** Ready to check in a language: resolves once its dictionary is read and built. */
export const spellingReady = async (lang: SpellingLanguage = language): Promise<void> => {
  if (lang === 'es') await loadSpanish();
  built(lang);
};
const PERSONAL_KEY = 'vcwriter.dictionary.personal';
const projectWords = new Set<string>();

const personal = (): string[] => {
  try {
    const raw = localStorage.getItem(PERSONAL_KEY);
    const words = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(words) ? words.filter((one): one is string => typeof one === 'string') : [];
  } catch {
    return [];
  }
};

/** A language's dictionary, built the first time it is asked for; null while Spanish is still being read. */
const built = (lang: SpellingLanguage): Checker | null => {
  const made = checkers[lang];
  if (made) return made;
  if (lang === 'es' && !spanish) {
    void loadSpanish().catch(() => undefined);
    return null;
  }
  const one = lang === 'es' ? nspell(spanish!.aff, spanish!.dic) : nspell(aff, dic);
  for (const word of personal()) one.add(word);
  for (const word of projectWords) one.add(word);
  checkers[lang] = one;
  return one;
};

/** The dictionary of the language words are checked in now. */
const ready = (): Checker | null => built(language);

/** Whether a word is right in a language, for the Edit Check: the project's own words and the writer's count. */
export const spelledRight = (word: string, lang: SpellingLanguage): { right: boolean; suggestions: string[] } => {
  const spell = built(lang);
  if (!spell) return { right: true, suggestions: [] };
  if (spell.correct(word)) return { right: true, suggestions: [] };
  if (word === word.toUpperCase() && (spell.correct(word.toLowerCase()) || spell.correct(word[0] + word.slice(1).toLowerCase()))) return { right: true, suggestions: [] };
  return { right: false, suggestions: spell.suggest(word).slice(0, 6) };
};

const thesauri: Partial<Record<SpellingLanguage, Map<string, string[]>>> = {};
const loadingThesauri: Partial<Record<SpellingLanguage, Promise<void>>> = {};

/**
 * The thesaurus of the language words are checked in, read from its own file
 * the first time it is wanted: Moby for English, OpenThesaurus's Tesauro
 * Español for Spanish.
 */
export const loadThesaurus = (lang: SpellingLanguage = language): Promise<void> => {
  if (thesauri[lang]) return Promise.resolve();
  const source = lang === 'es' ? import('./dictionary/thesaurus-es.txt?raw') : import('./dictionary/thesaurus.txt?raw');
  loadingThesauri[lang] ??= source.then((module) => {
    const map = new Map<string, string[]>();
    for (const line of module.default.split('\n')) {
      const bar = line.indexOf('|');
      if (bar > 0) map.set(line.slice(0, bar), line.slice(bar + 1).split(','));
    }
    thesauri[lang] = map;
  });
  return loadingThesauri[lang]!;
};

/**
 * **The verb dictionary** (editor spec §4, from Ken, 19 November): WordNet's
 * verbs, with the stronger verbs for each sense (`verb-dictionary.ts`). Read
 * from its own file the first time it is wanted, like the thesaurus.
 */
let verbs: VerbData | null = null;
let loadingVerbs: Promise<void> | null = null;
export const loadVerbs = (): Promise<void> => {
  if (verbs) return Promise.resolve();
  loadingVerbs ??= import('./dictionary/verbs.json').then((module) => {
    verbs = (module.default ?? module) as unknown as VerbData;
  });
  return loadingVerbs;
};

/** Stronger verbs for a word, in its own form: *walked* → *paced, staggered*. Empty until the data has loaded. */
export const strongerVerbsOf = (word: string, limit = 8): string[] => {
  // WordNet's verbs are English: a Spanish verb has none to offer.
  if (language !== 'en') return [];
  if (!verbs) {
    void loadVerbs().catch(() => undefined);
    return [];
  }
  return strongerVerbsFor(verbs, word, limit);
};

/** Everything the verb dictionary has for a word, for its panel; null where the word is not a verb it knows. */
export const verbEntry = (word: string) => (verbs && language === 'en' ? lookUpVerb(verbs, word) : null);

/** Build the dictionary and read the thesaurus while nothing else is happening, so the first right-click is instant. */
export const warmSpelling = (): void => {
  const go = () => {
    try {
      ready();
    } catch {
      // A menu asked later builds it then.
    }
    void loadThesaurus().catch(() => undefined);
    if (language === 'en') void loadVerbs().catch(() => undefined);
  };
  const idle = (window as unknown as { requestIdleCallback?: (run: () => void) => void }).requestIdleCallback;
  if (idle) idle(go);
  else setTimeout(go, 1500);
};

/**
 * The project's own names are words: a character, a place. Called with the
 * cast and the places whenever they change.
 */
export const setProjectWords = (words: Iterable<string>): void => {
  const next = new Set<string>();
  for (const name of words) for (const part of name.split(/[\s\-–—/]+/)) if (part.trim().length > 1) next.add(part.trim());
  for (const one of Object.values(checkers)) {
    for (const word of next) if (!projectWords.has(word)) one.add(word);
    for (const word of projectWords) if (!next.has(word)) one.remove(word);
  }
  projectWords.clear();
  for (const word of next) projectWords.add(word);
};

const LETTERS = /^[\p{L}][\p{L}'’-]*$/u;

/** Whether a word is misspelled, and what it might be. Numbers, initials and odd tokens are never flagged. */
export const checkWord = (raw: string): { misspelled: boolean; suggestions: string[] } => {
  const word = raw.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '').replace(/’/g, "'");
  if (word.length < 2 || !LETTERS.test(word)) return { misspelled: false, suggestions: [] };
  const own = checkOwn(word);
  /**
   * **And the checker that drew the underline** (from Ken: *the spell checker
   * catches misspellings but does not give you the standard right click menu
   * to change out the word*). In the desktop app the red line is the
   * operating system's, while this menu asked only the bundled dictionary;
   * where the two disagreed the word was underlined and the menu had nothing
   * to put in its place. Now a word either calls wrong is wrong, and the
   * suggestions are the system's first, then the bundled ones, each once.
   */
  const native = nativeCheck(word);
  if (!own.misspelled && !native.misspelled) return own;
  if (ignored.has(word.toLowerCase()) || projectWordsLower().has(word.toLowerCase())) return { misspelled: false, suggestions: [] };
  const merged = [...native.suggestions, ...own.suggestions, ...(own.misspelled ? [] : ownSuggest(word))];
  const seen = new Set<string>();
  const suggestions = merged.filter((one) => {
    const key = one.toLowerCase();
    if (seen.has(key) || key === word.toLowerCase()) return false;
    seen.add(key);
    return true;
  });
  return { misspelled: true, suggestions: suggestions.slice(0, 8) };
};

/** The project's own names and the writer's own words, which no checker should mark. */
const projectWordsLower = (): Set<string> => new Set([...projectWords, ...personal()].map((one) => one.toLowerCase()));

/** The operating system's verdict, where the desktop app can ask it; nothing in a browser. */
const nativeCheck = (word: string): { misspelled: boolean; suggestions: string[] } => {
  try {
    const bridge = (window as unknown as { vcwriter?: { spelling?: { check(word: string): { misspelled: boolean; suggestions: string[] } } } }).vcwriter;
    return bridge?.spelling?.check(word) ?? { misspelled: false, suggestions: [] };
  } catch {
    return { misspelled: false, suggestions: [] };
  }
};

/** The bundled dictionary's suggestions for a word it thinks is fine but the system does not. */
const ownSuggest = (word: string): string[] => {
  try {
    return ready()?.suggest(word).slice(0, 6) ?? [];
  } catch {
    return [];
  }
};

/** The bundled dictionary alone. */
const checkOwn = (word: string): { misspelled: boolean; suggestions: string[] } => {
  const spell = ready();
  // Spanish still being read: nothing is called wrong until it can be checked.
  if (!spell) return { misspelled: false, suggestions: [] };
  if (spell.correct(word)) return { misspelled: false, suggestions: [] };
  // A screenplay's cues and sluglines are in capitals: check them as words.
  if (word === word.toUpperCase() && spell.correct(word.toLowerCase())) return { misspelled: false, suggestions: [] };
  if (word === word.toUpperCase() && spell.correct(word[0] + word.slice(1).toLowerCase())) return { misspelled: false, suggestions: [] };
  const suggestions = spell.suggest(word).slice(0, 6);
  const shaped = word === word.toUpperCase() ? suggestions.map((one) => one.toUpperCase()) : suggestions;
  return { misspelled: true, suggestions: shaped };
};

/** A word added to the dictionary, here and in the operating system's. */
export const addToDictionary = (word: string): void => {
  const clean = word.trim();
  if (!clean) return;
  for (const one of Object.values(checkers)) one.add(clean);
  try {
    const words = new Set(personal());
    words.add(clean);
    localStorage.setItem(PERSONAL_KEY, JSON.stringify([...words].slice(-5000)));
  } catch {
    // Kept for this session only.
  }
  ignored.add(clean.toLowerCase());
  void window.vcwriter?.spelling?.addWord(clean);
};

/** Ignore it for this session: added to the checker, not saved, and asked of the system's no more. */
export const ignoreWord = (word: string): void => {
  if (!word.trim()) return;
  for (const one of Object.values(checkers)) one.add(word.trim());
  ignored.add(word.trim().toLowerCase());
};

/** Words ignored this session or added to the dictionary: the system's checker is not asked about them. */
const ignored = new Set<string>();

const STEMS: [RegExp, string][] = [
  [/ies$/, 'y'],
  [/ied$/, 'y'],
  [/ing$/, ''],
  [/ing$/, 'e'],
  [/ed$/, ''],
  [/ed$/, 'e'],
  [/es$/, ''],
  [/s$/, ''],
  [/ly$/, ''],
];

/**
 * Spanish forms back to the headword the Tesauro lists: plurals, the
 * feminine, *-mente*, and the commonest verb endings to the infinitive
 * (*caminó*, *caminaba*, *caminando* → *caminar*). Rough by design — each is
 * tried only where the word itself is not in the book.
 */
const STEMS_ES: [RegExp, string][] = [
  [/es$/, ''],
  [/s$/, ''],
  [/as$/, 'o'],
  [/a$/, 'o'],
  [/mente$/, ''],
  [/amente$/, 'o'],
  [/ó$/, 'ar'],
  [/aba$/, 'ar'],
  [/aban$/, 'ar'],
  [/ando$/, 'ar'],
  [/ado$/, 'ar'],
  [/aron$/, 'ar'],
  [/an$/, 'ar'],
  [/a$/, 'ar'],
  [/ió$/, 'er'],
  [/ió$/, 'ir'],
  [/ía$/, 'er'],
  [/ía$/, 'ir'],
  [/ían$/, 'er'],
  [/ían$/, 'ir'],
  [/iendo$/, 'er'],
  [/iendo$/, 'ir'],
  [/ido$/, 'er'],
  [/ido$/, 'ir'],
  [/ieron$/, 'er'],
  [/ieron$/, 'ir'],
  [/e$/, 'er'],
  [/e$/, 'ir'],
  [/en$/, 'er'],
  [/en$/, 'ir'],
];

/**
 * Words that mean much the same, best first, up to `limit`. Tries the word,
 * then simple stems of it (*walking* finds *walk*), and keeps the writer's
 * capitalisation.
 */
export const synonymsOf = (raw: string, limit = 8): string[] => {
  const word = raw.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '');
  if (word.length < 2 || !LETTERS.test(word)) return [];
  const lower = word.toLowerCase();
  const thesaurus = thesauri[language];
  if (!thesaurus) {
    // Not read yet: the next right-click will have it.
    void loadThesaurus().catch(() => undefined);
    return [];
  }
  const book = thesaurus;
  const lookup = (key: string): string[] => book.get(key) ?? [];
  let found = lookup(lower);
  if (found.length === 0) {
    for (const [ending, put] of language === 'es' ? STEMS_ES : STEMS) {
      if (!ending.test(lower)) continue;
      found = lookup(lower.replace(ending, put));
      if (found.length > 0) break;
    }
  }
  const seen = new Set<string>([lower]);
  const out: string[] = [];
  for (const one of found) {
    const key = one.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(one);
    if (out.length >= limit) break;
  }
  const capital = word[0] === word[0]?.toUpperCase() && word.slice(1) === word.slice(1).toLowerCase();
  const allCaps = word.length > 1 && word === word.toUpperCase();
  return out.map((one) => (allCaps ? one.toUpperCase() : capital ? one[0]!.toUpperCase() + one.slice(1) : one));
};
