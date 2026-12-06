import { N_ } from './say.js';
import type { ProjectFormat } from './entities/project.js';

/**
 * What a format *is*, and what it calls things (addendum 16 §1).
 *
 * Two readings, and they are here rather than in twelve places because they
 * were in twelve places. `format === 'novel' || format === 'short_story'` was
 * written out inline across the domain and the renderer, and every one of them
 * had to be found and agreed with before a third prose format could exist. One
 * of them had already drifted: `render.ts` asked `format !== 'novel'`, so a
 * short story was laid out as a screenplay.
 *
 * **A copied predicate is a decision made twice**, and the second copy is
 * always the one nobody updates.
 */

/**
 * Whether the manuscript is prose rather than a script.
 *
 * It decides the element types, the keyboard, the page geometry, the paragraph
 * style and whether there is an index — everything that differs between
 * *writing a book* and *writing a script*. An instructional book is prose: the
 * fact that it teaches changes what goes in the chapters, not how a paragraph
 * is set.
 */
export const isProseFormat = (format: ProjectFormat): boolean =>
  format === 'novel' || format === 'short_story' || format === 'instructional';

/**
 * Whether the format teaches (addendum 16 §2).
 *
 * The one thing that separates an instructional book from a novel, and the
 * only question any instructional feature should ask. Everything else about
 * the two is the same: both are prose, both have chapters, both paginate and
 * index identically.
 */
export const isInstructional = (format: ProjectFormat): boolean => format === 'instructional';

/**
 * A collection of stories (addendum 22): the short-story format, which holds
 * one story or many. Its divisions are **stories** — each a marker over the
 * sections it spans — so the Layout room sets a collection the way it sets a
 * novel, a story to a chapter, and the contents page lists the stories.
 */
export const isCollection = (format: ProjectFormat): boolean => format === 'short_story';

/**
 * **Whether this format's divisions are whole works** (addendum 20 §9ac, from
 * Ken: *it also merged story two and three together into one story for some
 * reason… it shouldn't merge these stories ever*).
 *
 * A chapter is a division **of** a novel, so taking its break off and letting
 * its words run on into the chapter before is an ordinary editorial act — it
 * is what a novelist does when two short chapters should be one. A story in a
 * collection and an episode of a series are not that: each is a whole work
 * that happens to be bound beside others, and running two of them together is
 * not an act anybody performs on purpose. It is the difference the format
 * knows and nothing else does.
 *
 * Named for the **property** rather than for the formats, `isInteractive`'s
 * reason: what every caller wants to know is *may these be run together*.
 */
export const holdsWholeWorks = (format: ProjectFormat): boolean => format === 'short_story' || format === 'series';

/**
 * Whether the work is played rather than read or watched (addendum 18).
 *
 * The one question the Interactive Narrative module asks, and it is named for
 * the **property** rather than for the format: what every caller wants to know
 * is *does this project have a narrative graph*, not *is this literally a video
 * game*. An interactive drama or a VR piece would answer yes to the first and
 * argue about the second.
 *
 * A game's manuscript is a **script** — sluglines, cues, dialogue — so this is
 * deliberately not a third branch of `isProseFormat`. What is different about a
 * game is not how a line is set; it is that the scenes are reached by choices
 * rather than in order, and that is what the graph is for.
 */
export const isInteractive = (format: ProjectFormat): boolean => format === 'game';

/** A program of this family that is not this one. */
export interface OtherProgram {
  /** What it is called, which is what a card says. */
  name: string;
  /** The one fact written down. */
  host: string;
  /** Read from the host, so there is one address rather than four. */
  url: string;
}

const other = (name: string, host: string): OtherProgram => ({ name, host, url: `https://${host}` });

/**
 * Where a format is built, when it is not built here (addendum 30).
 *
 * **A game is VC Game Studio's**, by Ken's own direction of 25 September 2026:
 * *VC Game Studio is its own program, not a mode inside VC Writer; VC Writer
 * carries only a link.* So this is the one place that knows it, and the four
 * surfaces that let somebody **start** a project ask it rather than each
 * keeping a list — the project page, the phone's project list, the website's
 * and the spoken kinds, which had three private copies of the eight formats
 * between them already.
 *
 * **It decides starting and nothing else.** `isInteractive` is untouched,
 * `'game'` stays in the schema, and addendum 18's whole module goes on
 * working: a project already in that format opens, writes, validates and plays
 * exactly as before. What is withdrawn is a *way in*, never a feature — the
 * distinction between a format this program cannot handle and one another
 * program handles better.
 */
export const builtElsewhere = (format: ProjectFormat): OtherProgram | null =>
  format === 'game' ? other('VC Game Studio', 'vc-gamestudio.com') : null;

/**
 * **Whether the project is one document in a word processor** (addendum 42).
 *
 * Every other format is written as beats on tracks. This one is a single
 * rich-text document, edited the way Word edits one, so the story workspace,
 * its rails and its tracks have nothing to show and the document workspace
 * takes the window instead.
 */
export const isWordProcessor = (format: ProjectFormat): boolean => format === 'document';

/** Whether a new project of this format is made in this program. */
export const startsHere = (format: ProjectFormat): boolean => builtElsewhere(format) === null;

/**
 * **What the format is called, in the writer's own words** (addendum 35 §1,
 * from Ken: *whenever you enter a module… in the center, I want it to be
 * titled, and it'll say novel, short story collection, etc., just so you know
 * what module you're in*).
 *
 * `nounsFor` says what a format calls its *parts* and has done since addendum
 * 16 §1; nothing said what the format itself is called, so each screen that
 * printed one wrote the list out — and the **two that print it on the desktop
 * had already drifted**, the New project grid offering *Instructional book*
 * where the importer offered *Instructional or textbook*: the same project,
 * two names, neither of them wrong and neither of them the program's.
 *
 * **The name is the program's and the list is the screen's.** Which formats a
 * screen offers, and in what order, is that screen's own business — the
 * importer shows four for a script and three for a book, and the grid has a
 * layout — so this is a record rather than an array, and nobody reads an
 * order out of it.
 *
 * Where the two spellings differed the **grid's** wins, that being where a
 * writer learns what their project is called: a name chosen on one screen and
 * contradicted on the next is the fault this removes.
 *
 * **It is deliberately not the phone's name**, which is `formatSpokenName`
 * and answers a different question: a word somebody *says* on a walk and
 * hears read back, where nobody says *Series or episodic* and Ken's own word
 * for a textbook out loud is *educational book*. Two vocabularies, one each
 * for printing and for speaking, and the rule is that a surface prints one of
 * them rather than keeping a third.
 */
const FORMAT_NAMES: Record<ProjectFormat, string> = {
  screenplay: N_('Screenplay'),
  series: N_('Series or episodic'),
  novel: N_('Novel'),
  instructional: N_('Instructional book'),
  game: N_('Video game'),
  stage_play: N_('Stage play'),
  short_story: N_('Short stories and collections'),
  short_form: N_('Short form'),
  document: N_('Document'),
  /**
   * **The ninth, which no screen offers and the record allows.** Every one of
   * the four private lists stopped at eight, so a project carrying this —
   * none can be made, and nothing stops one arriving — would have found no
   * name at all. It reads as what it is rather than falling back to
   * *Screenplay*, which would be a label naming the wrong thing.
   */
  other: N_('Other'),
};

export const formatName = (format: ProjectFormat): string => FORMAT_NAMES[format] ?? FORMAT_NAMES.screenplay;

/**
 * What a format calls its parts.
 *
 * §14 of the spec asks that a writer in Book Mode never be forced to work
 * around *Scene*, *Beat* or *Script*, and this is the whole of how that is
 * kept: **no screen names a unit itself.** Every label is read from here, so
 * a format renaming its parts renames them everywhere at once, and a surface
 * that forgot is a surface still saying "Scene" — which is findable.
 *
 * `sub` is deliberately not "beat" in prose. A beat is a unit of dramatic
 * action; the same structural slot in a textbook is a *section* and in a novel
 * is a *passage*, and calling all three a beat is what makes a professor feel
 * the software was not built for them.
 */
export interface FormatNouns {
  /** The structural unit: Scene, Chapter. */
  unit: string;
  unitPlural: string;
  /** What sits inside one: Beat, Passage, Section. */
  sub: string;
  subPlural: string;
  /**
   * What the book is divided into where a marker divides it: Chapter, Story,
   * Episode, Act. **Not the unit** — a collection's unit is a Section and its
   * division is a Story — which is why it is its own word rather than one
   * borrowed from `unit`. Layout and the chapter-page dialog both name it,
   * and each held a private `isCollection(...) ? 'Story' : 'Chapter'` until
   * this entry existed.
   */
  division: string;
  divisionPlural: string;
  /** The whole manuscript, as a surface: Script, Manuscript, Book. */
  manuscript: string;
  /** What the project is, for a title bar or a new-project screen. */
  work: string;
}

const SCRIPT_NOUNS: FormatNouns = {
  unit: N_('Scene'),
  unitPlural: N_('Scenes'),
  sub: N_('Beat'),
  subPlural: N_('Beats'),
  division: N_('Act'),
  divisionPlural: N_('Acts'),
  manuscript: N_('Script'),
  work: N_('Script'),
};

const NOUNS: Partial<Record<ProjectFormat, FormatNouns>> = {
  /**
   * A series is a script in every respect but one: what a marker divides it
   * into is an **episode**, which `defaultMarkerKind` has always said and
   * which this table had no word for until now.
   */
  series: {
    ...SCRIPT_NOUNS,
    division: N_('Episode'),
    divisionPlural: N_('Episodes'),
  },
  novel: {
    unit: N_('Chapter'),
    unitPlural: N_('Chapters'),
    sub: N_('Passage'),
    subPlural: N_('Passages'),
    division: N_('Chapter'),
    divisionPlural: N_('Chapters'),
    manuscript: N_('Manuscript'),
    work: N_('Novel'),
  },
  /**
   * Short stories and collections (addendum 22). A story is a marker over
   * its sections, so the project is a collection whether it holds one story
   * or twenty, and the work is named for that.
   */
  short_story: {
    unit: N_('Section'),
    unitPlural: N_('Sections'),
    sub: N_('Passage'),
    subPlural: N_('Passages'),
    division: N_('Story'),
    divisionPlural: N_('Stories'),
    manuscript: N_('Manuscript'),
    work: N_('Collection'),
  },
  /**
   * **Sections and subsections**, not chapters and sections.
   *
   * The first draft of this table made an instructional book's parts Chapter
   * and Section, which is how a novel with teaching in it is arranged. Ken's
   * correction is that a textbook is arranged as a **numbered outline**: a
   * section, and under it 1.1, 1.2, 1.3. So the top division is a Section and
   * what sits inside one is a Subsection, and `numbering.ts` gives them the
   * decimal numbers that make the structure legible.
   *
   * The unit's *kind* stays `chapter`, because that is what drives the opening
   * leaf and the contents page — the kind is a structural fact and the noun is
   * what this format calls it, which is the whole point of the table.
   */
  instructional: {
    unit: N_('Section'),
    unitPlural: N_('Sections'),
    sub: N_('Subsection'),
    subPlural: N_('Subsections'),
    division: N_('Chapter'),
    divisionPlural: N_('Chapters'),
    manuscript: N_('Book'),
    work: N_('Book'),
  },
  /**
   * A game is written as a script, and only the last line differs.
   *
   * It would be easy to invent a vocabulary here — nodes, encounters, beats —
   * and it would be wrong. Game writers say *scene* and *beat*, they write
   * sluglines and cues, and the pages they hand to a studio are a script. The
   * thing a game has that a screenplay does not is a **graph over** those
   * scenes (addendum 18 §3), and a graph is not a renaming.
   *
   * So the table says `Game` where the project is named and repeats the script
   * nouns everywhere else — which is the table doing its job rather than
   * failing to: a format that calls its parts what its writers call them needs
   * no entry at all, and this one has an entry only for `work`.
   */
  game: {
    ...SCRIPT_NOUNS,
    work: N_('Game'),
  },
  /**
   * A document is divided by its headings, so its parts are sections and
   * paragraphs, and the work is the document itself (addendum 42).
   */
  document: {
    unit: N_('Section'),
    unitPlural: N_('Sections'),
    sub: N_('Paragraph'),
    subPlural: N_('Paragraphs'),
    division: N_('Section'),
    divisionPlural: N_('Sections'),
    manuscript: N_('Document'),
    work: N_('Document'),
  },
};

export const nounsFor = (format: ProjectFormat): FormatNouns => NOUNS[format] ?? SCRIPT_NOUNS;

/**
 * There is deliberately **no `isBookFormat`** here.
 *
 * It was written, and every use of it was wrong. A short story is prose, keeps
 * chapter-kind units, prints chapter pages and carries a back-of-book index —
 * so a predicate meaning *more of a book than a short story is* had no honest
 * users. Every place that reached for it wanted `isProseFormat`, and the one
 * that genuinely differs — whether divisions are numbered 1, 2, 3 or I, II,
 * III — is a fact about counting rather than about book-ness, and says so
 * where it is asked.
 */
