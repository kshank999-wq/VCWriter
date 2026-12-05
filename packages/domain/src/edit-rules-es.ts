import { isNarrowFix, MAX_FIX_WORDS, type LineContext, type RuleHit } from './edit-rules.js';

/**
 * **The Edit Check's rules for a book written in Spanish** (addendum 49 §9,
 * from Ken, 5 December: *we need everything, including the spellcheck and
 * the edit functions, to edit in Spanish*).
 *
 * The same contract as the English rules (`edit-rules.ts`): each rule reads
 * one line and says what it noticed, where, why and how sure; only a
 * mechanical slip with one right answer carries a fix of a word or two, and
 * no rule writes a sentence. Messages are in Spanish, because they are about
 * Spanish prose — the review is the book's, whatever language the menus are in.
 *
 * What differs is Spanish itself: the opening ¿ and ¡, the dialogue dash
 * (*raya*) and its incises, « » quotation marks with the full stop outside
 * them, *a el* and *de el*, *dequeísmo*, the impersonal *haber*, the accent
 * on an interrogative, and Spanish's own wordy phrases, clichés, passive and
 * *-mente* adverbs. Craft rules read **narration only**: a character speaks
 * as they speak.
 */

// --------------------------------------------------------------- reading text

const L = 'A-Za-zÁÉÍÓÚÜÑáéíóúüñ';
const WORD = new RegExp(`[${L}][${L}'’-]*`, 'g');
const escape = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * The stretches of a Spanish prose line that are narration. Speech is what
 * stands in quotation marks (« », “ ”, " ") and, in a paragraph that opens
 * with a dash, what the dashes give to the speaker: *—No sé —dijo ella—. Quizá
 * mañana.* is speech, narration (*dijo ella*), speech.
 */
export const narrationSpansEs = (text: string): Array<[number, number]> => {
  const lead = text.length - text.trimStart().length;
  let pieces: Array<[number, number]> = [[0, text.length]];
  if (text[lead] === '—') {
    const dashes = [...text.matchAll(/—/g)].map((m) => m.index ?? 0);
    pieces = [];
    for (let k = 1; k < dashes.length; k += 2) {
      // After an odd dash the narrator speaks, until the next dash.
      const from = dashes[k]! + 1;
      const to = dashes[k + 1] ?? text.length;
      if (to > from) pieces.push([from, to]);
    }
    if (lead > 0) pieces.unshift([0, lead]);
  }
  const out: Array<[number, number]> = [];
  for (const [from, to] of pieces) {
    let at = from;
    let inside = false;
    for (let k = from; k < to; k += 1) {
      const ch = text[k]!;
      const opens = ch === '«' || ch === '“' || (ch === '"' && !inside);
      const closes = ch === '»' || ch === '”' || (ch === '"' && inside);
      if (!inside && opens) {
        if (k > at) out.push([at, k]);
        inside = true;
      } else if (inside && closes) {
        inside = false;
        at = k + 1;
      }
    }
    if (!inside && at < to) out.push([at, to]);
  }
  return out;
};

/** Sentences of a stretch, with their offsets. */
const sentencesOf = (text: string, base = 0): Array<{ start: number; end: number; text: string }> => {
  const out: Array<{ start: number; end: number; text: string }> = [];
  for (const match of text.matchAll(/[^.!?…]+(?:[.!?…]+["”’»)]*|$)/g)) {
    const raw = match[0];
    const lead = raw.length - raw.trimStart().length;
    const body = raw.trim();
    if (!body) continue;
    const start = base + (match.index ?? 0) + lead;
    out.push({ start, end: start + body.length, text: body });
  }
  return out;
};

const wordsOf = (text: string, base = 0): Array<{ start: number; end: number; word: string }> =>
  [...text.matchAll(WORD)].map((m) => ({ start: base + (m.index ?? 0), end: base + (m.index ?? 0) + m[0].length, word: m[0] }));

const hit = (h: RuleHit): RuleHit => {
  if (h.fix !== undefined && !isNarrowFix(h.fix)) {
    const { fix: _dropped, ...rest } = h;
    return rest;
  }
  return h;
};

const inSpans = (spans: Array<[number, number]>, start: number, end: number): boolean => spans.some(([from, to]) => start >= from && end <= to);

/** A word in the writer's own case: *Al* at the start of a sentence, *al* elsewhere. */
const sameCase = (model: string, word: string): string =>
  model === model.toUpperCase() && model.length > 1 ? word.toUpperCase() : /^\p{Lu}/u.test(model) ? word[0]!.toUpperCase() + word.slice(1) : word;

// --------------------------------------------------------------- punctuation (every line)

const punctuation = (text: string, ctx: LineContext): RuleHit[] => {
  const out: RuleHit[] = [];
  for (const m of text.matchAll(/(\S)( {2,})(?=\S)/g)) {
    const start = (m.index ?? 0) + 1;
    out.push(hit({ ruleId: 'es-double-space', category: 'punctuation', severity: 'error', confidence: 'high', start, end: start + m[2]!.length, message: 'Más de un espacio entre palabras.', rule: 'Las palabras y las oraciones se separan con un solo espacio.', fix: ' ' }));
  }
  for (const m of text.matchAll(new RegExp(`([${L}0-9»”)])( +)([,.;:!?])(?![.\\d])`, 'g'))) {
    const start = (m.index ?? 0) + 1;
    out.push(hit({ ruleId: 'es-space-before-punctuation', category: 'punctuation', severity: 'error', confidence: 'high', start, end: start + m[2]!.length, message: 'Un espacio antes del signo de puntuación.', rule: 'La coma, el punto y los demás signos van pegados a la palabra que los precede.', fix: '' }));
  }
  for (const m of text.matchAll(/([¿¡])( +)/g)) {
    const start = (m.index ?? 0) + 1;
    out.push(hit({ ruleId: 'es-space-after-opening', category: 'punctuation', severity: 'error', confidence: 'high', start, end: start + m[2]!.length, message: `Un espacio después de «${m[1]}».`, rule: 'Los signos de apertura ¿ y ¡ van pegados a la primera palabra de la pregunta o la exclamación.', fix: '' }));
  }
  for (const m of text.matchAll(new RegExp(`([${L}]),([${L}])`, 'g'))) {
    const start = (m.index ?? 0) + 1;
    out.push(hit({ ruleId: 'es-space-after-comma', category: 'punctuation', severity: 'error', confidence: 'high', start, end: start + 1, message: 'Falta el espacio después de la coma.', rule: 'Después de la coma va un espacio.', fix: ', ' }));
  }
  for (const m of text.matchAll(/(?<![.]),,|(?<![.])\.\.(?!\.)/g)) {
    const start = m.index ?? 0;
    out.push(hit({ ruleId: 'es-doubled-mark', category: 'punctuation', severity: 'error', confidence: 'high', start, end: start + 2, message: 'El mismo signo dos veces.', rule: 'Basta una coma o un punto; tres puntos forman los puntos suspensivos.', fix: m[0][0]! }));
  }
  // ¿…? and ¡…!: Spanish opens what it closes.
  for (const [open, close, what] of [['¿', '?', 'interrogación'], ['¡', '!', 'exclamación']] as const) {
    let from = 0;
    for (let k = 0; k < text.length; k += 1) {
      const ch = text[k]!;
      if (ch === close) {
        const stretch = text.slice(from, k);
        if (!stretch.includes(open) && /\p{L}/u.test(stretch) && text[k - 1] !== close) {
          out.push(hit({ ruleId: `es-missing-${open === '¿' ? 'question' : 'exclamation'}-opening`, category: 'punctuation', severity: 'error', confidence: 'high', start: k, end: k + 1, message: `Falta el signo de apertura «${open}».`, rule: `En español, los signos de ${what} son dobles: se abren con ${open} donde empieza la ${what === 'interrogación' ? 'pregunta' : 'exclamación'} y se cierran con ${close}.` }));
        }
        from = k + 1;
      } else if (ch === '.' || ch === '…' || ch === '\n') {
        from = k + 1;
      }
    }
    const opens = [...text.matchAll(new RegExp(escape(open), 'g'))].length;
    const closes = [...text.matchAll(new RegExp(escape(close), 'g'))].length;
    if (opens > closes) {
      const at = text.lastIndexOf(open);
      out.push(hit({ ruleId: `es-unclosed-${open === '¿' ? 'question' : 'exclamation'}`, category: 'punctuation', severity: 'concern', confidence: 'medium', start: at, end: at + 1, message: `«${open}» sin su «${close}».`, rule: `Todo ${open} se cierra con ${close} donde acaba la ${what === 'interrogación' ? 'pregunta' : 'exclamación'}.` }));
    }
  }
  // An interrogative or exclamative takes its accent: ¿que → ¿qué.
  const ACCENTED: Record<string, string> = { que: 'qué', como: 'cómo', donde: 'dónde', cuando: 'cuándo', quien: 'quién', quienes: 'quiénes', cual: 'cuál', cuales: 'cuáles', cuanto: 'cuánto', cuanta: 'cuánta', cuantos: 'cuántos', cuantas: 'cuántas', adonde: 'adónde' };
  for (const m of text.matchAll(new RegExp(`[¿¡]\\s*(?:(?:y|pero|entonces|a|de|en|por|para|con|desde|hasta|hacia)\\s+)?(que|como|donde|cuando|quienes|quien|cuales|cual|cuantos|cuantas|cuanto|cuanta|adonde)(?![${L}])`, 'gi'))) {
    const word = m[1]!;
    const start = (m.index ?? 0) + m[0].length - word.length;
    out.push(hit({ ruleId: 'es-interrogative-accent', category: 'spelling', severity: 'error', confidence: 'high', start, end: start + word.length, message: `«${word}» pregunta o exclama: lleva tilde.`, rule: 'Qué, cómo, dónde, cuándo, quién, cuál y cuánto llevan tilde cuando preguntan o exclaman.', fix: sameCase(word, ACCENTED[word.toLowerCase()]!) }));
  }
  for (const m of text.matchAll(/¿\s*(porque|por que|porqué)(?![A-Za-zÁÉÍÓÚÜÑáéíóúüñ])/gi)) {
    const word = m[1]!;
    const start = (m.index ?? 0) + m[0].length - word.length;
    out.push(hit({ ruleId: 'es-por-que', category: 'spelling', severity: 'error', confidence: 'high', start, end: start + word.length, message: 'En una pregunta es «por qué», separado y con tilde.', rule: '«Por qué» pregunta; «porque» responde; «el porqué» es un sustantivo.', fix: sameCase(word, 'por qué') }));
  }
  if (ctx.mode === 'prose' && (ctx.type === 'paragraph' || ctx.type === 'blockquote')) {
    const lead = text.length - text.trimStart().length;
    // Dialogue opens with a dash (raya), not a hyphen.
    const opener = text.slice(lead).match(/^([-–]|--)\s?(?=[¿¡«"“\p{L}])/u);
    if (opener) {
      out.push(hit({ ruleId: 'es-dialogue-dash', category: 'punctuation', severity: 'error', confidence: 'high', start: lead, end: lead + opener[0].length, message: 'El diálogo se abre con raya (—), no con guion.', rule: 'En español, las intervenciones de los personajes empiezan con una raya pegada a la primera palabra: —No sé.', fix: '—' }));
    } else if (/^— +\S/.test(text.slice(lead))) {
      const end = lead + (text.slice(lead).match(/^— +/)![0].length);
      out.push(hit({ ruleId: 'es-dialogue-dash-space', category: 'punctuation', severity: 'error', confidence: 'high', start: lead, end, message: 'Un espacio después de la raya del diálogo.', rule: 'La raya que abre una intervención va pegada a la primera palabra: —No sé.', fix: '—' }));
    }
    // A hyphen between spaces standing for the incise's dash.
    for (const m of text.matchAll(/(?<=\S) - (?=\p{L})/gu)) {
      const start = (m.index ?? 0) + 1;
      out.push(hit({ ruleId: 'es-spaced-hyphen', category: 'punctuation', severity: 'concern', confidence: 'medium', start, end: start + 1, message: 'Un guion entre espacios donde va una raya.', rule: 'Los incisos del narrador y las aclaraciones van entre rayas (—), no entre guiones.', fix: '—' }));
    }
    // The full stop goes after the closing quotation mark: «Hola». not «Hola.»
    for (const m of text.matchAll(/\.([»”])(?=\s|$)/g)) {
      const start = m.index ?? 0;
      out.push(hit({ ruleId: 'es-period-inside-quote', category: 'punctuation', severity: 'error', confidence: 'medium', start, end: start + 2, message: 'El punto va después de las comillas de cierre.', rule: 'En español, el punto se escribe tras las comillas que cierran: «Ya está».', fix: `${m[1]}.` }));
    }
    const opens = (text.match(/«/g) ?? []).length + (text.match(/“/g) ?? []).length;
    const closes = (text.match(/»/g) ?? []).length + (text.match(/”/g) ?? []).length;
    if (opens !== closes) {
      const at = Math.max(text.lastIndexOf('«'), text.lastIndexOf('“'));
      out.push(hit({ ruleId: 'es-unbalanced-quotes', category: 'punctuation', severity: 'concern', confidence: 'medium', start: Math.max(0, at), end: Math.max(0, at) + 1, message: 'Las comillas de este párrafo no cierran.', rule: 'Toda comilla de apertura tiene su cierre, salvo que la cita continúe en el párrafo siguiente.' }));
    }
    const trimmed = text.trimEnd();
    if (trimmed.length > 0 && /[\p{L}0-9]$/u.test(trimmed) && trimmed.split(/\s+/).length > 3) {
      out.push(hit({ ruleId: 'es-no-closing-punctuation', category: 'punctuation', severity: 'concern', confidence: 'medium', start: trimmed.length - 1, end: trimmed.length, message: 'El párrafo termina sin puntuación.', rule: 'Un párrafo suele cerrar con punto, signo de interrogación o exclamación, raya o puntos suspensivos.' }));
    }
  }
  return out;
};

// --------------------------------------------------------------- grammar slips

const SINGULAR_HABER: Record<string, string> = { habían: 'había', hubieron: 'hubo', habrán: 'habrá', habrían: 'habría', hayan: 'haya', hubiesen: 'hubiese', hubieran: 'hubiera' };
const DEQUEISMO = 'pienso|piensa|piensan|pensaba|pensé|pensó|creo|cree|creen|creía|creí|creyó|opino|opina|opinaba|digo|dice|dicen|dijo|dije|dijeron|decía|supongo|supone|suponía|considero|considera|consideraba|imagino|imagina|imaginaba|parece|parecía|resulta|resultó|es posible|es necesario|es probable|es seguro';
const PLEONASMS: ReadonlyArray<readonly [string, string]> = [
  ['subir arriba', 'Subir ya es hacia arriba.'],
  ['subió arriba', 'Subir ya es hacia arriba.'],
  ['bajar abajo', 'Bajar ya es hacia abajo.'],
  ['bajó abajo', 'Bajar ya es hacia abajo.'],
  ['salir afuera', 'Salir ya es hacia fuera.'],
  ['salió afuera', 'Salir ya es hacia fuera.'],
  ['salir fuera', 'Salir ya es hacia fuera.'],
  ['salió fuera', 'Salir ya es hacia fuera.'],
  ['entrar adentro', 'Entrar ya es hacia dentro.'],
  ['entró adentro', 'Entrar ya es hacia dentro.'],
  ['entrar dentro', 'Entrar ya es hacia dentro.'],
  ['entró dentro', 'Entrar ya es hacia dentro.'],
  ['volver a repetir', 'Repetir ya es volver a hacer.'],
  ['volvió a repetir', 'Repetir ya es volver a hacer.'],
  ['lapso de tiempo', 'Un lapso ya es un tiempo.'],
  ['erario público', 'El erario ya es público.'],
  ['totalmente gratis', 'Gratis no admite grados.'],
  ['previsto de antemano', 'Prever ya es de antemano.'],
  ['prever de antemano', 'Prever ya es de antemano.'],
];

const grammar = (text: string, spans: Array<[number, number]>): RuleHit[] => {
  const out: RuleHit[] = [];
  const B = `(?<![${L}])`;
  const E = `(?![${L}])`;
  // a el → al; de el → del (not before a name: «a El Salvador» keeps its capital).
  for (const [pair, joined] of [['[Aa]', 'al'], ['[Dd]e', 'del']] as const) {
    // «el» in small letters only: «a El Salvador» is a name.
    for (const m of text.matchAll(new RegExp(`${B}${pair} el${E}`, 'g'))) {
      const start = m.index ?? 0;
      out.push(hit({ ruleId: 'es-contraction', category: 'grammar', severity: 'error', confidence: 'high', start, end: start + m[0].length, message: `«${m[0]}» se contrae en «${joined}».`, rule: 'Las preposiciones a y de se contraen con el artículo el: al, del. Solo se escriben separadas ante un nombre propio que lleva El (de El Salvador).', fix: sameCase(m[0], joined) }));
    }
  }
  // A word typed twice.
  for (const m of text.matchAll(new RegExp(`${B}([${L}]+)\\s+\\1${E}`, 'gi'))) {
    const word = m[1]!;
    if (word.length < 2 && !/^[ayoe]$/i.test(word)) continue;
    const start = m.index ?? 0;
    out.push(hit({ ruleId: 'es-repeated-word', category: 'grammar', severity: 'error', confidence: 'high', start, end: start + m[0].length, message: `«${word}» dos veces seguidas.`, rule: 'Una palabra repetida sin querer.', fix: word }));
  }
  // he echo → he hecho; haber si → a ver si; va haber → va a haber.
  for (const m of text.matchAll(new RegExp(`${B}(he|has|ha|hemos|habéis|han|había|habías|habíamos|habían|hubo|haber|habría|habrá)\\s+(echo|echos|echa|echas)${E}`, 'gi'))) {
    const word = m[2]!;
    const start = (m.index ?? 0) + m[0].length - word.length;
    out.push(hit({ ruleId: 'es-hecho', category: 'spelling', severity: 'error', confidence: 'high', start, end: start + word.length, message: `Tras «${m[1]}» va «hecho», con hache.`, rule: '«Hecho» es el participio de hacer; «echo» es de echar.', fix: sameCase(word, 'h' + word.toLowerCase()) }));
  }
  for (const m of text.matchAll(new RegExp(`${B}haber si${E}`, 'gi'))) {
    const start = m.index ?? 0;
    out.push(hit({ ruleId: 'es-a-ver', category: 'spelling', severity: 'error', confidence: 'high', start, end: start + 5, message: '«A ver si», de ver.', rule: '«A ver» es mirar o comprobar; «haber» es el verbo.', fix: sameCase(m[0], 'a ver') }));
  }
  for (const m of text.matchAll(new RegExp(`${B}(va|vas|van|vamos|iba|iban) haber${E}`, 'gi'))) {
    const start = (m.index ?? 0) + m[1]!.length + 1;
    out.push(hit({ ruleId: 'es-va-a-haber', category: 'grammar', severity: 'error', confidence: 'high', start, end: start + 5, message: `«${m[1]} a haber»: falta la «a».`, rule: 'La perífrasis es ir a + infinitivo: va a haber.', fix: 'a haber' }));
  }
  for (const m of text.matchAll(new RegExp(`${B}más (mejor|peor)${E}`, 'gi'))) {
    const start = m.index ?? 0;
    out.push(hit({ ruleId: 'es-mas-mejor', category: 'grammar', severity: 'error', confidence: 'high', start, end: start + m[0].length, message: `«${m[0]}»: «${m[1]}» ya es comparativo.`, rule: 'Mejor y peor ya comparan; no llevan más.', fix: sameCase(m[0], m[1]!.toLowerCase()) }));
  }
  for (const m of text.matchAll(new RegExp(`${B}(detrás|delante|encima|debajo|cerca|lejos|enfrente|alrededor) (mío|mía|tuyo|tuya|suyo|suya|nuestro|nuestra|vuestro|vuestra)${E}`, 'gi'))) {
    const start = m.index ?? 0;
    out.push(hit({ ruleId: 'es-adverb-possessive', category: 'grammar', severity: 'concern', confidence: 'high', start, end: start + m[0].length, message: `«${m[0]}»: mejor «${m[1]} de mí», «de ti», «de él»…`, rule: 'Los adverbios como detrás, delante o encima se construyen con de y el pronombre: detrás de mí.' }));
  }
  // Grammar that a character may get wrong on purpose: narration only.
  for (const m of text.matchAll(new RegExp(`${B}(${DEQUEISMO}) de que${E}`, 'gi'))) {
    const start = (m.index ?? 0) + m[1]!.length + 1;
    if (!inSpans(spans, start, start + 6)) continue;
    out.push(hit({ ruleId: 'es-dequeismo', category: 'grammar', severity: 'error', confidence: 'high', start, end: start + 6, message: `«${m[1]} de que»: sobra el «de».`, rule: 'Dequeísmo: verbos como pensar, creer o decir llevan «que», sin «de» (pienso que…).', fix: 'que' }));
  }
  for (const m of text.matchAll(new RegExp(`${B}(habían|hubieron|habrán|habrían|hayan|hubiesen|hubieran)\\s+(un|una|unos|unas|muchos|muchas|varios|varias|algunos|algunas|pocos|pocas|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|cien|mil|demasiados|demasiadas|tantos|tantas|más|menos|los|las)${E}`, 'gi'))) {
    const verb = m[1]!;
    const start = m.index ?? 0;
    if (!inSpans(spans, start, start + verb.length)) continue;
    out.push(hit({ ruleId: 'es-haber-impersonal', category: 'grammar', severity: 'error', confidence: 'medium', start, end: start + verb.length, message: `«${verb}» con un complemento plural: el haber impersonal va en singular.`, rule: 'Cuando haber indica existencia no tiene sujeto y no concuerda: había muchas personas, hubo dos heridos.', fix: sameCase(verb, SINGULAR_HABER[verb.toLowerCase()]!) }));
  }
  for (const [phrase, why] of PLEONASMS) {
    const lower = text.toLowerCase();
    for (let at = lower.indexOf(phrase); at !== -1; at = lower.indexOf(phrase, at + phrase.length)) {
      if (/\p{L}/u.test(lower[at - 1] ?? ' ') || /\p{L}/u.test(lower[at + phrase.length] ?? ' ')) continue;
      if (!inSpans(spans, at, at + phrase.length)) continue;
      out.push(hit({ ruleId: 'es-pleonasm', category: 'clarity', severity: 'info', confidence: 'medium', start: at, end: at + phrase.length, message: `«${text.slice(at, at + phrase.length)}»: dice lo mismo dos veces.`, rule: why }));
    }
  }
  for (const m of text.matchAll(new RegExp(`${B}sólo${E}`, 'gi'))) {
    const start = m.index ?? 0;
    out.push(hit({ ruleId: 'es-solo-accent', category: 'spelling', severity: 'info', confidence: 'medium', start, end: start + 4, message: '«Sólo» con tilde.', rule: 'Desde 2010, la RAE recomienda escribir «solo» sin tilde también cuando significa «solamente»; la tilde solo se admite si hay ambigüedad.' }));
  }
  return out;
};

// --------------------------------------------------------------- style and clarity (narration)

const QUALIFIERS = ['muy', 'realmente', 'bastante', 'simplemente', 'básicamente', 'totalmente', 'completamente', 'literalmente', 'sumamente', 'increíblemente', 'verdaderamente', 'tremendamente', 'absolutamente'];
const WORDY: ReadonlyArray<readonly [string, string]> = [
  ['a nivel de', 'Suele sobrar, o bastan «en» o «entre».'],
  ['en base a', 'Mejor «a partir de», «según» o «basándose en».'],
  ['de cara a', 'Suele bastar «para» o «ante».'],
  ['con el fin de', 'Suele bastar «para».'],
  ['con el objeto de', 'Suele bastar «para».'],
  ['debido al hecho de que', 'Suele bastar «porque».'],
  ['debido a que', 'Suele bastar «porque».'],
  ['en el día de hoy', 'Suele bastar «hoy».'],
  ['a día de hoy', 'Suele bastar «hoy» o «ahora».'],
  ['en el momento actual', 'Suele bastar «ahora».'],
  ['en el caso de que', 'Suele bastar «si».'],
  ['el hecho de que', 'A menudo la frase queda más clara sin ello.'],
  ['a la hora de', 'Suele bastar «al» o «para».'],
  ['llevar a cabo', 'Un verbo concreto suele decirlo mejor.'],
  ['llevó a cabo', 'Un verbo concreto suele decirlo mejor.'],
  ['cabe destacar que', 'Alarga más de lo que destaca.'],
  ['es importante señalar que', 'Alarga; la idea se sostiene sola.'],
  ['empezó a', 'La acción suele leerse con más fuerza si simplemente ocurre.'],
  ['comenzó a', 'La acción suele leerse con más fuerza si simplemente ocurre.'],
  ['se puso a', 'La acción suele leerse con más fuerza si simplemente ocurre.'],
  ['una serie de', 'A menudo más vago que el número o que «varios».'],
];
const CLICHES = [
  'en un abrir y cerrar de ojos', 'como alma que lleva el diablo', 'se le heló la sangre', 'el corazón le dio un vuelco',
  'un silencio sepulcral', 'la calma que precede a la tormenta', 'la calma antes de la tormenta', 'como caído del cielo',
  'la gota que colmó el vaso', 'contra viento y marea', 'más vale tarde que nunca', 'blanco como la nieve',
  'blanco como la leche', 'blanca como la nieve', 'frío como el hielo', 'fría como el hielo', 'fuerte como un roble',
  'pálido como un fantasma', 'pálida como un fantasma', 'muerto de miedo', 'muerta de miedo', 'se quedó de piedra',
  'como pez en el agua', 'una aguja en un pajar', 'pan comido', 'a la velocidad del rayo', 'con los ojos como platos',
  'una mirada penetrante', 'de oreja a oreja', 'un nudo en la garganta', 'mariposas en el estómago', 'el tiempo se detuvo',
  'una noche oscura y tormentosa', 'que no sabía que estaba conteniendo', 'sano y salvo', 'sana y salva', 'a fin de cuentas',
  'al pie del cañón', 'llover a cántaros', 'llovía a cántaros', 'dormir como un tronco', 'durmió como un tronco',
  'se le partió el alma', 'un rayo de esperanza', 'la cruda realidad', 'en el ojo del huracán', 'hasta la médula',
];
const IRREGULAR_PARTICIPLES = new Set(
  'hecho dicho escrito visto puesto abierto roto vuelto muerto cubierto descubierto resuelto impreso frito provisto devuelto envuelto satisfecho deshecho propuesto compuesto dispuesto supuesto expuesto'
    .split(' ')
    .flatMap((one) => [one, one.replace(/o$/, 'a'), `${one}s`, one.replace(/o$/, 'as')]),
);
const NOT_PARTICIPLES = new Set(['nada', 'cada', 'lado', 'vida', 'medida', 'salida', 'llegada', 'mirada', 'idea', 'nido', 'ruido', 'olvido', 'partido', 'sentido', 'apellido', 'vestido', 'marido', 'estado', 'soldado', 'helado', 'pescado', 'abogado', 'cuidado', 'pasado', 'grado', 'prado', 'dado', 'mercado', 'pecado', 'tejado', 'puñado']);
const SER = /^(fue|fueron|era|eran|es|son|será|serán|sería|serían|sea|sean|fuera|fueran|sido|siendo)$/i;
const GENERAL_VERBS = /^(caminó|caminaba|camina|caminan|caminaron|anduvo|andaba|fue|iba|va|miró|miraba|mira|dijo|decía|dice|habló|hablaba|habla|corrió|corría|corre|entró|entraba|salió|salía|movió|movía|cerró|abrió|puso|ponía)$/i;
const MENTE = /^[a-záéíóúñü]{3,}mente$/i;

const COMMON = new Set(
  'el la los las un una unos unas y o u e ni pero sino que de del a al en con por para sin sobre entre hasta desde hacia según tras como cuando donde mientras porque pues si no ya muy más menos también tampoco aquí allí ahí este esta estos estas ese esa esos esas aquel aquella aquellos aquellas su sus mi mis tu tus nuestro nuestra lo le les se me te nos os él ella ellos ellas yo tú usted ustedes nosotros nosotras era eran fue fueron había habían estaba estaban tenía tenían todo toda todos todas otro otra otros otras mismo misma algo nada alguien nadie cada entonces después antes luego siempre nunca solo también hacia dijo'.split(' '),
);

const style = (text: string, spans: Array<[number, number]>): RuleHit[] => {
  const out: RuleHit[] = [];
  const lower = text.toLowerCase();
  for (const [from, to] of spans) {
    const part = lower.slice(from, to);
    const words = wordsOf(text.slice(from, to), from);
    for (let k = 0; k < words.length; k += 1) {
      const w = words[k]!;
      const word = w.word.toLowerCase();
      if (QUALIFIERS.includes(word)) {
        out.push({ ruleId: 'es-weak-qualifier', category: 'clarity', severity: 'info', confidence: 'medium', start: w.start, end: w.end, message: `«${w.word}» quizá atenúa la frase.`, rule: 'Intensificadores como muy, realmente o bastante suelen debilitar la palabra en la que se apoyan; una palabra más exacta no los necesita.' });
      }
      // Passive: a form of ser, perhaps an adverb in -mente, then a participle.
      if (SER.test(word)) {
        let n = k + 1;
        if (words[n] && MENTE.test(words[n]!.word)) n += 1;
        const next = words[n];
        const form = next?.word.toLowerCase() ?? '';
        if (next && !NOT_PARTICIPLES.has(form) && (IRREGULAR_PARTICIPLES.has(form) || /[a-záéíóú]{2,}(ado|ada|ados|adas|ido|ida|idos|idas)$/.test(form))) {
          const by = /(?<![\p{L}])por(?![\p{L}])/u.test(part.slice(next.end - from, next.end - from + 40));
          out.push({ ruleId: 'es-passive-voice', category: 'style', severity: 'info', confidence: by ? 'high' : 'low', start: w.start, end: next.end, message: 'Posible voz pasiva.', rule: 'La pasiva pone primero a quien recibe la acción y puede ocultar quién actúa. Muchas veces es la elección correcta: es una nota, no un error.' });
        }
      }
      // A general verb carried by an adverb in -mente: caminó lentamente.
      const following = words[k + 1];
      if (GENERAL_VERBS.test(w.word) && following && MENTE.test(following.word)) {
        out.push({ ruleId: 'es-verb-adverb', category: 'verbs', severity: 'concern', confidence: 'medium', start: w.start, end: following.end, message: `«${w.word} ${following.word}»: un verbo general que se apoya en un adverbio.`, rule: 'Un verbo preciso suele hacer el trabajo de un verbo general y un adverbio: «caminó lentamente» puede ser «se arrastró», «paseó», «avanzó a duras penas».' });
      }
    }
    for (const [phrase, why] of WORDY) {
      for (let at = part.indexOf(phrase); at !== -1; at = part.indexOf(phrase, at + phrase.length)) {
        if (/\p{L}/u.test(part[at - 1] ?? ' ') || /\p{L}/u.test(part[at + phrase.length] ?? ' ')) continue;
        out.push({ ruleId: 'es-wordy-phrase', category: 'clarity', severity: 'info', confidence: 'medium', start: from + at, end: from + at + phrase.length, message: `«${text.slice(from + at, from + at + phrase.length)}»: quizá sobran palabras.`, rule: why });
      }
    }
    for (const phrase of CLICHES) {
      const at = part.indexOf(phrase);
      if (at === -1) continue;
      out.push({ ruleId: 'es-cliche', category: 'style', severity: 'concern', confidence: 'high', start: from + at, end: from + at + phrase.length, message: 'Una frase hecha; quizá un tópico.', rule: 'Una expresión que el lector ha leído mil veces le pasa por delante sin dejar huella; algo visto de nuevo pega más fuerte. Mantenla si la voz la pide.' });
    }
  }
  const sentences = spans.flatMap(([from, to]) => sentencesOf(text.slice(from, to), from)).filter((s) => /\p{L}/u.test(s.text));
  const lengths = sentences.map((s) => s.text.split(/\s+/).length);
  sentences.forEach((s, k) => {
    if (lengths[k]! > 50) out.push({ ruleId: 'es-long-sentence', category: 'structure', severity: 'concern', confidence: 'medium', start: s.start, end: s.end, message: `Una oración larga (${lengths[k]} palabras).`, rule: 'Una oración muy larga puede perder al lector. Quizá sea justo lo que pide el momento; conviene leerla en voz alta.' });
    const mente = (s.text.match(/[a-záéíóúñü]{3,}mente(?![\p{L}])/giu) ?? []).length;
    if (mente >= 3) out.push({ ruleId: 'es-mente-pileup', category: 'verbs', severity: 'concern', confidence: 'medium', start: s.start, end: s.end, message: `${mente} adverbios en -mente en una oración.`, rule: 'Varios adverbios en -mente seguidos suenan pesados; a menudo un verbo o un adjetivo más preciso los sustituye.' });
  });
  const first = (s: { text: string }) => (s.text.match(new RegExp(`[${L}]+`))?.[0] ?? '').toLowerCase();
  for (let k = 2; k < sentences.length; k += 1) {
    const a = first(sentences[k - 2]!);
    if (a && a === first(sentences[k - 1]!) && a === first(sentences[k]!) && !(k >= 3 && first(sentences[k - 3]!) === a)) {
      out.push({ ruleId: 'es-repeated-openings', category: 'style', severity: 'concern', confidence: 'medium', start: sentences[k - 2]!.start, end: sentences[k]!.end, message: `Tres oraciones seguidas empiezan por «${a}».`, rule: 'Los arranques repetidos pueden hacer que la prosa suene a lista, salvo que la repetición sea buscada.' });
    }
  }
  for (let k = 3; k < sentences.length; k += 1) {
    const run = lengths.slice(k - 3, k + 1);
    if (run.every((n) => n >= 6 && Math.abs(n - run[0]!) <= 2) && !(k >= 4 && Math.abs(lengths[k - 4]! - run[0]!) <= 2 && lengths[k - 4]! >= 6)) {
      out.push({ ruleId: 'es-even-rhythm', category: 'style', severity: 'info', confidence: 'low', start: sentences[k - 3]!.start, end: sentences[k]!.end, message: 'Cuatro oraciones de casi la misma longitud.', rule: 'Oraciones de longitud parecida pueden aplanar el ritmo; variarlas cambia el paso.' });
    }
  }
  const seen = new Map<string, number>();
  const all = spans.flatMap(([from, to]) => wordsOf(text.slice(from, to), from));
  all.forEach((w, k) => {
    const word = w.word.toLowerCase();
    if (word.length < 6 || COMMON.has(word) || /^\p{Lu}/u.test(w.word)) return;
    const before = seen.get(word);
    if (before !== undefined && k - before <= 15) {
      out.push({ ruleId: 'es-repeated-word-near', category: 'style', severity: 'info', confidence: 'medium', start: w.start, end: w.end, message: `«${w.word}» otra vez, ${k - before} palabras después.`, rule: 'Una palabra llamativa repetida muy cerca suele notarse. A veces el eco es lo que se busca.' });
    }
    seen.set(word, k);
  });
  return out;
};

// --------------------------------------------------------------- point of view and tense

const INTERIOR = 'pensó|pensaba|sintió|sentía|se preguntó|se preguntaba|sabía|supo|deseaba|deseó|quería|quiso|esperaba|creía|creyó|recordó|recordaba|temía|temió|decidió|sospechaba|sospechó|imaginó|imaginaba|intuyó|se dio cuenta|notó que|piensa|siente|se pregunta|sabe|desea|quiere|cree|recuerda|teme|decide|sospecha|imagina';
const PRESENT = 'es|está|tiene|hace|dice|va|sabe|piensa|quiere|mira|camina|corre|abre|sale|entra|vuelve|son|están|tienen|hacen|dicen|van|saben|piensan|quieren|miran|caminan|corren|abren|salen|entran|vuelven|soy|estoy|tengo|hago|digo|voy|sé|pienso|quiero|miro|camino|somos|estamos|tenemos|hacemos|decimos|vamos';
const PAST = 'era|estaba|tenía|hizo|dijo|fue|iba|sabía|pensó|quería|miró|caminó|corrió|abrió|salió|entró|volvió|eran|estaban|tenían|hicieron|dijeron|fueron|iban|sabían|pensaron|querían|miraron|hice|dije|fui|pensé|miré|caminé|éramos|estábamos|teníamos|hicimos|dijimos|fuimos|íbamos';
const CLITIC = '(?:\\s+(?:no|ya|también|nunca|se|le|les|lo|la|los|las|me|te|nos))*';

const pointOfView = (text: string, spans: Array<[number, number]>, ctx: LineContext): RuleHit[] => {
  const out: RuleHit[] = [];
  const names = ctx.characters.map(escape).join('|') || 'zzzz';
  const interior = new RegExp(`(?<![${L}])(él|ella|ellos|ellas|${names})${CLITIC}\\s+(${INTERIOR})(?![${L}])`, 'gi');
  for (const [from, to] of spans) {
    const part = text.slice(from, to);
    if (ctx.pov === 'first_singular' || ctx.pov === 'first_plural') {
      for (const m of part.matchAll(interior)) {
        const start = from + (m.index ?? 0);
        out.push({ ruleId: 'es-pov-other-mind', category: 'pov', severity: 'concern', confidence: 'medium', start, end: start + m[0].length, message: `El narrador cuenta lo que «${m[1]}» ${m[2]}: dentro de otra mente.`, rule: 'Un narrador en primera persona solo conoce sus propios pensamientos; los de otro personaje se ven o se adivinan, no se saben. Márcalo como intencionado si el narrador supone.' });
      }
      const self = ctx.pov === 'first_singular' ? /(?<![\p{L}])(yo|me|mi|mis|mí|conmigo)(?![\p{L}])/iu : /(?<![\p{L}])(nosotros|nosotras|nos|nuestro|nuestra|nuestros|nuestras)(?![\p{L}])/iu;
      const other = ctx.pov === 'first_singular' ? /(?<![\p{L}])(nosotros|nosotras|nuestro|nuestra)(?![\p{L}])/iu : /(?<![\p{L}])(yo|conmigo)(?![\p{L}])/iu;
      if (!self.test(part) && other.test(part) && part.split(/\s+/).length > 12) {
        const m = part.match(other)!;
        const start = from + (m.index ?? 0);
        out.push({ ruleId: 'es-pov-narrator-shift', category: 'pov', severity: 'concern', confidence: 'low', start, end: start + m[0].length, message: ctx.pov === 'first_singular' ? 'Aquí el narrador dice «nosotros» en lugar de «yo».' : 'Aquí el narrador dice «yo» en lugar de «nosotros».', rule: 'Un narrador que cambia de persona a mitad de la historia puede desconcertar. Muchas veces es deliberado.' });
      }
    }
    if (ctx.pov === 'second') {
      const m = part.match(/(?<![\p{L}])(yo|conmigo)(?![\p{L}])/iu);
      if (m) {
        const start = from + (m.index ?? 0);
        out.push({ ruleId: 'es-pov-second-first', category: 'pov', severity: 'concern', confidence: 'low', start, end: start + m[0].length, message: '«Yo» en una narración en segunda persona.', rule: 'La narración en segunda persona se dirige a «tú»; un «yo» narrador fuera del diálogo puede ser un descuido.' });
      }
    }
    if (ctx.pov === 'third_limited' && ctx.viewpoint.length > 0) {
      const others = ctx.characters.filter((name) => !ctx.viewpoint.some((v) => v.toLowerCase() === name.toLowerCase()));
      if (others.length > 0) {
        const re = new RegExp(`(?<![${L}])(${others.map(escape).join('|')})${CLITIC}\\s+(${INTERIOR})(?![${L}])`, 'g');
        for (const m of part.matchAll(re)) {
          const start = from + (m.index ?? 0);
          out.push({ ruleId: 'es-pov-head-hop', category: 'pov', severity: 'concern', confidence: 'medium', start, end: start + m[0].length, message: `${m[1]} no es el personaje focal, pero la narración sabe lo que ${m[1]} ${m[2]}.`, rule: `En tercera persona limitada, la narración solo sabe lo que puede saber ${ctx.viewpoint.join(' o ')}. La vida interior de otro personaje se muestra por lo que hace y dice, salvo que sea un cambio de foco planeado.` });
        }
      }
    }
    if (ctx.pov === 'third_objective') {
      for (const m of part.matchAll(interior)) {
        const start = from + (m.index ?? 0);
        out.push({ ruleId: 'es-pov-objective-interior', category: 'pov', severity: 'concern', confidence: 'medium', start, end: start + m[0].length, message: 'Un narrador objetivo que cuenta un estado interior.', rule: 'La narración objetiva cuenta solo lo que se ve y se oye; pensamientos y sentimientos llegan por la acción y el diálogo.' });
      }
    }
    const subject = `(?<![${L}])(él|ella|ellos|ellas|yo|nosotros|nosotras|${names})${CLITIC}\\s+`;
    if (ctx.tense === 'past') {
      for (const m of part.matchAll(new RegExp(`${subject}(${PRESENT})(?![${L}])`, 'gi'))) {
        const start = from + (m.index ?? 0);
        out.push({ ruleId: 'es-tense-present-in-past', category: 'pov', severity: 'concern', confidence: 'low', start, end: start + m[0].length, message: 'Presente en una narración en pasado.', rule: 'Una historia contada en pasado lo mantiene en la narración; el presente para una verdad general («el río corre hacia el este») suele estar bien.' });
      }
    }
    if (ctx.tense === 'present') {
      for (const m of part.matchAll(new RegExp(`${subject}(${PAST})(?![${L}])`, 'gi'))) {
        const start = from + (m.index ?? 0);
        out.push({ ruleId: 'es-tense-past-in-present', category: 'pov', severity: 'concern', confidence: 'low', start, end: start + m[0].length, message: 'Pasado en una narración en presente.', rule: 'Una historia contada en presente lo mantiene en la narración; el pasado es correcto para lo que ocurrió antes de la escena.' });
      }
    }
  }
  return out;
};

// --------------------------------------------------------------- screenplay format

const screenplay = (text: string, ctx: LineContext): RuleHit[] => {
  const out: RuleHit[] = [];
  const trimmed = text.trim();
  if (!trimmed) return out;
  if (ctx.type === 'scene_heading') {
    if (!/^(INT\.?\/EXT\.?|EXT\.?\/INT\.?|I\/E\.?|INT\.?|EXT\.?|EST\.?)\s/i.test(trimmed)) {
      out.push({ ruleId: 'es-scene-heading-start', category: 'format', severity: 'concern', confidence: 'high', start: 0, end: Math.min(text.length, 12), message: 'El encabezado de escena no empieza por INT. o EXT.', rule: 'El encabezado dice dónde ocurre la escena: INT. o EXT., el lugar y el momento — INT. CORTIJO - NOCHE.' });
    } else if (!/\s[-—–]\s*[\p{Lu}][\p{Lu}\s']+$/u.test(trimmed.toUpperCase())) {
      out.push({ ruleId: 'es-slug-without-time', category: 'format', severity: 'concern', confidence: 'medium', start: 0, end: text.length, message: 'El encabezado no dice cuándo ocurre.', rule: 'Un encabezado completo dice el lugar y el momento: INT. COCINA - DÍA. Los secundarios (MÁS TARDE, CONTINUO) son otra cosa.' });
    }
    if (trimmed !== trimmed.toUpperCase()) {
      out.push(hit({ ruleId: 'es-scene-heading-caps', category: 'format', severity: 'error', confidence: 'high', start: 0, end: text.length, message: 'El encabezado de escena no está en mayúsculas.', rule: 'Los encabezados de escena van en mayúsculas.', ...(text.split(/\s+/).length <= MAX_FIX_WORDS ? { fix: text.toUpperCase() } : {}) }));
    }
  }
  if (ctx.type === 'character' && trimmed !== trimmed.toUpperCase()) {
    out.push(hit({ ruleId: 'es-cue-caps', category: 'format', severity: 'error', confidence: 'high', start: 0, end: text.length, message: 'El nombre del personaje no está en mayúsculas.', rule: 'El nombre que encabeza un diálogo va en mayúsculas.', fix: text.toUpperCase() }));
  }
  if (ctx.type === 'transition' && trimmed !== trimmed.toUpperCase()) {
    out.push(hit({ ruleId: 'es-transition-caps', category: 'format', severity: 'error', confidence: 'high', start: 0, end: text.length, message: 'La transición no está en mayúsculas.', rule: 'Las transiciones, como CORTE A:, van en mayúsculas.', fix: text.toUpperCase() }));
  }
  if (ctx.type === 'parenthetical' && !/^\(.*\)$/.test(trimmed)) {
    out.push({ ruleId: 'es-parenthetical-brackets', category: 'format', severity: 'concern', confidence: 'medium', start: 0, end: text.length, message: 'La acotación no está entre paréntesis.', rule: 'La acotación va entre paréntesis bajo el nombre del personaje: (en voz baja).' });
  }
  if (ctx.type === 'action') {
    const words = trimmed.split(/\s+/).length;
    if (words > 70) out.push({ ruleId: 'es-long-action', category: 'format', severity: 'concern', confidence: 'medium', start: 0, end: text.length, message: `Un párrafo de acción largo (${words} palabras).`, rule: 'La acción se lee más rápido en párrafos cortos, a menudo de tres o cuatro líneas, cada uno una imagen o un momento nuevo.' });
  }
  return out;
};

const SPEECH_TYPES = new Set(['dialogue', 'parenthetical', 'lyric']);

/**
 * Every Spanish rule, over one line. In a script, dialogue is the
 * character's: only the mechanical rules read it.
 */
export const checkLineEs = (text: string, ctx: LineContext): RuleHit[] => {
  if (!text.trim()) return [];
  const out: RuleHit[] = [...punctuation(text, ctx)];
  if (ctx.mode === 'screenplay') {
    out.push(...screenplay(text, ctx));
    const narration: Array<[number, number]> = ctx.type === 'action' ? [[0, text.length]] : [];
    out.push(...grammar(text, SPEECH_TYPES.has(ctx.type) ? [] : narration));
    if (ctx.type === 'action') out.push(...style(text, narration));
    return out;
  }
  if (ctx.type !== 'paragraph' && ctx.type !== 'blockquote') return [...out, ...grammar(text, [])];
  const spans = narrationSpansEs(text);
  out.push(...grammar(text, spans), ...style(text, spans), ...pointOfView(text, spans, ctx));
  return out;
};
