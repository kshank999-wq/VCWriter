import { Fragment, type ReactNode } from 'react';
import { t } from './index';

/**
 * A translated sentence that keeps its inline markup (addendum 49). The
 * English names each emphasised run `<0>…</0>` and each value `{name}`, so a
 * translation can move them where its own word order puts them. The parts
 * give `0` as a function of the run's words — `(s) => <em>{s}</em>` — and
 * each value by its name.
 *
 * A tag or a value the sentence names but `parts` does not give is shown as
 * its text, so a slip in a translation never loses words.
 */
export type RichParts = Record<string, ReactNode | ((inner: string) => ReactNode)>;

const TOKEN = /<(\d+)>([\s\S]*?)<\/\1>|\{(\w+)\}/g;

export const tr = (english: string, parts: RichParts = {}): ReactNode => {
  const said = t(english);
  const out: ReactNode[] = [];
  let at = 0;
  let key = 0;
  for (const match of said.matchAll(TOKEN)) {
    if (match.index! > at) out.push(said.slice(at, match.index));
    const [whole, tag, inner, name] = match;
    if (tag !== undefined) {
      const part = parts[tag];
      out.push(<Fragment key={key++}>{typeof part === 'function' ? part(inner ?? '') : (inner ?? '')}</Fragment>);
    } else {
      const part = parts[name!];
      out.push(<Fragment key={key++}>{part === undefined || typeof part === 'function' ? whole : part}</Fragment>);
    }
    at = match.index! + whole.length;
  }
  if (at < said.length) out.push(said.slice(at));
  return out.length === 1 && typeof out[0] === 'string' ? out[0] : <>{out}</>;
};
