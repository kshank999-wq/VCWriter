import { fillPhrase, packIsNewer, setTranslator } from '@vcwriter/domain';
import { BUNDLED_SPANISH_VERSION } from '../renderer/i18n/bundled';
import { ES } from '../renderer/i18n/es';
import { installedPack } from './language-packs';

/**
 * **The main process in the writer's language** (addendum 49 §14). Its
 * messages (a save that failed, an update refused, a dialog's title) cross
 * the bridge as finished sentences, so they are translated here, with the
 * same tables as the renderer: the Spanish that ships with the program, or
 * an installed pack. The renderer says which language whenever it changes.
 *
 * The domain's sentences said in this process (`tx()`) go through it too.
 */

const CONTEXT = /\|[a-z ]+$/;

let table: Readonly<Record<string, string>> | null = null;
let current = 'en';

/** Called by the renderer at start and on every change of language. */
export const setMainLanguage = async (id: string): Promise<void> => {
  current = id;
  if (id === 'en') {
    table = null;
    return;
  }
  const pack = await installedPack(id).catch(() => null);
  if (current !== id) return; // A later choice arrived while this one was read.
  if (pack && (id !== 'es' || packIsNewer(pack, { version: BUNDLED_SPANISH_VERSION }))) table = pack.phrases;
  else table = id === 'es' ? ES : null;
};

export const mainLanguage = (): string => current;

/** A phrase in the writer's language; not translated yet, the English. */
export const t = (english: string, vars?: Record<string, string | number>): string =>
  fillPhrase(table?.[english] ?? english.replace(CONTEXT, ''), vars);

setTranslator(t);
