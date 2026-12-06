import { z } from 'zod';

/**
 * Language packs (addendum 49 §13): the interface in another language, as a
 * file of data and nothing else. A pack is the English phrase as the key and
 * the translation as the value, with a few facts about the language around
 * it. English is never a pack; it is the keys themselves.
 *
 * A pack is read here before it is used, whoever made it: a phrase whose
 * blanks (`{count}`) or marked runs (`<0>…</0>`) do not match the English is
 * dropped, and the English shows in its place. A broken phrase never reaches
 * the screen, and a pack never carries code.
 */

export const LANGUAGE_PACK_FORMAT = 1;

/** `es`, `fr`, `pt-BR`, `zh-Hans`, `ur`. */
export const languagePackIdSchema = z.string().regex(/^[a-z]{2,3}(-[A-Z][a-z]{3})?(-[A-Z]{2})?$/, 'Not a language code');

const MAX_PHRASE = 4000;
const MAX_PHRASES = 20000;

export const languagePackSchema = z.object({
  format: z.literal(LANGUAGE_PACK_FORMAT),
  id: languagePackIdSchema,
  /** The language's own name for itself: "Español", "Français", "اردو". */
  name: z.string().min(1).max(60),
  /** Its name in English, for the list. */
  englishName: z.string().min(1).max(60),
  /** For dates and numbers: `es-ES`, `zh-CN`. */
  locale: z.string().min(2).max(20),
  direction: z.enum(['ltr', 'rtl']).default('ltr'),
  /** Later is newer: a date such as `2026.12.06`, compared as written. */
  version: z.string().min(1).max(40),
  translators: z.array(z.string().max(120)).max(50).default([]),
  phrases: z.record(z.string(), z.string()),
});

export type LanguagePack = z.infer<typeof languagePackSchema>;

/** What a pack's file says about itself, without its phrases. */
export type LanguagePackInfo = Omit<LanguagePack, 'phrases'> & { phrases: number; coverage: number | null };

export type DroppedPhrase = { english: string; why: string };

export type PackReading =
  | { ok: true; pack: LanguagePack; dropped: DroppedPhrase[]; unknown: number; coverage: number | null }
  | { ok: false; why: string };

const BLANK = /\{(\w+)\}/g;
const RUN = /<(\d+)>/g;

const blanksOf = (text: string): string => [...new Set([...text.matchAll(BLANK)].map((m) => m[1]))].sort().join(',');
const runsOf = (text: string): string => [...text.matchAll(RUN)].map((m) => m[1]).sort().join(',');
const CONTEXT = /\|[a-z ]+$/;

/** Why one translation cannot be used, or null when it can. */
export const phraseProblem = (english: string, translated: string): string | null => {
  if (translated.trim() === '') return 'It is empty.';
  if (translated.length > MAX_PHRASE) return 'It is too long.';
  const bare = english.replace(CONTEXT, '');
  if (blanksOf(bare) !== blanksOf(translated)) return `Its blanks (${blanksOf(translated) || 'none'}) are not the English ones (${blanksOf(bare) || 'none'}).`;
  if (runsOf(bare) !== runsOf(translated)) return 'Its marked words do not match the English.';
  const opened = [...translated.matchAll(RUN)].length;
  const closed = [...translated.matchAll(/<\/(\d+)>/g)].length;
  if (opened !== closed) return 'A marked run is not closed.';
  return null;
};

/**
 * Read a pack from whatever a file or the network gave. With the program's
 * own list of English phrases, phrases it does not know are set aside and
 * the share of the interface the pack covers is worked out.
 */
export const readLanguagePack = (raw: unknown, english?: readonly string[]): PackReading => {
  const parsed = languagePackSchema.safeParse(raw);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return { ok: false, why: first ? `${first.path.join('.') || 'The file'}: ${first.message}` : 'This is not a language pack.' };
  }
  if (parsed.data.id === 'en') return { ok: false, why: 'English is built in; it is not a pack.' };
  const entries = Object.entries(parsed.data.phrases);
  if (entries.length > MAX_PHRASES) return { ok: false, why: 'The pack has more phrases than the program has.' };
  const known = english ? new Set(english) : null;
  const phrases: Record<string, string> = {};
  const dropped: DroppedPhrase[] = [];
  let unknown = 0;
  for (const [key, value] of entries) {
    if (known && !known.has(key)) {
      unknown += 1;
      continue;
    }
    // A blank is a phrase not translated yet: the English shows, and that
    // is not a fault in the pack.
    if (value.trim() === '') continue;
    const why = phraseProblem(key, value);
    if (why) dropped.push({ english: key, why });
    else phrases[key] = value;
  }
  const coverage = known && known.size > 0 ? Object.keys(phrases).length / known.size : null;
  return { ok: true, pack: { ...parsed.data, phrases }, dropped, unknown, coverage };
};

export const packInfo = (pack: LanguagePack, english?: readonly string[]): LanguagePackInfo => {
  const { phrases, ...rest } = pack;
  const count = Object.keys(phrases).length;
  return { ...rest, phrases: count, coverage: english && english.length > 0 ? Math.min(1, count / english.length) : null };
};

/** The list vc-writer.com publishes at /language-packs/index.json. */
export const packCatalogSchema = z.object({
  format: z.literal(LANGUAGE_PACK_FORMAT),
  packs: z.array(
    z.object({
      id: languagePackIdSchema,
      name: z.string(),
      englishName: z.string(),
      locale: z.string(),
      direction: z.enum(['ltr', 'rtl']).default('ltr'),
      version: z.string(),
      phrases: z.number().int().nonnegative(),
      /** The share of the interface it covers, 0–1, when the site worked it out. */
      coverage: z.number().min(0).max(1).nullable().default(null),
    }),
  ),
});

export type PackCatalog = z.infer<typeof packCatalogSchema>;
export type PackCatalogEntry = PackCatalog['packs'][number];

/** Is the published pack newer than the one in hand? */
export const packIsNewer = (published: { version: string }, installed: { version: string } | null | undefined): boolean =>
  !installed || published.version.localeCompare(installed.version, 'en', { numeric: true }) > 0;

/**
 * The file a translator starts from: every English phrase, with what the
 * chosen pack already says (or a blank), in the pack's own shape so the same
 * file loads back once it is filled in.
 */
export const translationTemplate = (
  english: readonly string[],
  base: Pick<LanguagePack, 'id' | 'name' | 'englishName' | 'locale' | 'direction'> & { phrases?: Record<string, string> },
  version: string,
): LanguagePack => ({
  format: LANGUAGE_PACK_FORMAT,
  id: base.id,
  name: base.name,
  englishName: base.englishName,
  locale: base.locale,
  direction: base.direction,
  version,
  translators: [],
  phrases: Object.fromEntries(english.map((phrase) => [phrase, base.phrases?.[phrase] ?? ''])),
});
