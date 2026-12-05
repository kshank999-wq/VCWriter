// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { createProjectFile, setWritingLanguage, updateBeat } from '@vcwriter/domain';
import { grammarHits } from '../grammar-check';
import { checkWord, loadThesaurus, setSpellingLanguage, spelledRight, spellingReady, strongerVerbsOf, synonymsOf } from '../spelling';

/**
 * Spelling and the thesaurus for a book written in Spanish (addendum 49 §9,
 * from Ken: *we need everything, including the spellcheck and the edit
 * functions, to edit in Spanish*).
 */

afterEach(() => setSpellingLanguage('en'));

describe('Spanish spelling', () => {
  it('knows Spanish words, with their accents, and suggests for a slip', async () => {
    await spellingReady('es');
    expect(spelledRight('corazón', 'es').right).toBe(true);
    expect(spelledRight('pensándolo', 'es').right).toBe(true);
    const slip = spelledRight('corazon', 'es');
    expect(slip.right).toBe(false);
    expect(slip.suggestions).toContain('corazón');
  });

  it('checks the menu’s words in the project’s language', async () => {
    setSpellingLanguage('es');
    await spellingReady('es');
    expect(checkWord('perro').misspelled).toBe(false);
    expect(checkWord('perrro').suggestions).toContain('perro');
    setSpellingLanguage('en');
    expect(checkWord('perro').misspelled).toBe(true);
  });

  it('offers Spanish synonyms, finding the headword of a form, and no English verbs', async () => {
    setSpellingLanguage('es');
    await loadThesaurus('es');
    expect(synonymsOf('casa')).toContain('vivienda');
    expect(synonymsOf('caminó')).toContain('andar');
    expect(synonymsOf('Rápido')[0]).toMatch(/^\p{Lu}/u);
    expect(strongerVerbsOf('caminó')).toEqual([]);
  });

  it('spells a Spanish book against the Spanish dictionary in the Edit Check, asking about names and speech', async () => {
    let file = setWritingLanguage(createProjectFile({ title: 'Libro', format: 'novel' }), 'es');
    file = updateBeat(file, file.beats[0]!.id, {
      manuscript: {
        elements: [
          { id: '00000000-0000-4000-8000-000000000001' as never, type: 'paragraph', text: 'Le latía el corazon. Pirrip esperaba en la puerta.', characterId: null, attributes: {} },
        ],
      },
    });
    const hits = await grammarHits(file, { kind: 'all' });
    const slip = hits.find((one) => one.ruleId === 'es-spelling' && one.severity === 'error')!;
    expect(slip.fix).toBe('corazón');
    expect(hits.find((one) => one.message.includes('Pirrip'))?.severity).toBe('concern');
    expect(hits.some((one) => one.ruleId.startsWith('harper-'))).toBe(false);
  });
});
