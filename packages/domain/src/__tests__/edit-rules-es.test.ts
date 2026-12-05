import { describe, expect, it } from 'vitest';
import {
  applyFix,
  checkLineEs,
  createProjectFile,
  editReviewOf,
  narrationSpansEs,
  runEditCheck,
  setEditorProfile,
  setWritingLanguage,
  updateBeat,
  writingLanguageOf,
  type LineContext,
  type ProjectFile,
} from '../index.js';

/**
 * The Edit Check for a book written in Spanish (addendum 49 §9, from Ken:
 * *we need everything, including the spellcheck and the edit functions, to
 * edit in Spanish*).
 */

const prose: LineContext = { mode: 'prose', type: 'paragraph', pov: 'unspecified', tense: 'unspecified', viewpoint: [], characters: ['Lucía', 'Andrés'], dictionary: new Set() };
const ids = (text: string, ctx: Partial<LineContext> = {}) => checkLineEs(text, { ...prose, ...ctx }).map((one) => one.ruleId);
const fixOf = (text: string, rule: string, ctx: Partial<LineContext> = {}) => {
  const found = checkLineEs(text, { ...prose, ...ctx }).find((one) => one.ruleId === rule);
  return found ? text.slice(0, found.start) + (found.fix ?? '¿?') + text.slice(found.end) : null;
};

describe('Spanish punctuation', () => {
  it('asks for the opening ¿ and ¡', () => {
    expect(ids('Lucía preguntó si vendría. Vienes mañana?')).toContain('es-missing-question-opening');
    expect(ids('Qué frío hace!')).toContain('es-missing-exclamation-opening');
    expect(ids('¿Vienes mañana? ¡Qué frío hace!')).not.toContain('es-missing-question-opening');
    // A question in the middle of a sentence opens where the question does.
    expect(ids('Si no te importa, ¿me pasas la sal?')).not.toContain('es-missing-question-opening');
  });

  it('puts the accent on a question word, and keeps the writer’s capital', () => {
    expect(fixOf('¿Que haces aquí?', 'es-interrogative-accent')).toBe('¿Qué haces aquí?');
    expect(fixOf('¿Y donde estabas?', 'es-interrogative-accent')).toBe('¿Y dónde estabas?');
    expect(fixOf('¡Como llueve!', 'es-interrogative-accent')).toBe('¡Cómo llueve!');
    expect(fixOf('¿Porque te fuiste?', 'es-por-que')).toBe('¿Por qué te fuiste?');
    expect(ids('Lo hizo porque quiso.')).not.toContain('es-por-que');
  });

  it('opens dialogue with a raya, not a hyphen, and closes the quote before the full stop', () => {
    expect(fixOf('- No sé -dijo ella.', 'es-dialogue-dash')).toBe('—No sé -dijo ella.');
    expect(fixOf('— No sé.', 'es-dialogue-dash-space')).toBe('—No sé.');
    expect(fixOf('Dijo: «Ya está.»', 'es-period-inside-quote')).toBe('Dijo: «Ya está».');
    expect(ids('—No sé —dijo ella—. Quizá mañana.')).toEqual([]);
  });

  it('removes a space after ¿ and before a comma', () => {
    expect(fixOf('¿ Vienes?', 'es-space-after-opening')).toBe('¿Vienes?');
    expect(fixOf('Vino , y se fue.', 'es-space-before-punctuation')).toBe('Vino, y se fue.');
  });
});

describe('Spanish grammar slips', () => {
  it('contracts a el and de el, but not before a name', () => {
    expect(fixOf('Fue a el mercado.', 'es-contraction')).toBe('Fue al mercado.');
    expect(fixOf('La casa de el vecino.', 'es-contraction')).toBe('La casa del vecino.');
    expect(ids('Viajó a El Salvador.')).not.toContain('es-contraction');
  });

  it('finds dequeísmo and the impersonal haber in narration', () => {
    expect(fixOf('Pienso de que llegará tarde.', 'es-dequeismo')).toBe('Pienso que llegará tarde.');
    expect(ids('Me alegro de que vengas.')).not.toContain('es-dequeismo');
    expect(fixOf('Habían muchas personas en la plaza.', 'es-haber-impersonal')).toBe('Había muchas personas en la plaza.');
    expect(ids('Habían comido temprano.')).not.toContain('es-haber-impersonal');
    // A character speaks as they speak.
    expect(ids('—Habían muchas personas —dijo Andrés.')).not.toContain('es-haber-impersonal');
  });

  it('catches the common slips of spelling and form', () => {
    expect(fixOf('Lo he echo yo.', 'es-hecho')).toBe('Lo he hecho yo.');
    expect(fixOf('Haber si llega.', 'es-a-ver')).toBe('A ver si llega.');
    expect(fixOf('Mañana va haber tormenta.', 'es-va-a-haber')).toBe('Mañana va a haber tormenta.');
    expect(fixOf('Es más mejor así.', 'es-mas-mejor')).toBe('Es mejor así.');
    expect(fixOf('Se sentó en el el banco.', 'es-repeated-word')).toBe('Se sentó en el banco.');
    expect(ids('Se puso detrás mío.')).toContain('es-adverb-possessive');
  });
});

describe('Spanish style, point of view and tense', () => {
  it('notes qualifiers, wordy phrases, clichés and the passive', () => {
    expect(ids('Era muy alto.')).toContain('es-weak-qualifier');
    expect(ids('Lo hizo con el fin de ganar.')).toContain('es-wordy-phrase');
    expect(ids('Desapareció en un abrir y cerrar de ojos.')).toContain('es-cliche');
    expect(ids('La carta fue escrita por su madre.')).toContain('es-passive-voice');
    expect(ids('No era nada.')).not.toContain('es-passive-voice');
    expect(ids('Caminó lentamente hacia la puerta.')).toContain('es-verb-adverb');
  });

  it('keeps the point of view and the tense', () => {
    expect(ids('Yo miraba la calle. Andrés pensó que nadie lo veía.', { pov: 'first_singular' })).toContain('es-pov-other-mind');
    expect(ids('Lucía cerró la puerta. Andrés pensaba en el dinero.', { pov: 'third_limited', viewpoint: ['Lucía'] })).toContain('es-pov-head-hop');
    expect(ids('Llegó tarde. Ella no sabe qué decir.', { tense: 'past' })).toContain('es-tense-present-in-past');
    expect(ids('Llega tarde. Ella dijo que no.', { tense: 'present' })).toContain('es-tense-past-in-present');
  });

  it('reads dialogue as the character’s own', () => {
    const text = '—Pienso de que es tarde —dijo Lucía—. Vámonos.';
    const spans = narrationSpansEs(text);
    expect(spans.map(([from, to]) => text.slice(from, to).trim())).toEqual(['dijo Lucía']);
  });
});

describe('a screenplay in Spanish', () => {
  const script = (type: string): Partial<LineContext> => ({ mode: 'screenplay', type });
  it('asks for INT./EXT., the time of day, and capitals', () => {
    expect(ids('INT. COCINA - DÍA', script('scene_heading'))).toEqual([]);
    expect(ids('INT. COCINA', script('scene_heading'))).toContain('es-slug-without-time');
    expect(ids('Lucía', script('character'))).toContain('es-cue-caps');
    expect(ids('—Habían dos —', script('dialogue'))).not.toContain('es-haber-impersonal');
  });
});

describe('the writing language', () => {
  const book = (lines: string[]): ProjectFile => {
    let file = createProjectFile({ title: 'Libro', format: 'novel' });
    file = updateBeat(file, file.beats[0]!.id, {
      manuscript: { elements: lines.map((text, k) => ({ id: `00000000-0000-4000-8000-00000000000${k}` as never, type: 'paragraph' as const, text, characterId: null, attributes: {} })) },
    });
    return file;
  };

  it('is English unless the project says otherwise', () => {
    const file = book(['Hola.']);
    expect(writingLanguageOf(file)).toBe('en');
    expect(writingLanguageOf(setWritingLanguage(file, 'es'))).toBe('es');
  });

  it('runs the Spanish rules on a Spanish book, and a fix is accepted like any other', () => {
    let file = setWritingLanguage(book(['Fue a el mercado.']), 'es');
    file = runEditCheck(file);
    const finding = editReviewOf(file).findings.find((one) => one.ruleId === 'es-contraction')!;
    expect(finding.message).toContain('se contrae');
    const fixed = applyFix(file, finding.key);
    expect(fixed.done).toBe(true);
    expect(fixed.file.beats[0]!.manuscript.elements[0]!.text).toBe('Fue al mercado.');
  });

  it('does not read Spanish with the English rules, nor English with the Spanish', () => {
    const spanish = runEditCheck(setWritingLanguage(book(['Era muy alto y la carta fue escrita por su madre.']), 'es'));
    expect(editReviewOf(spanish).findings.every((one) => one.ruleId.startsWith('es-') || one.ruleId.startsWith('daily-'))).toBe(true);
    const english = runEditCheck(book(['He was very tall.']));
    expect(editReviewOf(english).findings.some((one) => one.ruleId.startsWith('es-'))).toBe(false);
  });

  it('forgets the last check when the language changes', () => {
    let file = runEditCheck(setEditorProfile(book(['He was very tall.']), {}));
    expect(editReviewOf(file).findings.length).toBeGreaterThan(0);
    file = setWritingLanguage(file, 'es');
    expect(editReviewOf(file).findings).toEqual([]);
  });
});
