import { isInstructional, nounsFor, startsHere } from './formats.js';
import type { ProjectFormat } from './entities/project.js';
import { tx, N_ } from './say.js';

/**
 * What a writer may **say** into the phone, and what each word means
 * (addendum 09 §10, from Ken).
 *
 * This revises §2's *five, and no more*, and the revision is worth stating
 * because the reason for the five has not gone away. §2 fixed the list at
 * Character, Plot Point, Idea, Theme and Arc for a phone that **did not know
 * which project it was in**, where the only honest thing to offer is kinds of
 * thought. The app has opened on a project list since stage 5, so a note is
 * addressed to a project before a word is spoken — and once the project is
 * known, the words that project uses are the right words. A textbook writer
 * saying *beat* means nothing; saying *section* means something exact.
 *
 * **What makes this a voice notebook is not the length of the list.** It is
 * that nothing here is filed into the manuscript: saying *character, Tom*
 * makes a note about Tom, never a character record, and the desktop still
 * places it. §2's line — the phone captures and the desktop places — is
 * untouched, and it is the line that matters.
 *
 * Three rules hold the table.
 *
 * **The structural words are the noun table's** (addendum 16 §6c): nothing
 * here spells *Scene*, so a screenplay hears Scene and Beat, a novel Chapter
 * and Passage, a textbook Section and Subsection. **What may be said is
 * generous and what is stored is one key** — a writer half-remembering their
 * own program may say *chapter* at a textbook, and it files as the unit either
 * way, because a note lost to a synonym is worse than a note in a near-enough
 * group. And **absent rather than renamed** where a format has none (addendum
 * 16 §6a): a textbook has no cast, no locations and no plot, so it is offered
 * none of them.
 */

/**
 * The stable key stored on the note.
 *
 * `unit` and `sub` are **the format's structural pair rather than a word**,
 * which is what lets one key mean Scene on a screenplay and Chapter in a
 * novel without the phone, the inbox and the database disagreeing about which
 * it was. The five §2 named keep their old spellings exactly, so every note
 * ever captured reads back as what it was.
 */
export type CaptureKey =
  | 'character'
  | 'plot_point'
  | 'idea'
  | 'theme'
  | 'arc'
  | 'setting'
  | 'research'
  | 'dialogue'
  | 'scene'
  | 'unit'
  | 'sub'
  /** One of the writer's own (§35), `my:` and its name. */
  | `my:${string}`;

export interface SpokenCategory {
  key: CaptureKey;
  /** What it is called where a writer reads it, in this format's words. */
  name: string;
  /** Everything that starts this category, lower case, longest first. */
  spoken: string[];
  /** Whether a name may follow it after a pause — *character, Tom*. */
  takesName: boolean;
}

/** Said of every format, whatever is being written. */
const ANYWHERE: ReadonlyArray<Omit<SpokenCategory, 'name'> & { name: string }> = [
  { key: 'idea', name: N_('Idea'), spoken: ['idea'], takesName: false },
  { key: 'theme', name: N_('Theme'), spoken: ['theme'], takesName: false },
  { key: 'research', name: N_('Research'), spoken: ['research', 'note to look up'], takesName: false },
];

/**
 * Said of anything with people and places in it, which is every story.
 *
 * **Dialogue is a kind of thought and never a destination** (§2), which is
 * what makes it belong here rather than being a reason to build something:
 * a line overheard on a walk is a note about how somebody talks, and the
 * desktop still places it. It takes a name for the same reason *character*
 * does — *dialogue, Mara* is the commonest thing anybody says about a line —
 * and its spoken words are deliberately **short of a bare *line***: only the
 * opening of an utterance is a command, so *line up the shot*, said with
 * nothing open, would file *up the shot* under Dialogue. A word common enough
 * to start an ordinary sentence is a word this table must not take.
 */
const STORY: ReadonlyArray<SpokenCategory> = [
  { key: 'character', name: N_('Character'), spoken: ['character'], takesName: true },
  { key: 'setting', name: N_('Setting'), spoken: ['setting', 'location', 'place'], takesName: true },
  { key: 'dialogue', name: N_('Dialogue'), spoken: ['dialogue', 'dialog', 'line of dialogue'], takesName: true },
  { key: 'plot_point', name: N_('Plot Point'), spoken: ['plot point', 'plotpoint', 'plot'], takesName: false },
  { key: 'arc', name: N_('Arc'), spoken: ['arc'], takesName: true },
];

/**
 * What can be said at this project, in the order the screen lists them.
 *
 * Nothing is stored: it is read off the format every time, so a project made
 * as a screenplay and re-read as a novel offers the novel's words with nothing
 * run — which is the same rule the rest of the program applies to a noun.
 */
/** A table's category, its name said in the writer's language. */
const said = (one: SpokenCategory): SpokenCategory => ({ ...one, name: tx(one.name) });

export const captureVocabulary = (format: ProjectFormat): SpokenCategory[] => {
  const nouns = nounsFor(format);
  const unit = nouns.unit.toLowerCase();
  const sub = nouns.sub.toLowerCase();

  /**
   * **The noun table's two words and no synonyms**, which is the one place the
   * generosity above is refused — and it was refused after a test caught what
   * it costs. Ken said *just chapter and section in that educational book*, and
   * the program calls those Section and Subsection; offering *chapter* and
   * *section* as well put **`section` on both rungs at once**, where it meant
   * the unit to somebody who knows the program and the sub to somebody using
   * Ken's words. Two levels behind one spoken word is the one ambiguity a tool
   * you cannot look at must not have, so the program's own words win and a
   * word that fits neither is kept as writing.
   */
  const structural: SpokenCategory[] = [
    { key: 'unit', name: tx(nouns.unit), spoken: [unit], takesName: false },
    { key: 'sub', name: tx(nouns.sub), spoken: [sub], takesName: false },
  ];

  /**
   * **Scene, where the format has not already taken the word**, from Ken
   * (*there also needs to be additional categories like a scene*).
   *
   * The two halves of that are one rule read twice. On a screenplay the
   * structural unit **is** a Scene, so *scene* already files as the unit and a
   * second key spelled the same way would be `section`-at-a-textbook over
   * again — two levels behind one spoken word, the one ambiguity a tool you
   * cannot look at must not have. On a novel the unit is a Chapter, and a
   * novelist saying *scene* means the dramatic unit inside one, which this
   * table had no word for at all: the note went into the writing.
   *
   * So it is **absent rather than renamed** where the word is taken, which is
   * the same answer the cast and the plot get at a textbook, and it is a story
   * word, so a textbook is offered none of it either.
   */
  const scene: SpokenCategory[] =
    unit === 'scene' || sub === 'scene'
      ? []
      : [{ key: 'scene', name: tx('Scene'), spoken: ['scene'], takesName: false }];

  /**
   * **Short form is segments and ideas** (addendum 27 §20, from Ken: *under
   * the notes for short form, it will be just segments or ideas*). A spot is
   * written in segments of audio and visual (addendum 05), with no cast to
   * keep and no plot to track, so the list is the two things a producer says.
   * The segment is the unit — addendum 05 calls a scene a Segment everywhere
   * it is written — and *scene* is heard for it, since there is no other rung
   * the word could mean here.
   */
  if (format === 'short_form') {
    return [
      { key: 'unit', name: tx('Segment'), spoken: ['segment', 'scene'], takesName: false },
      said(ANYWHERE[0] as SpokenCategory),
    ];
  }

  return isInstructional(format)
    ? [...structural, ...ANYWHERE.map(said)]
    : [...STORY.map(said), ...scene, ...structural, ...ANYWHERE.map(said)];
};

// ------------------------------------------------- the writer's own categories

/**
 * **The writer's own categories** (addendum 27 §35, from Ken, 12 November:
 * *a little gear wheel that allows you to create and delete your own
 * categories… so if you want to actually put things for a character or a
 * scene, you can actually create your own*).
 *
 * An own category is stored on the note as `my:` and its name. The key was
 * always free text (`captureKeySchema`, forty characters) and every reader
 * already keeps a key it does not know as a group of its own, so the phone,
 * the website and the desktop all show these under the name the writer gave
 * them with nothing else changed — and the prefix keeps *Idea* typed by hand
 * from ever being mistaken for the built-in `idea`.
 */
export const OWN_CATEGORY_PREFIX = 'my:';
/** Room for the name inside the key's forty characters. */
export const OWN_CATEGORY_MAX = 40 - OWN_CATEGORY_PREFIX.length;

export const isOwnCategoryKey = (key: string | null | undefined): boolean => !!key && key.startsWith(OWN_CATEGORY_PREFIX);

/** A name as typed, tidied: spaces closed up, cut to fit. Empty when there is nothing to keep. */
export const tidyOwnCategoryName = (typed: string): string => typed.replace(/\s+/g, ' ').trim().slice(0, OWN_CATEGORY_MAX).trim();

export const ownCategoryKey = (name: string): string => `${OWN_CATEGORY_PREFIX}${tidyOwnCategoryName(name)}`;

/** What the writer has changed about the list, kept per project on the phone. */
export interface CategoryChoices {
  /** Their own, in the order they were made. */
  own: string[];
  /** Built-in keys they took off the list. */
  hidden: string[];
}

export const NO_CATEGORY_CHOICES: CategoryChoices = { own: [], hidden: [] };

export interface CategoryChoice {
  key: string;
  name: string;
  takesName: boolean;
  /** Made by the writer, rather than one of the format's own. */
  own: boolean;
}

/**
 * The list the note screen shows: the format's categories the writer has not
 * hidden, then their own. **Never empty**: the last one standing cannot be
 * taken off (`canRemoveNoteCategory`), and a list somehow emptied falls back to
 * the format's own.
 */
export const categoryChoices = (format: ProjectFormat, choices: CategoryChoices = NO_CATEGORY_CHOICES): CategoryChoice[] => {
  const builtIn = captureVocabulary(format)
    .filter((one) => !choices.hidden.includes(one.key))
    .map((one) => ({ key: one.key as string, name: one.name, takesName: one.takesName, own: false }));
  const seen = new Set<string>();
  const own = choices.own
    .map(tidyOwnCategoryName)
    .filter((name) => name && !seen.has(name.toLowerCase()) && (seen.add(name.toLowerCase()), true))
    .map((name) => ({ key: ownCategoryKey(name), name, takesName: false, own: true }));
  const all = [...builtIn, ...own];
  return all.length > 0
    ? all
    : captureVocabulary(format).map((one) => ({ key: one.key as string, name: one.name, takesName: one.takesName, own: false }));
};

/** Adds an own category; unchanged if the name is empty or already on the list (either kind). */
export const addOwnCategory = (format: ProjectFormat, choices: CategoryChoices, typed: string): CategoryChoices => {
  const name = tidyOwnCategoryName(typed);
  if (!name) return choices;
  const lower = name.toLowerCase();
  const builtIn = captureVocabulary(format).find((one) => one.name.toLowerCase() === lower);
  // A built-in by the same name that was hidden is put back rather than doubled.
  if (builtIn) return { ...choices, hidden: choices.hidden.filter((key) => key !== builtIn.key) };
  if (choices.own.some((one) => one.toLowerCase() === lower)) return choices;
  return { ...choices, own: [...choices.own, name] };
};

/** Whether this one may come off the list: never the last. */
export const canRemoveNoteCategory = (format: ProjectFormat, choices: CategoryChoices): boolean =>
  categoryChoices(format, choices).length > 1;

/** Deletes an own category, or hides a built-in one. Notes already filed under it keep it. */
export const removeNoteCategory = (format: ProjectFormat, choices: CategoryChoices, key: string): CategoryChoices => {
  if (!canRemoveNoteCategory(format, choices)) return choices;
  if (isOwnCategoryKey(key)) {
    const name = key.slice(OWN_CATEGORY_PREFIX.length).toLowerCase();
    return { ...choices, own: choices.own.filter((one) => tidyOwnCategoryName(one).toLowerCase() !== name) };
  }
  return choices.hidden.includes(key) ? choices : { ...choices, hidden: [...choices.hidden, key] };
};

/** Puts the format's own categories back, keeping the writer's. */
export const restoreBuiltInCategories = (choices: CategoryChoices): CategoryChoices => ({ ...choices, hidden: [] });

/**
 * **The categories a writer can say** (from Ken, 16 November: *do the phone
 * categories by voice*): the format's own, less those hidden from the list,
 * then the writer's own, each heard by its name — *Mara*, *Act two* — so
 * saying it files a note there just as saying *idea* does. Never empty, for
 * `categoryChoices`'s reason.
 */
export const spokenVocabulary = (format: ProjectFormat, choices: CategoryChoices = NO_CATEGORY_CHOICES): SpokenCategory[] => {
  const builtIn = captureVocabulary(format).filter((one) => !choices.hidden.includes(one.key));
  const taken = new Set(builtIn.flatMap((one) => one.spoken));
  const own = categoryChoices(format, choices)
    .filter((one) => one.own)
    .map((one) => ({ key: one.key as CaptureKey, name: one.name, spoken: [spokenForm(one.name)], takesName: false }))
    // A name a built-in already answers to is the built-in's.
    .filter((one) => one.spoken[0] && !taken.has(one.spoken[0] as string));
  const all = [...builtIn, ...own];
  return all.length > 0 ? all : captureVocabulary(format);
};

/** A name as a recogniser writes it back: lower case, letters, digits and single spaces. */
export const spokenForm = (name: string): string =>
  name
    .toLowerCase()
    .replace(/[^\p{L}\p{N}' ]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Reads what was kept, tolerating anything malformed. */
export const parseCategoryChoices = (raw: string | null | undefined): CategoryChoices => {
  try {
    const value = JSON.parse(raw ?? '') as Partial<CategoryChoices>;
    const strings = (list: unknown) => (Array.isArray(list) ? list.filter((one): one is string => typeof one === 'string') : []);
    return { own: strings(value.own), hidden: strings(value.hidden) };
  } catch {
    return NO_CATEGORY_CHOICES;
  }
};

/**
 * What a stored key is called, in a format's own words.
 *
 * Falls back to the key itself rather than to nothing: a note captured under a
 * word this build has never heard of is still a note, and `inboxGroups`'
 * promise is that **the last group is never hidden**.
 */
export const captureKeyName = (key: string, format: ProjectFormat | null): string => {
  if (isOwnCategoryKey(key)) return key.slice(OWN_CATEGORY_PREFIX.length);
  if (format) {
    const found = captureVocabulary(format).find((one) => one.key === key);
    if (found) return found.name;
  }
  const loose: Record<string, string> = {
    character: tx('Character'),
    plot_point: tx('Plot Point'),
    idea: tx('Idea'),
    theme: tx('Theme'),
    arc: tx('Arc'),
    setting: tx('Setting'),
    research: tx('Research'),
    dialogue: tx('Dialogue'),
    // A note said at a novel, read at a screenplay, where the word is the
    // unit's: still a note, still headed by what the writer said.
    scene: tx('Scene'),
    unit: tx('Scene or chapter'),
    sub: tx('Beat or passage'),
  };
  return loose[key] ?? key;
};

// ------------------------------------------------- what a format is called

/**
 * The formats a writer may name out loud (addendum 09 §11, from Ken: *you can
 * say that it's a novel, a screenplay, an educational book*).
 *
 * **Generous in, one key out**, which is the vocabulary's own rule — somebody
 * says *script*, *feature* or *movie* and means a screenplay. But §10.2's
 * lesson is applied harder here than anywhere, because **making a project of
 * the wrong shape is not a note in the wrong group**: it is a document whose
 * chapters are scenes, found out about a fortnight later. So no word appears
 * on two formats, and the words that would — a bare *book*, a bare *story* —
 * are **deliberately absent**, because *book* is a novel to one writer and a
 * textbook to the next and there is no way to ask which from a pocket.
 *
 * `stage_play` before `screenplay` would be wrong for the opposite reason, so
 * matching is longest-first: *screenplay* is not read as *play*.
 */
const SPOKEN_FORMATS: ReadonlyArray<{ format: ProjectFormat; name: string; spoken: string[] }> = [
  {
    format: 'screenplay',
    name: 'Screenplay',
    spoken: ['screenplay', 'script', 'feature', 'feature film', 'film', 'movie'],
  },
  { format: 'series', name: 'Series', spoken: ['series', 'tv series', 'television series', 'tv show'] },
  { format: 'novel', name: 'Novel', spoken: ['novel'] },
  {
    format: 'instructional',
    // Ken's word for it (addendum 27 §16): *instructional book*. *Educational
    // book* is still heard, since it is what he said first.
    name: 'Instructional book',
    spoken: ['instructional book', 'instructional', 'educational book', 'textbook', 'text book', 'non-fiction book', 'course'],
  },
  {
    format: 'short_story',
    name: 'Short stories and collections',
    spoken: ['short stories', 'short story', 'collection'],
  },
  { format: 'stage_play', name: 'Stage play', spoken: ['stage play', 'play', 'theatre', 'theater'] },
  { format: 'short_form', name: 'Short form', spoken: ['short form', 'commercial', 'music video'] },
  { format: 'game', name: 'Game', spoken: ['game', 'video game', 'interactive'] },
  // A word-processor document (addendum 42): a letter, a report, an essay.
  { format: 'document', name: 'Document', spoken: ['document', 'word document', 'letter', 'report', 'essay'] },
];

/**
 * What a format is called where a writer hears it read back.
 *
 * **Every format, including one that is not started here** (addendum 30): a
 * project already in that format is on the phone's list and has to be named,
 * and a row reading `game` is the raw column value showing through. What a
 * narrowing reaches is the two readings under this one — what may be *made*.
 */
export const formatSpokenName = (format: ProjectFormat): string =>
  SPOKEN_FORMATS.find((one) => one.format === format)?.name ?? format;

/**
 * **Every format a writer may start from a pocket, and what it is called
 * there** (addendum 35 §1a).
 *
 * The phone's own project list wrote these eight out again — in a table whose
 * comment said *the same list `SPOKEN_FORMATS` offers out loud*, which is a
 * claim rather than a reading and so the second answer this project removes
 * everywhere else. It had already cost that screen two formats once. So the
 * list is here, where the words are, and the filter is `startsHere`'s for
 * addendum 30's reason: what may be **named** is not what may be **made**, a
 * game being built elsewhere, and a project already in that format still
 * needing a word through `formatSpokenName`.
 */
export const spokenFormatChoices = (): ReadonlyArray<{ format: ProjectFormat; name: string }> =>
  SPOKEN_FORMATS.filter((one) => startsHere(one.format)).map((one) => ({ format: one.format, name: one.name }));

/** Every format a writer can name, for the sentence that lists the choices. */
export const spokenFormatNames = (): string[] => spokenFormatChoices().map((one) => one.name);

/**
 * The format somebody named, or null.
 *
 * **The whole utterance has to be the format**, give or take an article: *a
 * novel* names one and *the novel is about her brother* does not. A looser
 * match would read the first sentence of a description as a choice of format,
 * and this is the one question where a wrong answer is expensive.
 */
export const formatNamed = (spoken: string): ProjectFormat | null => {
  const said = spoken
    .trim()
    .toLowerCase()
    // Both apostrophes: a recogniser writes whichever its host prefers, and a
    // format refused for the shape of a punctuation mark is the kind of failure
    // nobody can diagnose from a pocket.
    .replace(/^(it['’]?s |it is |a |an |the )+/g, '')
    .replace(/[.!?,]+$/g, '')
    .trim();
  if (said.length === 0) return null;
  for (const one of SPOKEN_FORMATS) {
    // A format built elsewhere is **not a kind from a pocket** (addendum 30).
    // *Video game* now falls to the refusal, which says the list again — and
    // that is the right answer out here: the way to a game is a website, and
    // a notebook used on a walk has no business opening one.
    if (startsHere(one.format) && one.spoken.some((phrase) => phrase === said)) return one.format;
  }
  return null;
};
