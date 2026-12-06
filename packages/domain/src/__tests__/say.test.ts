import { afterEach, describe, expect, it } from 'vitest';
import { setTranslator, tx } from '../say.js';

afterEach(() => setTranslator(null));

describe('a sentence the domain writes', () => {
  it('is English with its blanks filled until a host says otherwise', () => {
    expect(tx('{count} scenes', { count: 3 })).toBe('3 scenes');
    expect(tx('Down|polarity')).toBe('Down');
  });

  it('goes through the host translator once one is plugged in', () => {
    setTranslator((phrase, vars) => (phrase === '{count} scenes' ? `${vars?.['count']} escenas` : phrase));
    expect(tx('{count} scenes', { count: 3 })).toBe('3 escenas');
  });
});
