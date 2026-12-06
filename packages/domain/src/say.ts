/**
 * **Sentences the domain writes, in the writer's language** (addendum 49
 * §14). The domain says its sentences in English through `tx()`, with named
 * blanks rather than spliced strings, so a language can reorder them. It
 * stays English (and pure, for the server and the tests) until a host plugs
 * in its own translator: the desktop's renderer and main process do, with
 * the same phrase tables as the rest of the program.
 *
 * Only what is said to the writer goes through `tx()`. Names stored in a
 * project, identifiers, and text sent to the AI stay English.
 */

export type Translator = (english: string, vars?: Record<string, string | number>) => string;

/** A word English uses for two things takes a context after a bar: `Down|polarity`. */
const CONTEXT = /\|[a-z ]+$/;

export const fillPhrase = (phrase: string, vars?: Record<string, string | number>): string =>
  vars ? phrase.replace(/\{(\w+)\}/g, (whole, name: string) => (name in vars ? String(vars[name]) : whole)) : phrase;

const english: Translator = (phrase, vars) => fillPhrase(phrase.replace(CONTEXT, ''), vars);

let translator: Translator = english;

/** The host's translator; null puts English back. */
export const setTranslator = (next: Translator | null): void => {
  translator = next ?? english;
};

/** A sentence for the writer, in their language. */
export const tx = (phrase: string, vars?: Record<string, string | number>): string => translator(phrase, vars);

/**
 * Marks a phrase kept in a table and said later with `tx(phrase)`: a
 * constant is made before any language is chosen.
 */
export const N_ = (phrase: string): string => phrase;
