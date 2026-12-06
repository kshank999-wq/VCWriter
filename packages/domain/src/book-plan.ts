import { structureNumbers } from './numbering.js';
import { tx, N_ } from './say.js';
import { headingLine, printsBookHeadings, sectionHeading as bookSectionHeading, subsectionHeading as bookSubsectionHeading } from './book-headings.js';
import {
  MAX_BLANK_PAGES,
  PART_KINDS,
  bookPartSchema,
  partInsetSchema,
  type BookPart,
  type PartInset,
  type PartKind,
  sectionLayoutSchema,
  type SectionLayout,
} from './entities/book.js';
import type { ManuscriptElement } from './entities/manuscript.js';
import { parseInline, type InlineSpan } from './entities/inline.js';
import { chapterLeafContent, chapterPageStyleSchema, type LineStyle } from './chapter-style.js';
import { chapterPageSchema } from './entities/structure.js';
import { contentsDivisions, type ChapterPageContent, type PlacedMarker } from './markers.js';
import { bookNames, bookSettingsOf, setBookSettings } from './book-layout.js';
import { beatsInScript, unitsInStoryOrder } from './selectors.js';
import { newId } from './ids.js';
import { partHasStyle, partLogo, partPlacement, partStyleOf, proseStyleBase, type PartStyle, type PartStylePatch } from './part-style.js';
import { holdsWholeWorks, isCollection } from './formats.js';
import { lineTypeOf, setByWriter, type ParagraphAlign } from './writing-type.js';
import { placeFigure } from './instructional.js';
import { copyrightLines, copyrightOf, type CopyrightLine } from './copyright-page.js';
import { titlePageContent, titlePageFieldsOf, type TitlePageContent } from './title-page.js';
import { aboutAuthorOf, acknowledgementsOf, authorLinksShown, type AuthorPhotoShape } from './back-matter.js';
import { EXTRA_WORDS, bibliographyEntries, bibliographyOf, extraHeading, glossaryEntries, glossaryLetter, glossaryOf, readerExtraOf } from './back-matter-pages.js';
import { bibliographyHeadingOf, referenceBibliography } from './citation-style.js';
import { citationSettingsOf } from './citations.js';
import type { BookPage } from './book-pages.js';
import type { ProjectFile } from './project-file.js';

/**
 * The plan of the book (addendum 20 §5): the parts in front of the story and
 * behind it, and the whole book as a sequence of blocks.
 *
 * Two rules shape it. **The story is not a part** — it is the manuscript in
 * story order, and nothing here reorders it. And **a part with a reading
 * behind it stores only its place**: the contents page's rows, the index's
 * entries and the chapter pages all come from readings that already exist,
 * and a part record that held a copy of any of them would be a second answer.
 */

// ------------------------------------------------------------------- kinds

export type PartCarries = 'text' | 'reading' | 'plate';
export type PartHalf = 'front' | 'back' | 'either';

export interface PartKindInfo {
  kind: PartKind;
  name: string;
  carries: PartCarries;
  half: PartHalf;
  /** A book has one of these, or none. */
  once: boolean;
  /** Said on the list, so the writer knows what they are adding. */
  note: string;
}

const info = (
  kind: PartKind,
  name: string,
  carries: PartCarries,
  half: PartHalf,
  once: boolean,
  note: string,
): PartKindInfo => ({ kind, name, carries, half, once, note });

export const PART_INFO: Record<PartKind, PartKindInfo> = {
  half_title: info('half_title', N_('Half title'), 'reading', 'front', true, N_('the title alone, on the first leaf')),
  title_page: info('title_page', N_('Title page'), 'reading', 'front', true, N_('title, author and publisher')),
  copyright: info('copyright', N_('Copyright'), 'text', 'front', true, N_('the notice, the ISBN, the edition')),
  dedication: info('dedication', N_('Dedication'), 'text', 'front', true, N_('a few lines, on a page of their own')),
  epigraph: info('epigraph', N_('Epigraph'), 'text', 'front', true, N_('a quotation before the story')),
  contents: info('contents', N_('Contents'), 'reading', 'front', true, N_('the chapters and where they begin')),
  foreword: info('foreword', N_('Foreword'), 'text', 'front', false, N_('by somebody other than the author')),
  preface: info('preface', N_('Preface'), 'text', 'front', false, N_('the author, on the book')),
  introduction: info('introduction', N_('Introduction'), 'text', 'front', false, N_('the author, on the subject')),
  prologue: info('prologue', N_('Prologue'), 'text', 'front', false, N_('story before the story')),
  epilogue: info('epilogue', N_('Epilogue'), 'text', 'back', false, N_('story after the story')),
  afterword: info('afterword', N_('Afterword'), 'text', 'back', false, N_('the author, afterwards')),
  acknowledgements: info('acknowledgements', N_('Acknowledgements'), 'text', 'back', false, N_('thanks to the people who helped make the book')),
  // The three the back matter's handoff added (§17). An appendix and a
  // reader extra may each appear several times; a bibliography is one list.
  appendix: info('appendix', N_('Appendix'), 'text', 'back', false, N_('supporting material that would interrupt the story')),
  bibliography: info('bibliography', N_('Bibliography'), 'text', 'back', true, N_('sources and references used for research')),
  reader_extra: info('reader_extra', N_('Reader extras'), 'text', 'back', false, N_('calls to action and teasers')),
  glossary: info('glossary', N_('Glossary'), 'text', 'back', false, N_('the terms, explained')),
  about_the_author: info('about_the_author', N_('About the author'), 'text', 'back', true, N_('a short biography')),
  also_by: info('also_by', N_('Also by'), 'text', 'back', true, N_('the author’s other books')),
  index: info('index', N_('Index'), 'reading', 'back', true, N_('the marks the writer placed, with their pages')),
  plate: info('plate', N_('Art page'), 'plate', 'either', false, N_('a picture that fills the page, edge to edge')),
  /**
   * **A page of your own** (§19). `text` so it carries words, `either` so it
   * may stand in the story where the blank leaf it replaced stood, and not
   * `once` because a book may have as many as a writer puts in.
   */
  leaf: info('leaf', N_('A page of your own'), 'text', 'either', false, N_('a picture, a few words, or both — set like any other page')),
};

export const partInfo = (kind: PartKind): PartKindInfo => PART_INFO[kind];

/** The kinds a writer may add, in the order the list offers them. */
export const ADDABLE_KINDS: readonly PartKind[] = PART_KINDS;

// ------------------------------------------------------------------- parts

/**
 * The parts nearly every book has (§5). Ids are fixed words rather than
 * fresh ids, so a book that has never touched its plan reads the same list
 * every time and a test can name them.
 */
export const defaultParts = (): BookPart[] =>
  (['half_title', 'title_page', 'copyright', 'contents', 'about_the_author'] as const).map((kind) =>
    bookPartSchema.parse({ id: `default:${kind}`, kind }),
  );

/** The plan as it stands: the writer's, or the default until they touch it. */
export const partsOf = (file: ProjectFile): BookPart[] => bookSettingsOf(file).parts ?? defaultParts();

/**
 * Which half a part stands in. A plate before a chapter is in the story; one
 * with no chapter to face is in the front matter if it says so, at the back
 * otherwise (§9).
 */
/**
 * **The record a part stands in front of** (§19), where it stands in one.
 *
 * `beforeId` is the general anchor — a manuscript element, a marker, another
 * part — and `beforeMarkerId` is the older and narrower spelling a plate
 * facing a chapter still writes, so nothing about an existing book moves.
 * One reading, because *where does this page stand* must have one answer.
 */
export const anchorOf = (part: Pick<BookPart, 'beforeId' | 'beforeMarkerId'>): string | null =>
  part.beforeId ?? part.beforeMarkerId ?? null;

export const halfOf = (part: BookPart): 'front' | 'body' | 'back' => {
  const half = PART_INFO[part.kind].half;
  if (half !== 'either') return half;
  if (anchorOf(part)) return 'body';
  return part.inFront ? 'front' : 'back';
};

/**
 * The designed pages standing in front of a record, in the order they were
 * put there (§19). A reading over the plan, so cutting the words the page
 * hangs on takes the page with nothing run.
 */
export const pagesBeforeRecord = (parts: readonly BookPart[], recordId: string): BookPart[] =>
  /**
   * **`beforeId` and nothing else.** A plate facing a chapter writes
   * `beforeMarkerId`, the older spelling, and is drawn by the facing-plate
   * path — so filtering on the new field alone keeps the two apart without
   * excluding a plate by **kind**, which the first draft did and which left
   * a picture asked for on a blank leaf emitted among the back matter
   * instead of where the leaf stood (§19a).
   */
  parts.filter((part) => part.beforeId === recordId);

/**
 * **Where a page reads as being**, which is not the same question as where it
 * is emitted (§19a).
 *
 * `halfOf` answers *which loop draws this* — and an anchored page is drawn by
 * neither, in the run beside the leaf it was made from, which is why it
 * answers **body**. That is right about the emission and wrong as a sentence
 * about a page anchored at the **end of the book**, which stands after
 * everything: the designed page's own screen read *the story* about a page
 * past the back matter, which is §19's own fault in the other direction.
 *
 * Making `halfOf` say *back* instead was measured and is worse: it puts the
 * page in `backParts` as well as in the run, so the book grew by a page and
 * the rail listed it twice. Two questions, two readings.
 */
export const partArea = (
  part: BookPart,
  /**
   * **And a page anchored in front of another page is in that page's half**
   * (§9aq). A page the writer set in the sheet between the last story and the
   * back matter is anchored on the back matter's first part, and `halfOf`
   * answers *body* because it is drawn in the run — so the screen read *the
   * story* about a page standing past the last of them. Passing the parts is
   * what lets the anchor be looked up; without them it answers as before.
   */
  parts: readonly BookPart[] = [],
  seen: readonly string[] = [],
): 'front' | 'story' | 'back' => {
  const anchor = anchorOf(part);
  if (anchor === BOOK_END) return 'back';
  const on = anchor && !seen.includes(anchor) ? parts.find((one) => one.id === anchor) : undefined;
  if (on) return partArea(on, parts, [...seen, anchor as string]);
  const half = halfOf(part);
  return half === 'body' ? 'story' : half;
};

export const frontParts = (parts: readonly BookPart[]): BookPart[] => parts.filter((part) => halfOf(part) === 'front');
export const backParts = (parts: readonly BookPart[]): BookPart[] => parts.filter((part) => halfOf(part) === 'back');

const writeParts = (file: ProjectFile, parts: BookPart[]): ProjectFile => setBookSettings(file, { parts });

/** The heading a part prints, the kind's name where the writer gave none. */
export const partTitle = (part: BookPart): string => part.title.trim() || PART_INFO[part.kind].name;

/**
 * **The heading a page prints, where the writer typed none** — asked of what
 * the page is, not only of its kind.
 *
 * A reader extra is four pages under one kind (§17): its card has always said
 * it *will be headed “Questions for Discussion” unless you type something
 * else*, and the page printed **Reader extras**, the kind's name, because
 * nothing read what the extra was. Now its heading is its purpose's
 * (`extraHeading`: *Questions for Discussion*, *Sign Up for the Newsletter*,
 * *Also by …*), and a bibliography's is its style's (addendum 43 §8). Every
 * place that prints or lists a page's heading reads it here — the page, the
 * contents, the eBook, Word and the rail — so they cannot disagree.
 */
export const partHeading = (part: BookPart, file?: ProjectFile): string => {
  if (part.title.trim()) return part.title.trim();
  if (part.kind === 'bibliography') return bibliographyLines(part, file).heading;
  if (part.kind === 'reader_extra') {
    const kind = readerExtraOf(part).kind;
    return file ? extraHeading(file, kind) : EXTRA_WORDS[kind].heading;
  }
  return PART_INFO[part.kind].name;
};

/**
 * **One division laid out on its own terms** (addendum 43 §10): its own heads
 * and foot, the heads on its opening page, a restart of the page numbers, or
 * roman numbers. A layout put back to the book's in every respect is removed
 * rather than kept as a record that changes nothing.
 */
export const setSectionLayout = (file: ProjectFile, id: string, patch: Partial<Omit<SectionLayout, 'id'>>): ProjectFile => {
  const settings = bookSettingsOf(file);
  const now = sectionLayoutSchema.parse({ ...(settings.sections.find((one) => one.id === id) ?? { id }), ...patch, id });
  const plain = now.verso === null && now.recto === null && now.foot === null && !now.headsOnOpening && !now.restart && now.numbering === null;
  const others = settings.sections.filter((one) => one.id !== id);
  return setBookSettings(file, { sections: plain ? others : [...others, now] });
};

/**
 * **What a bibliography page prints** (addendum 43 §8): the References
 * library's bibliography, in the book's citation style, where the page is set
 * to take it and the library has anything to give — otherwise the sources
 * typed on the page. `fromLibrary` says which, so the screen can say it.
 */
export const bibliographyLines = (part: BookPart, file?: ProjectFile): { fromLibrary: boolean; lines: string[]; heading: string } => {
  if (file && bibliographyOf(part).fromLibrary) {
    const library = referenceBibliography(file);
    if (library.length > 0) {
      return {
        fromLibrary: true,
        lines: library.map((entry) => entry.text),
        heading: part.title.trim() || bibliographyHeadingOf(citationSettingsOf(file)),
      };
    }
  }
  return { fromLibrary: false, lines: bibliographyEntries(part).map((entry) => entry.text), heading: partTitle(part) };
};

/**
 * Add a part. A kind the book has one of already is refused — a second
 * contents page is a mistake and not a choice. A front-matter part goes at
 * the end of the front matter, a back-matter part at the end of the book.
 */
export const addPart = (
  file: ProjectFile,
  kind: PartKind,
  input: Partial<Omit<BookPart, 'id' | 'kind'>> = {},
  /**
   * **Where it goes in** (§9ab, from Ken: *I should be able to insert a page
   * at any point. That page can be anything*). The id of the part it stands
   * **in front of**, which is the blank leaf's own rule (`blankBefore`) said
   * of a page: one meaning for *insert here*, and the page in hand moves
   * down. Null appends to its half, which is what every caller did before and
   * what the menu still does where no page is in hand.
   *
   * **`BOOK_END` appends too, and says so** (§9ap): a page of art asked for on
   * the last page of a book with no back matter stands in front of nothing, so
   * the end of the book is the position — which is the same answer appending
   * gives, said deliberately rather than reached by an id this function
   * happens not to recognise.
   */
  before: string | null = null,
): { file: ProjectFile; partId: string | null } => {
  const parts = partsOf(file);
  if (PART_INFO[kind].once && parts.some((part) => part.kind === kind)) return { file, partId: null };
  const part = bookPartSchema.parse({ ...input, id: newId() as string, kind });
  const half = halfOf(part);
  // Only within its own half: the story stands between them and nothing
  // crosses it, which is `movePart`'s rule and the reason a dedication
  // cannot be inserted in front of the index.
  const at =
    before === null || before === BOOK_END ? -1 : parts.findIndex((one) => one.id === before && halfOf(one) === half);
  if (at !== -1) {
    return { file: writeParts(file, [...parts.slice(0, at), part, ...parts.slice(at)]), partId: part.id };
  }
  if (half === 'front') {
    const last = parts.map((one) => halfOf(one)).lastIndexOf('front');
    const put = last === -1 ? 0 : last + 1;
    return { file: writeParts(file, [...parts.slice(0, put), part, ...parts.slice(put)]), partId: part.id };
  }
  return { file: writeParts(file, [...parts, part]), partId: part.id };
};

export const removePart = (file: ProjectFile, partId: string): ProjectFile =>
  writeParts(
    file,
    partsOf(file).filter((part) => part.id !== partId),
  );

export const updatePart = (
  file: ProjectFile,
  partId: string,
  patch: Partial<Omit<BookPart, 'id' | 'kind'>>,
): ProjectFile =>
  writeParts(
    file,
    partsOf(file).map((part) => (part.id === partId ? bookPartSchema.parse({ ...part, ...patch }) : part)),
  );

/**
 * Move a part up or down among the parts of its own half. The story stands
 * between the halves and nothing crosses it: a dedication cannot be moved
 * behind the last chapter by pressing ↓ enough times.
 */
export const movePart = (file: ProjectFile, partId: string, direction: -1 | 1): ProjectFile => {
  const parts = partsOf(file);
  const at = parts.findIndex((part) => part.id === partId);
  if (at === -1) return file;
  const mine = halfOf(parts[at] as BookPart);
  let other = at + direction;
  while (other >= 0 && other < parts.length && halfOf(parts[other] as BookPart) !== mine) other += direction;
  if (other < 0 || other >= parts.length) return file;
  const next = parts.slice();
  const [moved] = next.splice(at, 1);
  next.splice(other, 0, moved as BookPart);
  return writeParts(file, next);
};

/**
 * Put a part before another, or at the end of its half. The halves hold:
 * a part dragged onto the other half is left where it was, since the story
 * stands between them and nothing crosses it.
 */
export const placePart = (file: ProjectFile, partId: string, beforePartId: string | null): ProjectFile => {
  if (partId === beforePartId) return file;
  const parts = partsOf(file);
  const moving = parts.find((part) => part.id === partId);
  if (!moving) return file;
  const half = halfOf(moving);
  const rest = parts.filter((part) => part.id !== partId);
  let at: number;
  if (beforePartId === null) {
    const last = rest.map((part) => halfOf(part)).lastIndexOf(half);
    at = last === -1 ? (half === 'front' ? 0 : rest.length) : last + 1;
  } else {
    const target = rest.find((part) => part.id === beforePartId);
    if (!target || halfOf(target) !== half) return file;
    at = rest.indexOf(target);
  }
  return writeParts(file, [...rest.slice(0, at), moving, ...rest.slice(at)]);
};

/**
 * Move a part into the front matter or the back (§9k, from Ken: *you can drag
 * things into it*). The two areas are drop targets, and this is what a drop on
 * one means.
 *
 * **Most parts have no choice and the refusal says so.** A copyright page is
 * front matter and an index is back matter because that is what those pages
 * are, not because of where they were dropped — so the act refuses in a
 * sentence rather than moving something a book would print wrongly. What
 * really moves is an **art page**, which is the one kind that belongs wherever
 * a writer wants it, and that is `inFront`'s whole reason for existing (§8).
 */
export const partToHalf = (
  file: ProjectFile,
  partId: string,
  half: 'front' | 'back',
): { file: ProjectFile; refusal: string | null } => {
  const part = partsOf(file).find((one) => one.id === partId);
  if (!part) return { file, refusal: null };
  if (halfOf(part) === half) return { file, refusal: null };
  const fixed = PART_INFO[part.kind].half;
  if (fixed !== 'either') {
    const name = tx(PART_INFO[part.kind].name);
    return {
      file,
      refusal:
        fixed === 'front'
          ? tx('{part} belongs in the front matter. That is what the page is, so it stays there.', { part: name })
          : tx('{part} belongs in the back matter. That is what the page is, so it stays there.', { part: name }),
    };
  }
  // An art page facing a chapter comes out of the story to go to either half.
  const moved = updatePart(file, partId, { inFront: half === 'front', beforeMarkerId: null });
  return { file: placePart(moved, partId, null), refusal: null };
};

/** Whether a kind can still be added: once-only kinds the book already has cannot. */
export const mayAdd = (file: ProjectFile, kind: PartKind): boolean =>
  !PART_INFO[kind].once || !partsOf(file).some((part) => part.kind === kind);

// ------------------------------------------------------- pictures in a part

/**
 * Whether a kind's words run as paragraphs a picture can cut into (§8): the
 * prose parts do; a dedication, an epigraph and a copyright notice stand
 * alone on a page of their own, and a reading part has no words at all.
 */
export const partTakesInsets = (kind: PartKind): boolean =>
  PART_INFO[kind].carries === 'text' && kind !== 'dedication' && kind !== 'epigraph' && kind !== 'copyright';

/**
 * **Whether the words on this page are the writer's own** (§17e, from Ken:
 * *when I add a dedication page, it doesn't allow me to actually add any text
 * to it*).
 *
 * A half title and a title page print the **book's** title, read from one
 * place (§3a), and a copyright page prints its own fields (§15). A dedication
 * and an epigraph print `part.text` and nothing else, which nothing but the
 * part dialog could ever type — and the part dialog stopped being reachable
 * for them the day the designed-page screen took the double-click (§9n) and
 * the inspector that held the only other route was removed (§9u). So the
 * screen that replaced it asks this and carries the box.
 */
export const partCarriesOwnWords = (kind: PartKind): boolean =>
  partPlacement(kind) === 'block' && PART_INFO[kind].carries === 'text' && kind !== 'copyright';

/**
 * **How many paragraphs a page prints** (§19a, from Ken: *on the reader's
 * extra page there needs to be the ability to add a picture*).
 *
 * The page itself already knew: a glossary, a bibliography and a reader extra
 * hold **records** rather than prose, and `partOwnBlocks` reads their
 * paragraphs off those records — with the comment over it saying *the page
 * and the panel cannot then disagree about what it says*. The panel never
 * asked: it counted `part.text`, which on those three is empty whatever is on
 * the page, so the control that cuts a picture into the words could only ever
 * say **write a paragraph first** — a control that can only refuse.
 *
 * This is that count, said in one place so the two really cannot disagree.
 */
export const partParagraphs = (part: BookPart, file?: ProjectFile): string[] => {
  const listed: string[] = [];
  if (part.kind === 'glossary') {
    for (const entry of glossaryEntries(part)) listed.push(entry.definition);
  } else if (part.kind === 'bibliography') {
    listed.push(...bibliographyLines(part, file).lines);
  } else if (part.kind === 'reader_extra') {
    const own = readerExtraOf(part);
    if (own.kind === 'newsletter') {
      for (const line of paragraphsOf(own.message)) listed.push(line);
      if (own.link.trim()) listed.push(own.link.trim());
    } else if (own.kind === 'questions') {
      for (const one of own.questions.filter((two) => two.text.trim().length > 0)) listed.push(one.text);
    } else if (own.kind === 'also_by') {
      for (const one of own.titles.filter((two) => two.title.trim().length > 0)) listed.push(one.title);
    } else {
      // A preview: its lead-in, then the extract (addendum 43 §18).
      if (own.leadIn.trim()) listed.push(own.leadIn.trim());
      listed.push(...paragraphsOf(part.text));
    }
  }
  return listed.length > 0 ? listed : paragraphsOf(part.text);
};

const withInsets = (file: ProjectFile, partId: string, change: (insets: PartInset[]) => PartInset[]): ProjectFile =>
  writeParts(
    file,
    partsOf(file).map((part) => (part.id === partId ? bookPartSchema.parse({ ...part, insets: change(part.insets) }) : part)),
  );

const clampSpan = (span: number | undefined): number =>
  Math.min(INSET_SPAN.max, Math.max(INSET_SPAN.min, span ?? INSET_SPAN.default));

/** Cut a picture into a part's text, beside the paragraph named (nought is the first). */
export const addPartInset = (
  file: ProjectFile,
  partId: string,
  input: Partial<Omit<PartInset, 'id'>> = {},
): { file: ProjectFile; insetId: string | null } => {
  const part = partsOf(file).find((one) => one.id === partId);
  if (!part || !partTakesInsets(part.kind)) return { file, insetId: null };
  const inset = partInsetSchema.parse({ ...input, span: clampSpan(input.span), id: newId() as string });
  return { file: withInsets(file, partId, (insets) => [...insets, inset]), insetId: inset.id };
};

export const updatePartInset = (file: ProjectFile, partId: string, insetId: string, patch: Partial<Omit<PartInset, 'id'>>): ProjectFile =>
  withInsets(file, partId, (insets) =>
    insets.map((inset) =>
      inset.id === insetId ? partInsetSchema.parse({ ...inset, ...patch, span: clampSpan(patch.span ?? inset.span) }) : inset,
    ),
  );

export const removePartInset = (file: ProjectFile, partId: string, insetId: string): ProjectFile =>
  withInsets(file, partId, (insets) => insets.filter((inset) => inset.id !== insetId));

/** The part a picture on the page belongs to, by the inset's id, for a press on the spread. */
export const partOfInset = (file: ProjectFile, insetId: string): BookPart | undefined =>
  partsOf(file).find((part) => part.insets.some((inset) => inset.id === insetId));

// ------------------------------------------------------------------ blocks

export type BlockKind =
  | 'half_title'
  | 'title_page'
  | 'copyright'
  | 'contents'
  | 'index'
  | 'part_opening'
  | 'chapter_opening'
  | 'paragraph'
  | 'heading'
  | 'blockquote'
  | 'scene_break'
  | 'figure'
  | 'plate'
  /**
   * A leaf left deliberately empty (§9i, from Ken: *when you enter an
   * illustration, you need an option for the back page to be blank, so the
   * illustration doesn't bleed through*). It is a block rather than the
   * cutter's own blank because it is the **writer's**: theirs to ask for,
   * theirs to take away, and named on the rail where the cutter's is not.
   */
  | 'blank';

/** Where a block begins on the page (§5's conventions). */
export type BlockStart = 'none' | 'page' | 'recto' | 'verso';

/**
 * One thing the book is made of, in order, with every rule about it that
 * the laying needs (§4). The renderer measures how many lines each makes;
 * the domain never guesses that.
 */
export interface BookBlock {
  /** The element's, the part's or the marker's id — what `where` is keyed by. */
  id: string;
  kind: BlockKind;
  /** Which numbering it falls under. */
  numbering: 'roman' | 'arabic';
  starts: BlockStart;
  /**
   * A display page: no running head, and a whole page to itself. A chapter
   * opening that is a leaf, a half title, a plate.
   */
  display: boolean;
  /** Whether a display page shows its page number. */
  folio: boolean;
  /** A heading keeps the lines after it; a picture never splits. */
  keepWithNext: boolean;
  unbreakable: boolean;
  /** The words, for a text block. */
  text: string;
  spans: InlineSpan[];
  /** The chapter's title in force from here on, for the recto running head. */
  chapterTitle: string;
  /** The leaf, on a chapter opening. */
  chapter?: ChapterPageContent;
  /**
   * A chapter opening that is a leaf of its own, with the text starting on
   * the next page — as against one that opens above its first paragraph.
   */
  leaf?: boolean;
  /** The heading of a text part, on its opening. */
  title?: string;
  /** The picture, on a figure or a plate. */
  assetId?: string | null;
  caption?: string;
  /**
   * A figure the writer marked decorative (addendum 23 §11): an ornament a
   * reader who cannot see it loses nothing by, so it needs no description
   * and the eBook says so. Read off the element; the printed book ignores it.
   */
  decorative?: boolean;
  /** The first paragraph after a chapter opening, which the style may set differently. */
  opensChapter?: boolean;
  /** The part this block belongs to, where it belongs to one. */
  partId?: string;
  /**
   * The unit this block **opens**, on the first block of each one.
   *
   * `partId`'s twin for the story half, and it exists for one reason: the
   * Layout rail lists a collection's chapters by their unit (addendum 22 §6),
   * so without it nothing on a laid page carried that id and the row could
   * neither show its page nor turn to it — a Roman numeral that sat there
   * doing nothing while every other row worked.
   */
  unitId?: string;
  /**
   * On a `blank` block the writer put in (§9i): the element it stands before,
   * so the page's own row can offer to take it away again. A blank leaf the
   * cutter left, and the one behind a picture, carry none — neither is the
   * writer's to remove there.
   */
  blankFor?: string;
  /**
   * **Which of that record's leaves this is**, counted from nought (§19a).
   *
   * `blankFor` names the record and a record may carry several leaves, so
   * without this every one of them answered the same act — measured on a
   * book ending in two blank pages, a picture asked for on the **last** of
   * them landed on the one **before** it, which is Ken's *it's adding the
   * page on the page before for some reason*.
   */
  blankAt?: number;
  /**
   * **This blank block is the back of the leaf in front of it** (§9w): the
   * leaf a picture page or a chapter page was asked to leave empty.
   *
   * Said rather than inferred. The three reasons a page is blank used to be
   * worked out by looking at what stood on the page *before* — a picture
   * there was taken to mean *this is its back* — which is a guess, and it is
   * wrong exactly where a picture happens to open a division: the leaf after
   * it is then the recto gap the cutter left, and the screen told the writer
   * it was a back page nobody had asked for.
   */
  blankBack?: boolean;
  /**
   * **This blank block is the sheet the book leaves between one whole work
   * and the next** (addendum 22 §9, from Ken: *between stories, there needs to
   * be a full blank sheet*).
   *
   * It carries the **marker it stands in front of** rather than a flag, which
   * is what lets the × on either of its two pages reach the one thing that
   * made it: it carries no `blankFor`, the writer not having put it here, and
   * the row's `markerId` is still the work *before* it — the sheet is emitted
   * before the new work's opening, so the marker in force is the old one.
   */
  blankBetween?: string;
  /**
   * **This blank block is the sheet the book leaves at the end of the last
   * whole work** (§9ao), between the story and the back matter.
   *
   * It is a **flag rather than an id**, which is the difference from
   * `blankBetween` above and the whole of why it is a second field: that
   * sheet stands in front of a work and is set on that work's own page, while
   * this one stands in front of nothing in particular — which work is last
   * changes the day another is imported — so the only record that can carry
   * it is the book, and the × reaches the book's own switch.
   */
  blankEnds?: boolean;
  /**
   * **This block is not a manuscript element** (§9s): it stands in for a
   * section's missing heading (§9l), so its id names the *unit* rather than
   * anything a writer can point at.
   *
   * It matters because `pagePlace` answers a press with the element a page
   * opens with, and every act built on that answer — a blank leaf, a picture,
   * a vector graphic — looks the id up in the manuscript. A stand-in's id is
   * in no collection, so the act found nothing and **returned the document
   * unchanged**: the page read as one that could not be edited at all, which
   * is what Ken reported. Saying so here is how the reading skips it.
   */
  standsIn?: boolean;
  /**
   * **A page set among others rather than opening a division** (addendum 43
   * §21): a page of your own anchored in front of a line, a chapter's opening
   * or another page. It is a part, but it stands inside whatever it was put
   * in, so the heads, the foot and the numbering of that division carry on
   * past it rather than stopping at it.
   */
  anchored?: boolean;
  /**
   * The copyright page's lines, built from its fields (§9k). The printer
   * draws these where they are given and falls back to `text` where they are
   * not, which is what keeps a page nobody has set exactly as it was.
   */
  copyright?: CopyrightLine[];
  /** How wide the barcode prints on a copyright page, in inches (§9k). */
  barcodeInches?: number | null;
  /** Where the copyright block sits on its page (§15): top, middle or bottom. */
  copyrightPosition?: 'top' | 'middle' | 'bottom';
  /** How a designed page is set (addendum 20 §9), resolved from the part. */
  partStyle?: PartStyle;
  /**
   * A figure cut into this paragraph at the left or the right (§8), at a
   * fraction of the measure. The figure is the manuscript's; where it sits
   * in the book is read off its element and honoured here alone.
   */
  inset?: FigureInset;
  /**
   * How tall an **empty** box was drawn, as a share of the measure (§9z).
   * Read only where the figure has no picture; once there is one its own
   * proportions decide, which is §9m unchanged.
   */
  boxHeight?: number;
  /**
   * **How wide a figure across the measure is**, as a share of it (§9ak).
   * Absent is the whole measure, which is every figure made before there was
   * anything to narrow — and it is written only for one across the measure,
   * an inset's width being the paragraph's business and a trailing inset's
   * standing across the measure being §8's own rule, unchanged.
   */
  span?: number;
  /** A logotype in place of the title, on a designed page (§9n). */
  logo?: { assetId: string | null; data: string | null };
  /**
   * What a paragraph is on a **back-matter page** (§17), and nothing at all
   * on every other page — the copyright block's `copyrightPosition` is the
   * precedent: a field narrow enough to name the one page it serves is
   * honester than a general one nobody can read.
   *
   * A sign-off is set apart under the thanks; an author's link is one of the
   * three lines under the biography.
   */
  role?: 'sign_off' | 'author_link' | 'glossary' | 'source' | 'letter' | 'question' | 'also' | 'extra';
  /**
   * A run set apart at the head of its own paragraph (§17): a glossary term
   * before its definition, a question's number. It is its own field rather
   * than inline marks because a term may be set in **small capitals**, which
   * no inline mark spells — and because the definition after it is the
   * writer's prose and must keep its own italics.
   */
  lead?: { text: string; style: 'bold' | 'small_caps' | 'italic' | 'plain' };
  /**
   * The author photograph's shape (§17), on the block that carries it —
   * whether that is the picture's own figure or the paragraph it is cut
   * into, so one field serves both places it can stand.
   */
  photoShape?: AuthorPhotoShape;
  /**
   * What the title page prints (§16): the seven elements, already resolved —
   * switched off ones empty, the contributor's line already worded. The
   * printer draws what it is handed and decides nothing about what the page
   * says, which is the copyright page's rule on the page before it.
   */
  titlePage?: TitlePageContent & { imprintAssetId: string | null };
  /**
   * Graphics set over the page this paragraph falls on (§8c). Several may
   * ride one paragraph, and none of them takes a line: the cutter never
   * sees them, which is the whole of what *free* means.
   */
  free?: FigureFree[];
  /**
   * How the document this came from set it (addendum 21 §3): a face, a size
   * in points, an alignment. Read by the printer only under the *As imported*
   * face, except the alignment, which is a fact about the words.
   *
   * **Or how the writer set it** (addendum 02 §19a): the same three fields
   * carry what somebody chose on the writing screen, with `ownSize` saying
   * the size is theirs rather than the document's — which is what lets the
   * printer honour it whatever face the book is set in, where an import's is
   * rightly dropped. One fact, with a second field saying where it came from
   * (`found`'s shape, addendum 25 §2).
   */
  face?: string;
  size?: number;
  ownSize?: boolean;
  /** A picture on a designed page sits under the words rather than over them (§19). */
  pictureBelow?: boolean;
  align?: ParagraphAlign;
  /** The ink this paragraph is set in (addendum 02 §19a). Always honoured. */
  colour?: string;
}

const block = (input: Partial<BookBlock> & Pick<BookBlock, 'id' | 'kind' | 'numbering'>): BookBlock => ({
  starts: 'none',
  display: false,
  folio: true,
  keepWithNext: false,
  unbreakable: false,
  text: '',
  spans: [],
  chapterTitle: '',
  ...input,
});

/** A text part's words as paragraphs: blank lines divide them. */
export const paragraphsOf = (text: string): string[] =>
  text
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter((paragraph) => paragraph.length > 0);

/**
 * Whether a chapter opens on a leaf of its own (§5). A page that carries a
 * device, a summary or an epigraph is a leaf — the chapter page as the writer
 * designed it — while one carrying only its number and its name opens above
 * the chapter's first paragraph, which is where most novels put it. A reading
 * rather than a switch, so the chapter-page dialog and the book agree without
 * either being told.
 */
export const opensOnLeaf = (leaf: ChapterPageContent): boolean =>
  leaf.image !== null || leaf.summary.trim().length > 0 || leaf.epigraph.trim().length > 0;

/** Two line styles saying the same thing, so nothing need be drawn for one. */
const sameLine = (a: LineStyle, b: LineStyle): boolean =>
  a.size === b.size && a.case === b.case && a.bold === b.bold && a.italic === b.italic && a.tracking === b.tracking;

/**
 * **Whether this page may leave its back blank** (§17d).
 *
 * Every page that is a leaf of its own may; a part that **flows** — a
 * contents page, an index — may not, because it runs to as many pages as it
 * needs and there is no single back to leave. `partPlacement`'s own
 * predicate, so there is no second list of kinds.
 */
export const partTakesBlankBack = (kind: PartKind): boolean => partPlacement(kind) !== 'flows';

/**
 * The part's own blocks, and then the leaf behind it where it asked for one.
 *
 * **The back of a leaf is its other side** (§9j, Ken's own correction): so a
 * page asked to leave its back blank takes a **recto**, and the blank that
 * follows really is behind it rather than being the next page along. The
 * blank is `display` so it takes a page, `folio: false` so it prints no
 * number, and **counted**, because counting is what the cutter does to
 * everything.
 */
const partBlocks = (
  part: BookPart,
  numbering: 'roman' | 'arabic',
  chapterTitle: string,
  prose: PartStylePatch = {},
  file?: ProjectFile,
  plan: readonly BookPart[] = [],
): BookBlock[] => {
  const own = partOwnBlocks(part, numbering, chapterTitle, prose, file, plan);
  if (own.length === 0) return own;
  const leaf = (suffix: string, at = 0): BookBlock =>
    block({
      id: `${part.id}:${suffix}`,
      kind: 'blank',
      numbering,
      starts: 'page',
      display: true,
      folio: false,
      unbreakable: true,
      chapterTitle,
      partId: part.id,
      // Which page put it here, so the room can offer to take it away again
      // — the one place a leaf the writer asked for can be found (§9i).
      blankFor: suffix.startsWith('before') ? part.id : undefined,
      // And **which** of them, so an act on the second does not reach the
      // first (§19a).
      blankAt: suffix.startsWith('before') ? at : undefined,
      blankBack: suffix === 'back',
    });
  /**
   * **As many leaves in front of this page as the writer asked for** (§9ac),
   * each of them a **sheet** rather than a side (§9ad).
   */
  /**
   * **The leaves in front of this page, and the pages the writer has made
   * from them, in the order they stand** (§19, §19a).
   *
   * Only one level deep, which is enough and is the whole of what a writer
   * can ask for: a page of your own hangs on a record that has a page, and a
   * page of your own is not one of those.
   */
  const front = leafRun(plan, part.id, pagesBefore(part.blankBefore), leaf, (one) =>
    partOwnBlocks(one, numbering, chapterTitle, prose, file, plan),
  );
  if (!part.backBlank || !partTakesBlankBack(part.kind)) return [...front, ...own];
  const first = own[0] as BookBlock;
  return [...front, { ...first, starts: 'recto' }, ...own.slice(1), leaf('back')];
};

/**
 * **A blank page a writer asks for is a leaf, not a side** (§9ad, from Ken:
 * *when you enter a blank page, it's entering a blank half page… if you insert
 * a blank page, it's blank on front and back, like a separating page*).
 *
 * §9ac read the same sentence as a complaint about a press that sometimes cost
 * two pages, and spent its whole design making one leaf one page. It was a
 * **specification**: *it's adding a front and back page… it's not just adding
 * one side or the other* is what a blank page **should** be. A reader does not
 * hold a side, they hold a sheet — so a separating leaf is two pages, blank on
 * both, and what the writer then puts on it goes on its front.
 *
 * Two pages rather than one is also what makes the press predictable, which is
 * the half §9ac was reaching for and missed: **an even number of pages cannot
 * change which side anything else is on**, so every leaf is exactly two pages
 * and nothing after it moves from a right-hand page to a left-hand one. That
 * is why no rule here forces the first blank onto a recto — forcing it would
 * take the recto the page after it wanted and cost a third page on half the
 * parities, which is §9ac's own fault wearing the opposite sign.
 */
const blankPages = (pages: number, make: (suffix: string, at: number) => BookBlock): BookBlock[] => {
  const out: BookBlock[] = [];
  for (let at = 0; at < pages; at += 1) out.push(make(at === 0 ? 'before' : `before:${at + 1}`, at));
  return out;
};

/**
 * **The writer's own leaves in front of a record, with the pages they have
 * made from them standing among them** (§19a).
 *
 * A record may carry several leaves and a page made from one of them has to
 * stand where that leaf stood — so each carries `afterLeaves`, how many of
 * them are in front of it, and this is the one place that puts the run back
 * together. Without it every leaf of a record answered the same act, and a
 * picture asked for on the last of two landed on the first.
 *
 * A page whose leaves have since gone is **kept at the end of the run**
 * rather than dropped: it is a page of the book, and the number it was made
 * from is a position rather than a reason to exist.
 */
const leafRun = (
  plan: readonly BookPart[],
  recordId: string,
  leaves: number,
  leaf: (suffix: string, at: number) => BookBlock,
  page: (part: BookPart) => BookBlock[],
): BookBlock[] => {
  const anchored = pagesBeforeRecord(plan, recordId);
  const out: BookBlock[] = [];
  for (let at = 0; at <= leaves; at += 1) {
    for (const part of anchored) if (Math.min(part.afterLeaves, leaves) === at) out.push(...page(part));
    if (at < leaves) out.push(leaf(at === 0 ? 'before' : `before:${at + 1}`, at));
  }
  return out;
};

const partOwnBlocks = (
  part: BookPart,
  numbering: 'roman' | 'arabic',
  chapterTitle: string,
  // What a prose part's heading and words look like before anybody sets them:
  // the book's chapter opening and its body (§7a).
  prose: PartStylePatch = {},
  // The copyright page reads the book to fill its own blanks (§9k); every
  // other part is built from itself alone.
  file?: ProjectFile,
  // The whole plan, for the title page: its publisher and its edition are the
  // **copyright page's** fields (§16), a book naming two publishers on two
  // pages being a mistake rather than a design.
  plan: readonly BookPart[] = [],
): BookBlock[] => {
  // A bibliography made from the library is headed as its style heads it:
  // *References* in APA, *Works Cited* in MLA (addendum 43 §3).
  const title = partHeading(part, file);
  /**
   * **A page of art replaces the page, not the kind** (§9y, from Ken: *instead
   * of the table of contents, I want a contents page that is a full page piece
   * of artwork. But when I go to import it, it doesn't change*).
   *
   * It did not. *Import full page art…* is offered wherever a page prints type
   * of its own — `partHasStyle`, which is every kind but a plate — while only
   * the four whose placement is a `block` ever **read** `part.assetId`: the
   * half title, the title page, a dedication and an epigraph. On a contents
   * page, an index, a copyright page or a foreword the import was accepted,
   * the button changed its words to *Import other full page art…* and the page
   * went on printing its entries. §16a's lesson pointed the other way — *a
   * gate beside the reader goes on refusing what the reader has learned to
   * draw* — and this is a gate that **accepted what the printer never learned
   * to draw**, which is the worse half: a refusal says so and this said
   * nothing at all.
   *
   * The four that already work are **left exactly as they are**, each drawing
   * its own art inside its own block, so no existing book's markup moves. The
   * rest take the plate the book has drawn pictures as pages with since §8 —
   * one art markup, whatever the page was going to be — and the page **keeps
   * the side it would have taken**, a contents page being a recto and a
   * copyright page a verso whether it carries entries or a picture.
   *
   * It is a **mode and not a deletion**: `partModeOf` reads the asset back, so
   * the entries, the words and the type are all still there and *Set the words
   * instead* puts the page back.
   */
  if (part.assetId && partHasStyle(part.kind) && partPlacement(part.kind) !== 'block') {
    return [
      block({
        id: part.id,
        kind: 'plate',
        numbering,
        starts:
          part.kind === 'copyright'
            ? 'verso'
            : partPlacement(part.kind) === 'prose'
              ? (partStyleOf(part, prose).recto ? 'recto' : 'page')
              : 'recto',
        display: true,
        folio: false,
        unbreakable: true,
        partId: part.id,
        assetId: part.assetId,
        title,
        chapterTitle: title,
      }),
    ];
  }
  switch (part.kind) {
    // Either may be a piece of art brought in whole (§8, from Ken): the
    // asset on the part is the page, and the printer draws it edge to edge
    // in place of the typed title.
    // A logotype stands where the title would, on either page (§9n), and
    // `partLogo` is the one reading that says which picture is in force —
    // the part's own, or the title page's older data URI.
    case 'half_title':
      return [block({ id: part.id, kind: 'half_title', numbering, starts: 'recto', display: true, folio: false, partId: part.id, unbreakable: true, assetId: part.assetId, logo: partLogo(part, file?.settings.titlePage?.titleImage ?? '') ?? undefined, partStyle: partStyleOf(part) })];
    case 'title_page':
      return [
        block({
          id: part.id,
          kind: 'title_page',
          numbering,
          starts: 'recto',
          display: true,
          folio: false,
          partId: part.id,
          unbreakable: true,
          assetId: part.assetId,
          logo: partLogo(part, file?.settings.titlePage?.titleImage ?? '') ?? undefined,
          // The seven elements, resolved once (§16) — what each says and
          // whether it says it. Without a file there is nothing to read them
          // from, and the printer falls back to what it drew before.
          titlePage: file
            ? { ...titlePageContent(file, part, plan), imprintAssetId: titlePageFieldsOf(part).imprintAssetId }
            : undefined,
          partStyle: partStyleOf(part),
        }),
      ];
    case 'copyright': {
      // The page's own fields where the writer has used them (§9k), and the
      // free text where they have not — one reading, so the print, the spread
      // and the dialog's sheet cannot show three different pages.
      const lines = file ? copyrightLines(part, file) : [];
      const page = copyrightOf(part);
      return [
        block({
          id: part.id,
          kind: 'copyright',
          numbering,
          /**
           * **It takes the next page** (§17e, from Ken: *I added the title page
           * and said leave the back of it blank, but it left an additional page
           * blank*).
           *
           * This was `verso`, and the convention it was written for is not *a
           * left-hand page* but **the back of the title page** — which the
           * pagination gives it for nothing, a title page being a recto one
           * page long. So the force bought nothing where it was right and cost
           * a page where it was not: with the title page's back left blank
           * (§17d) the copyright page skipped the recto after it, and the
           * reader met **a wholly blank spread** in the front matter, a blank
           * right-hand page being the one thing a book does not do by accident.
           */
          starts: 'page',
          display: true,
          folio: false,
          partId: part.id,
          unbreakable: true,
          text: lines.length > 0 ? lines.map((line) => line.text).join('\n') : part.text,
          spans: parseInline(part.text),
          copyright: lines,
          assetId: page?.barcodeAssetId ?? null,
          barcodeInches: page?.barcodeInches ?? null,
          copyrightPosition: page?.position ?? 'bottom',
          // A designed page like the other four (§7a); it hangs at the foot
          // unless the writer has said otherwise (§15).
          partStyle: partStyleOf(part),
        }),
      ];
    }
    case 'contents':
      // A designed page (§7a): the heading and the entries are the writer's.
      return [block({ id: part.id, kind: 'contents', numbering, starts: 'recto', partId: part.id, title, chapterTitle: title, partStyle: partStyleOf(part) })];
    case 'index':
      return [block({ id: part.id, kind: 'index', numbering, starts: 'recto', partId: part.id, title, chapterTitle: title, partStyle: partStyleOf(part) })];
    case 'plate':
      return [
        block({
          id: part.id,
          kind: 'plate',
          numbering,
          starts: 'page',
          display: true,
          folio: false,
          unbreakable: true,
          partId: part.id,
          assetId: part.assetId,
          caption: part.caption,
          chapterTitle,
        }),
      ];
    case 'dedication':
    case 'epigraph':
    /**
     * **A page of the writer's own** (§19) is set exactly as a dedication is:
     * words alone on a page, no number, the page able to be a piece of art.
     * What it adds is a **picture with the words** — above them, which is
     * where a logotype has always stood, or below them, which is Ken's *a
     * graphic at the bottom* and the one thing no designed page could say.
     *
     * And **no heading**: `title: ''` is the dedication's own rule, and it
     * matters more here, `partTitle` falling back to the kind's name — so a
     * page of the writer's own printed the words *A page of your own* across
     * the top of it, which is the program's label on somebody's book.
     */
    case 'leaf':
      // A page of their own, the words alone on it, no number.
      return [
        block({
          id: part.id,
          kind: 'part_opening',
          ...(anchorOf(part) ? { anchored: true } : {}),
          numbering,
          /**
           * **A page of the writer's own takes the page it was made from**
           * (§19a), where a dedication and an epigraph open on a right-hand
           * page because that is the front matter's convention.
           *
           * Measured: with the recto forced, a page made from the **second**
           * of two blank leaves was drawn in the blocks exactly where it
           * belonged and the cutter then left a verso in front of it — so it
           * arrived a page late and the book grew by one, which is §19's own
           * *14 pages became 16* and reads from the writer's chair as the
           * page landing somewhere they did not ask for.
           */
          starts: part.kind === 'leaf' ? 'page' : 'recto',
          display: true,
          folio: false,
          unbreakable: true,
          partId: part.id,
          title: '',
          text: part.text,
          spans: parseInline(part.text),
          // The page may be a piece of art like any other designed page (§7a).
          assetId: part.assetId,
          logo: partLogo(part) ?? undefined,
          pictureBelow: part.pictureBelow,
          partStyle: partHasStyle(part.kind) ? partStyleOf(part) : undefined,
        }),
      ];
    default: {
      // Prose before or after the story: a heading at the head of a right-hand
      // page, and the paragraphs following on the same page.
      // A designed page like every other that prints type (§7a). The style
      // starts as the book's own, and **only what differs from it is drawn**:
      // a part that has been left alone carries no style at all, so the markup
      // of a book made before the control existed is byte for byte what it
      // was. The heading and the words are asked separately, because setting
      // one is no reason to write declarations over the other.
      const base = partStyleOf({ kind: part.kind, style: {} }, prose);
      const style = partStyleOf(part, prose);
      const headingOwn = sameLine(style.title, base.title) && style.face === base.face && style.align === base.align && style.rule === base.rule ? undefined : style;
      const wordsOwn = sameLine(style.line, base.line) && style.face === base.face ? undefined : style;
      // **Which page it opens on and whether it prints a number are the
      // page's own** (§17). The cutter has understood `starts` and `folio`
      // on every block since §4; until the back matter's screen there was
      // nowhere to ask for them, so every prose part took a recto whether it
      // wanted one or not.
      const opening = block({
        id: part.id,
        kind: 'part_opening',
        numbering,
        // `page` rather than `recto`: the page still begins a new leaf, it
        // simply does not insist on a right-hand one.
        starts: style.recto ? 'recto' : 'page',
        folio: style.folio,
        keepWithNext: true,
        unbreakable: true,
        partId: part.id,
        title,
        chapterTitle: title,
        // **The sink is always drawn** where the heading is, even on a page
        // that carries no other style of its own: it is *where the heading
        // is* rather than *what it looks like*, so `headingOwn`'s rule —
        // draw only what differs — would silently put every back-matter
        // heading back at the head of the page. A page nobody has touched
        // takes its kind's default, which is what it always printed.
        // The **sink** is where the heading is rather than what it looks
        // like, so `headingOwn`'s rule — draw only what differs from the
        // book — would put every sunk heading back at the head. A page at
        // the head carries nothing, which is what every prose part drew
        // before there was a control, byte for byte.
        partStyle: headingOwn ?? (style.drop > 0 ? style : undefined),
      });
      /**
       * **What a list page is made of** (§17). A glossary, a bibliography and
       * a reader extra hold **records** rather than prose, so their
       * paragraphs are read off those records — the page and the panel
       * cannot then disagree about what it says, which is this room's rule
       * everywhere else. A page with no records of its own is its words, as
       * every prose part has always been.
       */
      const listed: Array<{ text: string; role?: BookBlock['role']; lead?: BookBlock['lead'] }> = [];
      if (part.kind === 'glossary') {
        const own = glossaryOf(part);
        let letter = '';
        for (const entry of glossaryEntries(part)) {
          const at = glossaryLetter(entry.term);
          if (own.letterHeadings && own.sorted && at !== letter) {
            letter = at;
            listed.push({ text: at, role: 'letter' });
          }
          listed.push({
            text: own.layout === 'run_in' ? `— ${entry.definition}` : entry.definition,
            role: 'glossary',
            lead: { text: entry.term, style: own.termStyle },
          });
        }
      } else if (part.kind === 'bibliography') {
        for (const text of bibliographyLines(part, file).lines) listed.push({ text, role: 'source' });
      } else if (part.kind === 'reader_extra') {
        const own = readerExtraOf(part);
        if (own.kind === 'newsletter') {
          if (own.message.trim()) for (const line of paragraphsOf(own.message)) listed.push({ text: line, role: 'extra' });
          if (own.link.trim()) listed.push({ text: own.link.trim(), role: 'extra' });
        } else if (own.kind === 'questions') {
          own.questions
            .filter((one) => one.text.trim().length > 0)
            .forEach((one, at) =>
              listed.push({
                text: one.text,
                role: 'question',
                lead: { text: own.numbering === 'numbers' ? `${at + 1}.` : '•', style: 'plain' },
              }),
            );
        } else if (own.kind === 'also_by') {
          for (const one of own.titles.filter((two) => two.title.trim().length > 0)) {
            listed.push({ text: one.series.trim() ? `${one.title} — ${one.series}` : one.title, role: 'also' });
          }
        } else {
          /**
           * **A preview chapter: the lead-in, and then the extract** (addendum
           * 43 §18). It was the lead-in or the extract: a page with a lead-in
           * read only that, and the chapter the page was for never printed.
           * The extract follows as the book's own paragraphs, a chapter's
           * opening as it would stand in the next book.
           */
          if (own.leadIn.trim()) listed.push({ text: own.leadIn.trim(), role: 'extra' });
          for (const line of paragraphsOf(part.text)) listed.push({ text: line });
        }
      }
      const words = listed.length > 0 ? listed : paragraphsOf(part.text).map((text) => ({ text }) as (typeof listed)[number]);
      const paragraphs = words.map((one, index) =>
        block({
          id: `${part.id}:${index}`,
          kind: 'paragraph',
          numbering,
          text: one.text,
          spans: parseInline(one.text),
          role: one.role,
          lead: one.lead,
          partId: part.id,
          chapterTitle: title,
          folio: style.folio,
          opensChapter: index === 0 && listed.length === 0,
          // The words take the page's own line style; the print sets each
          // paragraph from it rather than the body rule reading a variable,
          // so nothing about the story's paragraphs changes.
          partStyle: wordsOwn,
        }),
      );
      // **The author's photograph** (§17), which is a figure and an inset a
      // sixteenth time rather than a picture of its own kind: *above* is a
      // figure across the measure before the words, *beside* is exactly the
      // inset the book has cut pictures into paragraphs with since §8, and
      // *none* is no block at all. The shape rides on whichever block holds
      // it.
      const before: BookBlock[] = [];
      const after: BookBlock[] = [];
      if (part.kind === 'about_the_author') {
        const author = aboutAuthorOf(part);
        if (author.photoAssetId && author.place === 'above') {
          before.push(
            block({
              id: `${part.id}:photo`,
              kind: 'figure',
              numbering,
              partId: part.id,
              chapterTitle: title,
              folio: style.folio,
              assetId: author.photoAssetId,
              caption: '',
              photoShape: author.shape,
            }),
          );
        }
        if (author.photoAssetId && author.place === 'beside' && paragraphs[0]) {
          paragraphs[0].inset = {
            place: 'right',
            span: 0.34,
            side: 'either',
            standoff: 1,
            figureId: `${part.id}:photo`,
            assetId: author.photoAssetId,
            caption: '',
            decorative: false,
            // A part's picture is chosen rather than drawn, so there is no
            // box to keep the height of (§9z).
            boxHeight: 0,
          };
          paragraphs[0].unbreakable = true;
          paragraphs[0].photoShape = author.shape;
        }
        // The three lines a reader is given, each printed only where it has
        // words — an empty *Website:* line being something that would print.
        authorLinksShown(part).forEach((text, index) =>
          after.push(
            block({
              id: `${part.id}:link:${index}`,
              kind: 'paragraph',
              numbering,
              text,
              spans: parseInline(text),
              partId: part.id,
              chapterTitle: title,
              folio: style.folio,
              role: 'author_link',
              partStyle: wordsOwn,
            }),
          ),
        );
      }
      // **The sign-off**, a field of its own rather than a last paragraph
      // (§17): the page sets it apart, and a writer who typed it as a
      // paragraph would have no way to say so.
      if (part.kind === 'acknowledgements') {
        const own = acknowledgementsOf(part);
        const said = own.signOffText.trim();
        if (own.signOff && said.length > 0) {
          after.push(
            block({
              id: `${part.id}:sign-off`,
              kind: 'paragraph',
              numbering,
              text: said,
              spans: parseInline(said),
              partId: part.id,
              chapterTitle: title,
              folio: style.folio,
              role: 'sign_off',
              partStyle: wordsOwn,
            }),
          );
        }
      }
      // A picture cut into the text (§8) rides in the paragraph it names —
      // the last one where the text has grown shorter than the number, so a
      // cut paragraph never takes its picture with it. With no paragraph
      // there is nothing to cut into, and the picture waits.
      for (const inset of part.insets) {
        const target = paragraphs[Math.min(inset.paragraph, paragraphs.length - 1)];
        if (!target || target.inset) continue;
        target.inset = {
          place: inset.place,
          span: inset.span,
          side: 'either',
          standoff: inset.standoff,
          figureId: inset.id,
          assetId: inset.assetId,
          caption: inset.caption,
          decorative: false,
          boxHeight: 0,
        };
        target.unbreakable = true;
      }
      return [opening, ...before, ...paragraphs, ...after];
    }
  }
};

/**
 * What an element kept of how it is set — by the document it came from
 * (addendum 21 §3) or by the writer on the writing screen (addendum 02 §19a).
 *
 * `lineTypeOf` is the **one reading** of a line's alignment, size and ink, so
 * the toolbar, the writing screen and the printed page cannot disagree about
 * what a paragraph says it is; the face is still the importer's alone, there
 * being no control that sets one.
 */
const setting = (element: ManuscriptElement): Pick<BookBlock, 'face' | 'size' | 'ownSize' | 'align' | 'colour'> => {
  const out: Pick<BookBlock, 'face' | 'size' | 'ownSize' | 'align' | 'colour'> = {};
  const { face } = element.attributes;
  const line = lineTypeOf(element);
  if (typeof face === 'string' && face.trim().length > 0) out.face = face.trim();
  if (line.size !== null) {
    out.size = line.size;
    if (setByWriter(element)) out.ownSize = true;
  }
  if (line.align !== null) out.align = line.align;
  if (line.colour !== null) out.colour = line.colour;
  return out;
};

/**
 * Where a figure sits in the book (§8): across the measure, cut into the
 * text at a side, or **the page itself** — an illustrated page inside the
 * story (§8a, from Ken), which is the same record standing where the
 * writer already put the figure rather than a second kind of thing.
 */
/**
 * Where a figure stands in the book (§8, §8a, §8c).
 *
 * `free` is the one that takes **no room in the flow** (§8c, from Ken:
 * *add a vector graphic … anywhere on the page, and then they can resize
 * that also*): a flourish or a spot drawing set over the page at a place
 * the writer picks, with nothing moving to make space for it. Everything
 * else is in the text's way and the cutter knows about it.
 */
export type FigurePlace = 'measure' | 'left' | 'right' | 'page' | 'free';

/** Which page an illustrated page falls on: the left, the right, or whichever comes. */
export type FigureSide = 'either' | 'verso' | 'recto';

export interface BookFigurePlacement {
  place: FigurePlace;
  /** The fraction of the measure an inset takes, 0.2 to 0.6. */
  span: number;
  /** For a page: which side of the spread it lands on. */
  side: FigureSide;
  /**
   * The white space the text keeps clear around an inset, in ems of the
   * body size (§8a, from Ken: *gives a little bit of a border*).
   */
  standoff: number;
  /**
   * Where a **free** graphic stands, as a fraction of the page from its
   * top-left corner (§8c). It is the *page* rather than the text block,
   * because *anywhere on the page* includes the margins — a flourish that
   * cannot reach the edge is not free.
   *
   * Nothing but a free graphic reads these.
   */
  x: number;
  y: number;
  /**
   * **How tall the box was drawn**, as a share of the measure, or 0 for none
   * (§9z, from Ken: *I was trying to fill the bottom of a last page of a
   * section with a picture*).
   *
   * §9m's rule is that **only the width is dragged and the height follows
   * from the picture's proportions** — true of a box that *has* a picture,
   * and the one case it says nothing about is the box drawn before there is
   * one. That box had no proportions to follow, so it was given eight lines
   * of leading whatever the drag said: a box drawn to fill the white under a
   * section's last words came back too tall to fit there, and the cutter
   * moved it to the next page, which from the writer's chair is the picture
   * refusing to go where it was put.
   *
   * It is read **only while the box is empty**. The moment a picture arrives
   * its proportions decide, which is §9m unchanged, and the number is kept
   * rather than cleared so redrawing the box is not the only way back.
   */
  boxHeight: number;
}

/**
 * `x` and `y` are **omitted** rather than inherited: an inset's place is
 * decided by the paragraph it cuts into, so a free position on one would be
 * two fields that can only disagree with where it actually sets.
 */
export interface FigureInset extends Omit<BookFigurePlacement, 'x' | 'y'> {
  place: 'left' | 'right';
  /** The figure element's id, for finding it on the page and in the rail. */
  figureId: string;
  assetId: string | null;
  caption: string;
  decorative: boolean;
}

/**
 * A graphic set over the page, taking no room in the flow (§8c).
 *
 * It rides on a paragraph for the same reason an inset does — **a page is
 * not a record**, so a graphic anchored to page nine would be on the wrong
 * page the moment a word is added. Riding the paragraph puts it wherever
 * that paragraph falls, which is what makes it survive the writing moving.
 */
export interface FigureFree {
  figureId: string;
  assetId: string | null;
  /** Fractions of the page: 0 is its top-left corner, 1 its bottom-right. */
  x: number;
  y: number;
  /** The width as a fraction of the page. The height follows the picture. */
  span: number;
  decorative: boolean;
  caption: string;
}

export const FREE_SPAN = { min: 0.05, max: 1, default: 0.25 } as const;

/**
 * **How wide a picture the text runs round may be** (§9ak, from Ken: *it has
 * to be one of its borders aligned with the margin… and can only be as wide
 * as half of the text area*).
 *
 * The ceiling was 0.6, which was my number rather than a rule anybody could
 * state. His is **half**, and it has a reason the old one did not: past half
 * the measure what is left beside the picture is a column too narrow to set
 * a line of prose in, so a picture wider than that is not a picture the text
 * runs round — it is a picture **across the measure** with the words above
 * and below it, which is what `drawnFigurePlace` already answers past this
 * number and what the band now makes true of every route.
 *
 * The cost is named rather than hidden: an inset stored wider than half
 * narrows to half, which is the band clamping as it always has. Turning it
 * into a measure figure instead would move the text round it, and of two
 * imperfect answers the one where nothing already set moves is the smaller.
 */
export const INSET_SPAN = { min: 0.2, max: 0.5, default: 0.4 } as const;
export const INSET_STANDOFF = { min: 0, max: 3, default: 1 } as const;

/**
 * **The rule in one sentence** (§9ak), for the screens that must say it.
 *
 * A writer dragging a picture's corner has to know where the limit is before
 * they meet it, and two screens saying it in their own words would be two
 * answers the first time the band moved.
 */
export const INSET_RULE = N_(
  'A picture the text runs round is flush to one margin — the left-hand one at the left, the right-hand one at the right — and at most half the measure wide. Wider than that it stands across the measure, with the words above and below it.',
);

/**
 * **How wide a picture across the measure may be** (§9ak, from Ken: *if there
 * is a blank lower half of the page, that you can drag and drop it in there
 * and resize it and it won't touch the text*).
 *
 * A picture across the measure was the measure wide and nothing else, which
 * is right about the name and wrong about the one place a writer most wants
 * one: the white under a section's closing words, where there is no text to
 * cut into and so no inset to be — and where a corner dragged in did nothing
 * at all, the width being thrown away on the way to the record.
 *
 * **Absent means the whole measure**, which is what every picture made before
 * this stores, so no book moves; and it is a band rather than anything goes
 * because a picture narrower than a fifth of the measure standing alone in
 * the middle of a page is a thumbnail nobody asked for.
 */
export const MEASURE_SPAN = { min: 0.2, max: 1, default: 1 } as const;

/**
 * **Whether a picture asked to cut into the text has anything to cut into**
 * (§9ak).
 *
 * §8's rule has always been that an inset with no paragraph after it stands
 * **across the measure** — which is right, there being no words to run beside
 * it, and which the room said nowhere: a writer who asks for the text to run
 * round a picture standing at the end of a chapter, or in front of the next
 * chapter's heading, gets a full-measure picture, no reason, and the fair
 * conclusion that the margin rule does not work. Measured on an imported
 * collection, which is exactly where it happens.
 *
 * It reads the **blocks**, which is the one place that decides. A second walk
 * over the manuscript here would be a second answer, free to disagree with
 * the page a writer is looking at.
 */
export const cutsIntoText = (blocks: readonly BookBlock[], elementId: string): boolean =>
  blocks.some((block) => block.inset?.figureId === elementId);

/** What a picture standing where it stands has done to the book (§9at). */
export interface PictureCost {
  /** Where it stands, which is what decides whether the words give anything up. */
  place: FigurePlace;
  /** Pages the book has gained since this picture went in; negative if it lost any. */
  pages: number;
  /** Whether anything follows it on the page for the words to run round. */
  runsRound: boolean;
  /**
   * **The page pointed at and the page it is on** (§9au), each as the book
   * prints it — roman in the front matter, arabic in the story — so the
   * sentence names what the writer can read off the spread. Null where the
   * room cannot say, and equal where nothing moved, which is the ordinary
   * case and says nothing.
   */
  chosen?: string | null;
  landed?: string | null;
  /** Lines the chosen page had free for it, and lines it takes at its width. */
  room?: number;
  wants?: number;
  /** Its width now, as a share of whatever it measures against. */
  span?: number;
}

/**
 * **Why it is not on the page that was pressed** (§9au, measured in the real
 * room: a chapter's opening spends **221 px of a 694 px page** — a third of it
 * — before a word is set, and a portrait picture across the measure wants
 * **495 px** where about 350 are left, so the cutter moves it to the next
 * page and the book does not change length).
 *
 * The cutter is right and so is the writer: a block that does not fit goes on
 * the next page, and somebody who pressed on page 1 is looking at page 2. What
 * was missing is the sentence between them — §9at measured **the length of the
 * book**, which is the half that cannot be seen, and had no word for *which
 * page*, which is the half Ken has now reported four times.
 *
 * **The way out is a number rather than advice**: the picture's height scales
 * with its width, so the width that fits is the width it has now times the
 * room over what it wants — arithmetic the room can hand over, where *try
 * making it smaller* is a writer guessing against a page they cannot measure.
 */
const landingClause = (cost: PictureCost): string | null => {
  const { chosen, landed, room, wants, span } = cost;
  if (!chosen || !landed || chosen === landed) return null;
  if (room === undefined || wants === undefined || wants <= 0)
    return tx('It stands on page {landed}, not page {chosen}: it does not fit in the room left there.', { landed, chosen });
  if (room <= 0) return tx('It stands on page {landed}, not page {chosen}: there is no room left on that page.', { landed, chosen });
  // Narrower by the same proportion as the lines it must give up, floored at
  // the band's own narrowest so the sentence never names a width the control
  // cannot be dragged to.
  const fits = Math.max(MEASURE_SPAN.min, (span ?? 1) * (room / wants));
  const vars = { landed, chosen, wants, room, percent: Math.floor(fits * 100) };
  if (wants === 1)
    return room === 1
      ? tx('It stands on page {landed}, not page {chosen}: it takes {wants} line and {room} is left there. Narrow it to about {percent}% and it comes back.', vars)
      : tx('It stands on page {landed}, not page {chosen}: it takes {wants} line and {room} are left there. Narrow it to about {percent}% and it comes back.', vars);
  return room === 1
    ? tx('It stands on page {landed}, not page {chosen}: it takes {wants} lines and {room} is left there. Narrow it to about {percent}% and it comes back.', vars)
    : tx('It stands on page {landed}, not page {chosen}: it takes {wants} lines and {room} are left there. Narrow it to about {percent}% and it comes back.', vars);
};

/**
 * **What this picture is doing to the words, said before it is kept** (§9at,
 * from Ken: *show a preview before committing that says whether the text will
 * move, which the writer approves or not*).
 *
 * §9d settled that the picture is **laid live** while it is dragged — his own
 * *you can slide it around and watch the text move around it* — and that is
 * right and stays: a gesture that showed a grey rectangle and applied
 * something else afterwards would be a worse answer to the same question. What
 * was missing is not a held-back act but a **statement**: the handle carried
 * the size and said nothing at all about what the page had just given up, so a
 * writer watching three paragraphs move could see *that* something happened and
 * had to count pages to find out *what*. ✓ and ✗ were already approve and
 * reject (§9af); this is the sentence they were missing.
 *
 * Two rules keep it honest. **It is read, never estimated** — the page count
 * comes from the laying the writer is looking at, so it cannot claim a cost the
 * page does not show. And **the length of the book is the unit**, because that
 * is the one consequence a writer cannot see on the spread in front of them: a
 * picture that pushes a paragraph down is visible and a picture that adds a
 * leaf four chapters on is not.
 */
export const sayPictureCost = (cost: PictureCost): string => {
  const length =
    cost.pages === 0
      ? tx('The book is the length it was.')
      : cost.pages > 0
        ? cost.pages === 1
          ? tx('The book is {count} page longer.', { count: cost.pages })
          : tx('The book is {count} pages longer.', { count: cost.pages })
        : cost.pages === -1
          ? tx('The book is {count} page shorter.', { count: -cost.pages })
          : tx('The book is {count} pages shorter.', { count: -cost.pages });
  if (cost.place === 'free') return tx('Nothing moves: it stands over the page and the words are exactly where they were.');
  /**
   * **Where it is comes before what it does to the words** (§9au), and
   * **instead of it**: a writer looking at a page they did not press is asking
   * one question, and restating that the words stand above and below a picture
   * they cannot see answers a different one. The length clause is kept either
   * way, being the half the spread cannot show.
   */
  const moved = landingClause(cost);
  if (moved) return `${moved} ${length}`;
  if (cost.place === 'page') return `${tx('It is a page of its own, and the words go on after it.')} ${length}`;
  if (cost.place === 'measure')
    return `${tx('The words stand above it and below it, never beside it.')} ${length}`;
  return cost.runsRound
    ? `${tx('The words after it run round it.')} ${length}`
    : `${tx('Nothing follows it for the words to run round, so it stands across the measure.')} ${length}`;
};

/**
 * A figure's placement, read off its element (§8). The manuscript prints
 * every figure across the measure and never looks at this; only the book
 * does. Absent means across the measure.
 */
/**
 * Whether the leaf behind a picture page is left blank (§9i). Like every other
 * `book…` attribute the manuscript carries it and never reads it: a figure
 * printed across the measure in the manuscript has no back page to leave.
 */
export const backBlank = (element: ManuscriptElement): boolean => element.attributes?.bookBackBlank === true;

/**
 * Whether a blank page stands **before** this element (§9i, from Ken: *you
 * should be able to select a page… and insert a blank page… and it will slide
 * what was on that page to the next page*).
 *
 * The same shape as `backBlank` and for the same reason: a page is not a
 * record, so a blank one is said of the writing it interrupts. The sliding
 * needs nothing — the leaf takes a page and everything after it moves down.
 */
export const blankBefore = (element: ManuscriptElement): boolean => pagesBefore(element.attributes?.bookBlankBefore) > 0;

/**
 * **How many blank pages stand there** (§9ac, from Ken: *you should be able
 * to just put as many pages in between as you want*).
 *
 * The flag was a switch, so there was one leaf per place and no second — a
 * writer who wanted a picture page *and* a blank between two stories could
 * ask for one of them and stop. It is a count now, and `true` is its **older
 * spelling**, read as one whole sheet: nothing is migrated and no book moves,
 * which is `template`/`layout`'s rule.
 *
 * **Pages rather than leaves** (§9ae): a sheet is two of these and a shift
 * across the spine is one, so the unit has to be the smaller of the two or
 * the shift has no number to be. `SHEET` is the only place that says how many
 * pages a sheet is, which is what keeps `blankSheets` and the shift from
 * disagreeing about it.
 *
 * Anything else — absent, false, a string somebody's older build wrote — is
 * none, and the ceiling is the schema's, so a document cannot lay a thousand
 * leaves by carrying a large number.
 */
export const SHEET = 2;

export const pagesBefore = (value: unknown): number => {
  if (value === true) return SHEET;
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(MAX_BLANK_PAGES, Math.floor(value)));
};

/**
 * **The end of the book, as a record** (§9ao, from Ken: *there's a blank page
 * before this one, but we need a blank page after this one also… now I'm back
 * in the same situation to where I can't put a page after the end once I
 * remove it*).
 *
 * A leaf hangs **in front of** something (§9i), which is what makes *after
 * this page* mean *in front of the next one* (§9an) — and at the last page of
 * the book there is no next one, so that side was refused with a sentence
 * about the mechanism. The sentence was true and is a poor answer: a writer
 * who asks for a page at the end of their book is asking for something a book
 * has.
 *
 * So the **book** is the record. It is an id like any other, so
 * `setBlankPages`, `blankPagesAt`, `moveBlankPage`, the Add menu, the page's
 * own × and the rail's drag all reach it with nothing added to them; what it
 * names is `settings.book.blankAtEnd`. It is deliberately a string nothing
 * else can be — no marker, element or part is called this — so a stale id
 * cannot collide with it.
 */
export const BOOK_END = 'book:end';

/** How many blank pages stand before this element (§9ac). */
export const blanksBefore = (element: ManuscriptElement): number => pagesBefore(element.attributes?.bookBlankBefore);

/** Put blank pages in before this element, or take them away again (§9ac). */
export const setBlanksBefore = (file: ProjectFile, elementId: string, count: number): ProjectFile => ({
  ...file,
  beats: file.beats.map((beat) => ({
    ...beat,
    manuscript: {
      ...beat.manuscript,
      elements: beat.manuscript.elements.map((element) => {
        if ((element.id as string) !== elementId) return element;
        const attributes = { ...element.attributes };
        const want = pagesBefore(count);
        if (want > 0) attributes.bookBlankBefore = want;
        else delete attributes.bookBlankBefore;
        return { ...element, attributes };
      }),
    },
  })),
});

/**
 * Put a blank page in before this element, or take every one away again.
 * **One is a sheet** (§9ad, §9ae): `setBlankPage`'s own reason — the count is
 * in pages since the shift, so the act that speaks in whole pages says how
 * many that is.
 */
export const setBlankBefore = (file: ProjectFile, elementId: string, blank: boolean): ProjectFile =>
  setBlanksBefore(file, elementId, blank ? SHEET : 0);

/**
 * **Where a blank page asked for on this page goes** (§9r, from Ken: *you
 * should be able to enter a blank page wherever you want*, and *tried to put
 * a blank page on the chapter one page and it wouldn't allow me*).
 *
 * *Wherever* was the whole of the ask and the whole of the gap. The act hung
 * on a manuscript element, so it was offered on a page of the story and
 * **absent on every page of the front and back matter** — a writer could not
 * put a leaf between the title page and the copyright page, or before an
 * appendix, which is where a book most often wants one.
 *
 * So it is one act read where it lands, the way putting a picture in is
 * (§9a). Three places, in this order, and **the order is the point**: a page
 * a chapter opens on answers with the **chapter** rather than with the
 * element under it, because a blank hung on the chapter's first element lands
 * between the numeral and the words and splits the chapter in two — §9p's
 * fault exactly, which is how it was found again here.
 */
export const blankSpot = (place: PagePlace, page: Pick<BookPageRow, 'blankFor'>): string | null =>
  page.blankFor ?? place.opensMarkerId ?? place.elementId ?? place.partId ?? null;

/**
 * **Why a page is blank** (§9w, from Ken: *it says this page in front of one
 * is already blank. Page says why. I don't know what this means*).
 *
 * There are three reasons and only one of them is the writer's, which §9i
 * settled and the **page's own help text then kept a copy of**: three branches
 * in a component, which is the fault this project removes everywhere else — a
 * screen holding its own answer to a question the domain can be asked. It had
 * already cost something, because `blankOffer`'s refusal could not reach them
 * and said *its own page says why* instead: a sentence that sends a writer to
 * another page to be told what this one could have told them, which is what
 * Ken could not parse and was right not to.
 *
 * It is a **reading over the rows**, so the reason for any page is answerable
 * from any screen without threading neighbours through it.
 */
export type BlankReason = 'writer' | 'between' | 'ending' | 'back' | 'page_back' | 'recto';

export const blankReason = (rows: readonly BookPageRow[], sheet: number): BlankReason | null => {
  const page = rows.find((one) => one.sheet === sheet);
  if (!page || !page.blank) return null;
  if (page.blankFor) return 'writer';
  // **The sheet between two whole works** (addendum 22 §9). Said by the block
  // for `blankBack`'s own reason: a reading that guessed from the neighbours
  // could not tell this from the recto gap, which is the one it most needs to
  // be told apart from — they fall in the same place and only one of them is
  // there because somebody asked for a separation.
  if (page.blankBetween) return 'between';
  // **And the sheet that ends the story** (§9ao), said by the block for the
  // same reason: it falls exactly where the recto gap in front of the back
  // matter falls, and only one of the two is there because somebody asked for
  // a separation.
  if (page.blankEnds) return 'ending';
  // **The block says so** (§9w). This read *the page in front is an
  // illustration, so this is its back*, which is a guess — and wrong exactly
  // where a picture opens a division, the leaf after it being the recto gap
  // the cutter left; the screen then told the writer it was a back page
  // nobody had asked for.
  //
  // **The back of what** is a fourth reason (§17e). §9i wrote this flag for a
  // picture, and §17d gave a part the same switch and §9r a chapter page, so
  // *the back of the picture in front of it* was said of a title page. Asking
  // the page before which it is, is **not** the guess removed above: the block
  // has already said this leaf is a back, and the page in front only says what
  // it is the back **of** — the same reading `pageRemoval` makes to decide
  // whose switch the × reaches.
  if (page.blankBack) {
    // **Either side** (addendum 22 §9a): the back of a picture on a verso is
    // the recto **in front** of it, so the picture this leaf belongs to is
    // the page before or the page after. Looking only one way told a writer
    // their own blank was somebody else's setting.
    const near = [sheet - 1, sheet + 1].map((at) => rows.find((one) => one.sheet === at));
    return near.some((one) => one?.figureId) ? 'back' : 'page_back';
  }
  return 'recto';
};

/**
 * **What holds this page blank, and which record carries that rule** (§9al,
 * from Ken: *these blank pages are treated as special somehow, where they're
 * not… I should be able to pick a page, even if it's the back of a text page
 * or the back of a chapter page, and add something to it*).
 *
 * `blankReason` says **why** and this says **whose**, which is the question
 * every act on a blank leaf turns out to need. `pageRemoval` worked it out
 * for itself — the picture on either neighbour, the part or chapter page in
 * front, the chapter after — and `pictureOffer` could not reach that walk at
 * all, which is why it refused on three leaves and named a switch in a
 * sentence instead of pressing it. **One reading, so a leaf that can be freed
 * is freed from every screen that asks**, and the × on a page and a picture
 * asked for on it cannot disagree about which record they reach.
 *
 * It is a reading over the rows for `blankReason`'s own reason: the answer
 * for any page is wanted from any screen without threading the neighbours
 * through it.
 */
export interface BlankHold {
  /** Why the page is blank — `blankReason`'s answer, carried so no caller asks twice. */
  why: BlankReason;
  /** The record carrying the rule. Null where nothing a writer can reach holds it. */
  id: string | null;
  /**
   * Which act frees it, so one reading serves every screen. `leaf` is the
   * writer's own sheet (`setBlankPages`), `sheet` the separation the book
   * leaves between two whole works (`setSheetBefore`), `ending` the one it
   * leaves at the end of the last (`setSheetAfter`), `back` the switch on
   * the page in front (`setBackBlank`), `recto` the chapter's own rule
   * (`setChapterRecto`). Null where the leaf is a convention of the page
   * after it rather than a setting anybody wrote (§9x).
   */
  frees: 'leaf' | 'sheet' | 'ending' | 'back' | 'recto' | null;
}

/**
 * **What freeing the rule costs, in one place** (§9al, §9aq).
 *
 * It is a sentence about **the page** rather than about what goes on it, which
 * is what lets one copy of it serve both acts and be printed **once**: a
 * picture and a page of the writer's own meet the same four rules and the
 * arithmetic is the same either way, so a sentence per act would have stood
 * two near-identical notes one under the other under two buttons — §9an's own
 * finding, that where both sides say the same thing it is printed once.
 */
export const sayBlankFreed = (hold: BlankHold | null, divisions = N_('works')): string => {
  if (!hold) return '';
  if (hold.frees === 'back') {
    return tx('This page is kept empty because {reason}. What you put here is printed on that back instead, and no other page moves.', {
      reason: sayBlankReason(hold.why),
    });
  }
  if (hold.frees === 'sheet') {
    /**
     * **And no claim about which side or how long** (§9aq). §9al's own
     * sentence ended *facing the one that follows*, which was measured for a
     * picture and is **not** true of a page of the writer's own: a designed
     * page is a block that takes the next page there is, which after the last
     * story's verso is a right-hand page — measured on a collection of three
     * stories, the page lands where the sheet's front was with the verso
     * after it still blank and the book exactly 18 pages either way, where
     * the picture's art came back at 17. Two acts, one rule, one sentence,
     * and the detail that holds for only one of them is left out rather than
     * said to both: §9ae's *the note gives no number*.
     */
    return tx('This page is one of the two the book leaves blank between {divisions}. That sheet goes and what you put here stands in its place.', {
      divisions: tx(divisions),
    });
  }
  if (hold.frees === 'ending') {
    return tx(
      'This page is one of the two the book leaves blank after the last of the {divisions}. That sheet goes and what you put here stands in its place.',
      { divisions: tx(divisions) },
    );
  }
  // The verso the book keeps in front of an opening. Nothing is turned off:
  // what stands here takes the next page there is, and that gap *is* the next
  // page there is, so the book is the length it was (§9aa, §9ac).
  return tx('This page is the one the book leaves blank because of how the page after it opens. What you put here stands in it, so the book does not grow by it.');
};

/**
 * **The rule an act on a blank page turns off**, and the one shape for it
 * (§9al): the record carrying it and which switch that is. `ending` carries no
 * id, a sheet after the last work being a fact about the book rather than
 * about any one work (§9ao).
 *
 * One type rather than one per act, because putting a picture on a page the
 * book is keeping blank and setting that page yourself meet **the same four
 * rules** — two shapes would be two answers to which of them may be freed, and
 * the act a writer reached for first would decide what their book could do.
 */
export interface FreedBlank {
  id: string | null;
  rule: 'back' | 'sheet' | 'ending';
}

/**
 * Which of the rules an act may turn off, read off `blankHold` — so the one
 * walk that knows whose rule it is decides, and no caller keeps a list.
 *
 * The **recto gap is not among them**: it is the cutter's, held by no switch
 * anybody set, and what stands on it fills it rather than freeing anything
 * (§9aa, §9ac).
 */
export const freedBlank = (hold: BlankHold | null): FreedBlank | null => {
  if (!hold) return null;
  if (hold.frees === 'ending') return { id: null, rule: 'ending' };
  if ((hold.frees === 'back' || hold.frees === 'sheet') && hold.id) return { id: hold.id, rule: hold.frees };
  return null;
};

export const blankHold = (rows: readonly BookPageRow[], sheet: number): BlankHold | null => {
  const why = blankReason(rows, sheet);
  const page = rows.find((one) => one.sheet === sheet);
  if (!why || !page) return null;
  if (why === 'writer') return { why, id: page.blankFor, frees: 'leaf' };
  if (why === 'between') return { why, id: page.blankBetween, frees: 'sheet' };
  // **The book carries it, so there is no id** (§9ao): a sheet after the last
  // work is not a fact about any one work, so the act is the book's switch.
  if (why === 'ending') return { why, id: null, frees: 'ending' };
  if (why === 'back' || why === 'page_back') {
    // **Either side** (addendum 22 §9a): a picture on a left-hand page has
    // its back in **front** of it, that being the other side of the sheet, so
    // the picture this leaf belongs to may be on either neighbour. A part's
    // or a chapter page's back is always the leaf after it, those pages
    // taking a recto.
    const before = rows.find((one) => one.sheet === sheet - 1);
    const after = rows.find((one) => one.sheet === sheet + 1);
    const id = why === 'back' ? before?.figureId ?? after?.figureId ?? null : before?.partId ?? before?.markerId ?? null;
    return { why, id, frees: id ? 'back' : null };
  }
  // The verso the recto rule leaves in front of an opening. Where the page
  // after it is a page of the **book** rather than a chapter, the leaf is a
  // convention of that page and there is no rule to turn off (§9x).
  const opens = rows.find((one) => one.sheet === sheet + 1);
  return opens?.markerId && opens.says === 'Chapter opens'
    ? { why, id: opens.markerId, frees: 'recto' }
    : { why, id: null, frees: null };
};

/**
 * The reason in words, in one place, for the help text and both refusals.
 *
 * **Who the sentence is about** (§17e). The help text stands on the blank
 * leaf's own screen, where *it* is the blank; a refusal stands on the page the
 * leaf is in front of, where *this one* is that page — and the `recto` reason
 * is the one that goes actively wrong when the two are confused, *the page
 * after it opens on a right-hand page* then naming the page after **this**
 * one, which is not the reason for anything. So the voice is asked for rather
 * than guessed, and there is one function rather than two copies of three
 * reasons: §9w's own finding (*a sentence whose second half has no referent*)
 * one clause in.
 */
export const sayBlankReason = (
  reason: BlankReason,
  about: 'the leaf' | 'the page behind it' = 'the leaf',
  /**
   * What the book holds, in the format's own plural (addendum 22 §9) — the
   * room reads `nounsFor` and hands it down, because nothing names a unit
   * itself (addendum 16 §6c).
   *
   * The default is **true of every format that can reach this reason** rather
   * than the likelier of two: only a collection and a series leave a sheet
   * between their parts, and both hold *whole works* (`holdsWholeWorks` is
   * named for it), so a caller with no noun to hand says something general
   * and never something wrong.
   */
  divisions = N_('works'),
): string => {
  const here = about === 'the leaf';
  if (reason === 'writer') return here ? tx('you put it here') : tx('you put it there');
  // One sentence for both voices: *it* can only be the blank either way, the
  // separation being named in the same breath (`back`'s own shape).
  if (reason === 'between') return tx('the book leaves a blank sheet between {divisions}', { divisions: tx(divisions) });
  // **The other end of the same sheet** (§9ao), and the sentence says which
  // end — *between works* said of the last one would be a claim about a work
  // that is not there.
  if (reason === 'ending') return tx('the book leaves a blank sheet after the last of the {divisions}', { divisions: tx(divisions) });
  // The back of a picture reads the same either way: *it* can only be the
  // blank, the picture being named in the same breath.
  if (reason === 'back') return tx('it is the back of the picture in front of it, kept empty so nothing shows through');
  if (reason === 'page_back') {
    return here
      ? tx('the page in front of it is set to leave its back blank')
      : tx('the page in front of this one is set to leave its back blank');
  }
  return here ? tx('the page after it opens on a right-hand page') : tx('this page opens on a right-hand page');
};

/**
 * **A blank page on one side of the page in hand** (§9an).
 *
 * Both sides are the same act said of two records: a leaf hangs **in front
 * of** something, so *after this page* is *in front of the next one*. That is
 * why there is no second field and no migration — the only new thing is which
 * record the press writes on.
 */
export interface BlankSide {
  /** The record the leaf hangs on. Null where it may not be asked for. */
  spot: string | null;
  /** The button's words, or null where there is no press. */
  act: string | null;
  /** Why it may not be asked for on this side, in a sentence. */
  refusal: string | null;
  /**
   * What this press really costs, said before it. The two sides can be in
   * different states — one ordinary, one filling a gap the cutter left — so
   * the sentence belongs to the press rather than to the page.
   */
  note: string | null;
}

/** What a press would do, or why it may not be asked for (§9r, §9ac, §9an). */
export interface BlankOffer {
  /** A blank page in front of this page. */
  before: BlankSide;
  /** A blank page behind it, which is in front of the next page. */
  after: BlankSide;
  /**
   * The button's words for taking one of the writer's own away, where any
   * stand in front of this page. Null where none do — the leaves the
   * **cutter** left are not removed here but by removing their reason, which
   * is the page's own × (§9x).
   */
  fewer: string | null;
  /** How many of the writer's own blank **pages** stand in front of this page. */
  pages: number;
  /**
   * What a press on the near side really costs, said before it. Kept beside
   * the sides for the screens that show one sentence under both buttons.
   */
  note: string | null;
  /** Why no blank page may be asked for on this page at all. */
  refusal: string | null;
}

/**
 * **The side of the paper a sheet index falls on.** Sheet 1 is the first
 * recto and stands alone, so an odd sheet is a right-hand page and an even
 * one is a left-hand page — the one place that knows it, because the note's
 * sentence and anything built on it must not disagree about which side a
 * writer is looking at.
 */
export const sideOf = (sheet: number): 'right' | 'left' => (sheet % 2 === 1 ? 'right' : 'left');

/**
 * **Whether the cutter has already left a page empty in front of the page at
 * `at`.** One reading asked twice, because *before this page* and *after this
 * page* are the same question one sheet apart (§9an): a rule that held for one
 * side and not the other would be the two buttons meaning different things,
 * which is what the pair exists to stop.
 */
const inFrontOf = (rows: readonly BookPageRow[], at: number): boolean => blankReason(rows, at - 1) === 'recto';

/**
 * **Whether a blank page may be asked for on this page, which side it goes
 * on, and what a press would do** (§9r, §9ac, §9an) — the domain answering
 * before the act can be asked for, which is `trackRemoval`'s shape.
 *
 * **The unit is a page and the choice is a side** (§9an, from Ken: *when I
 * add a blank page, I need to be able to decide whether it goes after or
 * before. So it'll have to ask you, enter a blank page before this page or
 * after this page*). Until this there were two vocabularies over one field —
 * a **sheet** named for what it put in and a **shift** named for what it did
 * to the page in hand — and neither could say *after*, so a writer standing
 * on the last page of a story and asking for a leaf got one in front of those
 * words, with the story's own ending pushed over the page.
 *
 * The other thing measuring the act caught, which still holds: a blank block
 * takes the **next page**, and a chapter that opens on a right-hand page has
 * already left the verso in front of it empty — so a page asked for there is
 * taken up by the gap the cutter left and the book does not grow. Nothing is
 * wrong with that; what is wrong is a press that looks exactly like nothing
 * happening. Where a division's rule is what holds it, the press frees the
 * rule (`frees`); where nothing can be freed, that side is refused with the
 * reason.
 */
export const blankOffer = (
  place: PagePlace,
  rows: readonly BookPageRow[],
  sheet: number,
  /**
   * The page after this one, where there is one. **Required rather than
   * optional**: a caller that forgot would quietly offer no *after* at all,
   * which reads exactly like this never having been built (addendum 20 §15a),
   * so the compiler asks for it.
   */
  nextPlace: PagePlace | null,
): BlankOffer => {
  const page = rows.find((one) => one.sheet === sheet);
  const nowhere = (refusal: string): BlankSide => ({ spot: null, act: null, note: null, refusal });
  const none = (refusal: string, pages = 0): BlankOffer => ({
    before: nowhere(refusal),
    after: nowhere(refusal),
    fewer: null,
    pages,
    note: null,
    refusal,
  });
  if (!page) return none(tx('The book is still being set.'));
  /**
   * **Why there is no leaf to be had here** (§9y). This answered with silence,
   * which was enough while the only caller was a panel that simply drew no
   * button — and is not enough for the Add menu, where an item with no reason
   * in its title is `pictureOffer`'s own fault before it was one reading. A
   * leaf hangs on a record, so a page with nothing of the book on it has
   * nothing for one to stand before.
   */
  /**
   * **Why a leaf cannot hang on a page, with the reason that page is blank**
   * (§9ao). A leaf stands in front of a record, so a page carrying none has
   * nothing for one to stand before — and a page carrying none is nearly
   * always a page the **book** left blank, which this answered with a sentence
   * about records that says nothing a writer can act on. Standing on the last
   * page of a story since §9ao's sheet, *a blank page after this one* is
   * exactly the page that is already there, so the refusal says so and names
   * the row that takes it away: §9w's own finding, that a refusal which cannot
   * reach the reason tells the writer to go and look it up.
   *
   * It can never be a leaf the writer put in — `blankSpot` answers with that
   * leaf's own record, so this is only ever reached for the book's.
   */
  const nothingOn = (atSheet: number, which: 'this page' | 'the page after this one'): string => {
    const why = blankReason(rows, atSheet);
    if (why) {
      const reason = sayBlankReason(why);
      return which === 'this page'
        ? tx('This page is already blank — {reason}. It has a row of its own in the rail, with a × on it.', { reason })
        : tx('The page after this one is already blank — {reason}. It has a row of its own in the rail, with a × on it.', { reason });
    }
    return which === 'this page'
      ? tx('Nothing of the book stands on this page for a leaf to go in front of.')
      : tx('Nothing of the book stands on the page after this one for a leaf to go in front of.');
  };

  const spot = blankSpot(place, page);
  /**
   * **Where a leaf behind this page goes** (§9an). *After this page* is *in
   * front of the next page*, which is the same act on the next page's own
   * record — so the one thing the two sides do not share is which record they
   * write, and the end of the book is the one place there is no answer.
   */
  const nextRow = rows.find((one) => one.sheet === sheet + 1);
  /**
   * **And at the last page of the book the record is the book** (§9ao, from
   * Ken: *we need a blank page after this one also… I can't put a page after
   * the end once I remove it*). This answered with a refusal naming the
   * mechanism — *there is nothing after it for a leaf to stand in front of* —
   * which is a true sentence and a poor answer to somebody asking for a page
   * a book plainly has. `BOOK_END` is that record, so the side is offered
   * here and every act behind it is unchanged.
   */
  const afterSpot = nextRow ? (nextPlace ? blankSpot(nextPlace, nextRow) : null) : BOOK_END;
  if (spot === null && afterSpot === null) {
    // The sentence is about the page in hand, which is what a refusal with no
    // side to it can only be about.
    return none(nothingOn(sheet, 'this page'));
  }
  /**
   * **How many of the writer's own leaves stand there** (§9ac), read off the
   * laid pages rather than off the record — the rows are what is in front of
   * the writer, and asking the document would need the document, which two of
   * the three screens that take this offer do not have in hand.
   *
   * Counted in **pages** (§9an): the sheet was two of these and the shift one,
   * and with the unit settled there is one number rather than a count that
   * had to be divided before it could be said.
   */
  const pages = spot === null ? 0 : rows.filter((one) => one.blankFor === spot).length;
  const room = pages < MAX_BLANK_PAGES;

  const side = (where: 'before' | 'after', at: string | null, standing: number, atSheet: number): BlankSide => {
    if (at === null) {
      return {
        spot: null,
        act: null,
        note: null,
        // **The end of the book is no longer one of these** (§9ao), so what is
        // left on either side is the same fact: the page the leaf would stand
        // in front of carries nothing of the book to stand in front of.
        refusal: where === 'after' ? nothingOn(atSheet, 'the page after this one') : nothingOn(atSheet, 'this page'),
      };
    }
    if (standing >= MAX_BLANK_PAGES) {
      return {
        spot: at,
        act: null,
        note: null,
        refusal: tx('{count} blank pages already stand there, which is as many as one place takes.', { count: standing }),
      };
    }
    const held = inFrontOf(rows, atSheet);
    /**
     * **Offered rather than refused where the gap would absorb it** (§9ac,
     * from Ken: *there's no pages in between and no way to put pages in
     * between*). A division the book holds on a right-hand page already has
     * the verso in front of it left empty, so the first page asked for there
     * **takes that gap's place and becomes the writer's** — the book does not
     * grow, and the leaf now has a × of its own and can take a picture.
     * Refusing was right about the arithmetic and wrong about the answer: it
     * left the one gap a writer most wants a page in with no act at all.
     *
     * **And the shift is gone** (§9an, from Ken: *we need to remove shift a
     * page, that doesn't really make any sense*). §9ae gave that gap a second
     * act, which wrote the division's `opensRecto` rather than a blank — a
     * control named for what it did to the page in hand, over a mechanism a
     * writer has no reason to know about. The ability is not lost: a leaf the
     * cutter left is removed by removing its reason, which is the page's own
     * × (§9x), and that is where it belongs.
     */
    /**
     * **The sentence names its own side** where the two differ, which looking
     * at the real screen is what caught: the ordinary note and the gap's note
     * stood one under the other beneath two buttons in a row, with nothing
     * saying which went with which — *which control a note belongs to is said
     * by the gap* (addendum 09 §14a), and side by side there is no gap to say
     * it with. Where both sides say the same thing it is printed once.
     */
    /**
     * **At the end of the book the sentence is the simplest one there is**
     * (§9ao): there is nothing after it to swap sides, so the general note —
     * which is about what a single page does to everything following it —
     * would describe something that cannot happen here.
     */
    const note = at === BOOK_END
      ? tx('Nothing comes after it, so the book simply grows by a page. Put two in and the last leaf is blank on both sides.')
      : held
        ? where === 'before'
          ? tx('A blank page already stands in front of this one because of how the book opens. The first one you put in takes its place and becomes yours, so the book does not grow by it.')
          : tx('A blank page already stands after this one because of how the book opens. The first one you put in takes its place and becomes yours, so the book does not grow by it.')
        : tx('A blank page is one side of one leaf: the pages after it swap sides with it, as far as the next opening the book holds on a right-hand page. Put two in and nothing moves — that is a whole sheet, blank front and back.');
    return {
      spot: at,
      act: where === 'before' ? tx('A blank page before this one') : tx('A blank page after this one'),
      note,
      refusal: null,
    };
  };

  const before = side('before', spot, pages, sheet);
  const after = side('after', afterSpot, afterSpot === null ? 0 : rows.filter((one) => one.blankFor === afterSpot).length, sheet + 1);
  return {
    before,
    after,
    fewer: pages > 0 ? (pages === 1 ? tx('Take the blank page away') : tx('Take one away')) : null,
    pages,
    note: before.note ?? after.note,
    refusal: room ? null : tx('{count} blank pages already stand here, which is as many as one place takes.', { count: pages }),
  };
};

/**
 * **The same question asked of a part** (§9r), for the two screens that reach
 * the field from the part rather than from the page — the inspector's own
 * panel and the designed page's dialog.
 *
 * They exist because a part row shows the *part's* panel, so a writer in the
 * front matter reaches the act from there; and they read this rather than
 * toggling the field, because a screen that toggles it blind absorbs the
 * cutter's leaf silently, which is the very thing `blankOffer` was written to
 * stop. Three surfaces, one answer.
 *
 * **It has a front and no back** (§9an): a part knows what it is and not
 * which page of it the writer is looking at, so *after this page* has no page
 * to be after. The refusal names the screen that does know, which is the
 * page's own.
 *
 * **Except where the part ends the book** (§9ao, from Ken: *I can't put a page
 * after the end once I remove it*). Driving the real rail is what found this:
 * a part with nothing under it but the page its own row names has **no page
 * row at all** (§17e), so the last page of a book that ends in *About the
 * author* cannot be double-clicked, cannot be chosen, and the refusal above
 * named a screen a writer has no way to reach — a route that points at
 * nothing (addendum 10 §8). There is one page after the end of the book and
 * the book is its record, so the part's own panel answers with it.
 */
export const partBlankOffer = (
  rows: readonly BookPageRow[],
  part: Pick<BookPart, 'id' | 'blankBefore'>,
): BlankOffer => {
  const pages = pagesBefore(part.blankBefore);
  /**
   * **Which side this part's page falls on** (§9ae), read off the laid rows
   * rather than guessed: a part knows what it is and not where the cutter put
   * it, and the note's sentence is about the side a writer is looking at.
   */
  const at = rows.find((one) => one.partId === part.id)?.sheet ?? null;
  const other = at === null ? null : sideOf(at) === 'right' ? 'left' : 'right';
  /**
   * The same rule as the page's own screen, asked of a part (§9ae): whether
   * the cutter has already left a page empty in front of it, which changes
   * what the first press costs and nothing else.
   */
  const held = at !== null && blankReason(rows, at - 1) === 'recto';
  /**
   * **Whether this part's last page is the last page of the book** (§9ao).
   * Read off the rows rather than from the part's kind or its place in the
   * list: a part may run to several pages and what matters is where the last
   * of them falls.
   */
  const ends =
    rows.length > 0 &&
    rows.filter((one) => one.partId === part.id).some((one) => one.sheet === (rows.at(-1) as BookPageRow).sheet);
  const standing = rows.filter((one) => one.blankFor === BOOK_END).length;
  const after: BlankSide = ends
    ? {
        spot: BOOK_END,
        act: standing < MAX_BLANK_PAGES ? tx('A blank page after this one') : null,
        note:
          standing < MAX_BLANK_PAGES
            ? tx('Nothing comes after it, so the book simply grows by a page. Put two in and the last leaf is blank on both sides.')
            : null,
        refusal:
          standing < MAX_BLANK_PAGES
            ? null
            : tx('{count} blank pages already stand there, which is as many as one place takes.', { count: standing }),
      }
    : {
        spot: null,
        act: null,
        note: null,
        refusal: tx('A page after this one is set on that page’s own screen, which is what knows where it falls.'),
      };
  const room = pages < MAX_BLANK_PAGES;
  /**
   * **Offered rather than refused where the gap would absorb it** (§9ac): a
   * part has no division rule to free, so the first page asked for takes the
   * cutter's gap and becomes the writer's — which is `blankOffer`'s own
   * answer, three surfaces having to say the same thing.
   */
  const note = !room
    ? null
    : held
      ? tx('A blank page already stands in front of this one because of how the book opens. The first one you put in takes its place and becomes yours, so the book does not grow by it.')
      : other
        ? tx('A blank page is one side of one leaf: the pages after it swap sides with it, as far as the next opening the book holds on a right-hand page. Put two in and nothing moves — that is a whole sheet, blank front and back.')
        : null;
  return {
    before: {
      spot: part.id,
      act: room ? tx('A blank page before this one') : null,
      note,
      refusal: room ? null : tx('{count} blank pages already stand there, which is as many as one place takes.', { count: pages }),
    },
    after,
    fewer: pages > 0 ? (pages === 1 ? tx('Take the blank page away') : tx('Take one away')) : null,
    pages,
    note,
    refusal: room ? null : tx('{count} blank pages already stand there, which is as many as one place takes.', { count: pages }),
  };
};

/**
 * **Whether a picture may be asked for on this page, and where it will land**
 * (§9w, from Ken: *on page three, when I try to put a picture, it snaps it
 * before page one for some reason*).
 *
 * Three screens add a picture to the page in hand — the rail's **+ Picture**,
 * the Add menu's two items and the page's own dialog — and each decided for
 * itself whether it could, which is how they came to disagree: the menu
 * refused on a page with nothing of the manuscript on it and said *Choose a
 * page first*, the button carried the same words **in its title and acted
 * anyway**, and what it did was put an art page at the **back of the book**.
 * A writer who asked for a picture on page two got one on page nine, with the
 * control's own tooltip saying it would not. So this is one reading, in
 * `trackRemoval`'s shape, and the fallthrough that landed a picture somewhere
 * else is gone with it: a picture asked for on a page goes on that page or is
 * refused in a sentence.
 *
 * The other half is the one Ken reported. Two true facts about the cutter make
 * a picture land on a page the writer did not point at, and neither was said:
 *
 * **An empty leaf in front of the page is filled rather than added to.** A
 * picture of its own takes the next page there is, so where the cutter has
 * already left the verso empty the picture fills *that* and the book does not
 * grow — correct typography, and from the writer's chair the picture has
 * jumped back a page for no reason they can see. §9r found the same fact for
 * blank leaves and answered it by saying so before the press; a picture is
 * wanted on that page either way, so this says it and does not refuse.
 *
 * **A division's own opening page is not the page its first element is on**,
 * where the division opens twice — a collection's story opens with its own
 * page and again with its first chapter's numeral (addendum 22 §6). §9t
 * rightly stopped the hoist there so a picture asked for on the numeral's page
 * lands between the two; the cost, unnoticed, was that a picture asked for on
 * the **story's own page** also landed between them, which is the next page
 * along. `beforeOpening` is what the room cannot work out for itself and the
 * writer has just said by pointing at a page, so it is carried on the figure
 * and read by the hoist.
 */
export interface PictureOffer {
  /** The element or part a picture asked for here goes before. Null where none can be. */
  spot: string | null;
  /**
   * **Where a picture that is a page of its own goes before** (§9af). The
   * same as `spot` on every page that does not open with somebody's half
   * paragraph; `topElement` says why those are two positions — a plate is
   * *reached* and waits for the next leaf, so the break at the top of this
   * page is what lands it on this page, where a box cut into the text wants
   * the first paragraph that begins here.
   */
  pageSpot: string | null;
  /** Which kind of thing `spot` names, so the caller builds the right target. */
  of: 'story' | 'part' | null;
  /**
   * Whether a page of its own asked for here stands in front of the division's
   * opening rather than after it (§9w).
   */
  beforeOpening: boolean;
  /** Where a page of its own will really land, said only where it is not this page. */
  note: string | null;
  /**
   * **The record whose blank leaf this picture takes** (§9aa), where the
   * writer put one in. A leaf and a page of its own are the same mechanism
   * pointed two ways (§9i), so they are the same page: somebody who asked for
   * a leaf here and then says what is on it meant one page and not two, and
   * the act clears the leaf as it puts the picture in. Null everywhere else,
   * the cutter's own empty leaf being filled rather than removed.
   */
  takesLeaf: string | null;
  /**
   * **Which of that record's leaves it takes**, counted from nought (§19a).
   *
   * `takesLeaf` names the record and a record may carry several leaves, so
   * without this every one of them ran the same act: measured on a book
   * ending in two blank pages, a picture asked for on the **last** landed on
   * the one **before** it, which is Ken's *it's adding the page on the page
   * before for some reason*.
   */
  takesLeafAt: number | null;
  /**
   * **Whether the only picture this page can carry is a page of its own**
   * (§9aa). A blank leaf *is* a page and is not a page of text, so a box cut
   * into the words and a graphic set over them have nothing to stand against:
   * both would ride a block that is on the page ahead and draw there, which is
   * §9w's own fault wearing a different control. §8c's claim that a vector
   * graphic is offered *on every page, a blank leaf included* is still one the
   * mechanism cannot keep; what it can keep is the page.
   *
   * What it owes is the **reason**, said where the two controls are absent
   * (§9ap, from Ken: *I want to be able to add a vector or a picture or have
   * the same formatting as any other page*) — `OWN_PAGE_ONLY_NOTE`. Absence
   * is this room's idiom for *this does not apply here* and on a blank page it
   * reads as nothing applying at all, which is the whole of *I can do nothing
   * with it*; and the sentence has a **route in it**, the picture above being
   * what turns this leaf into a page of the book that takes both.
   */
  ownPageOnly: boolean;
  /**
   * **The part a new page of art would stand in front of** (§9ab, from Ken:
   * *right now, it's locking me out if it's a blank page, saying there's
   * nothing I can do with it*).
   *
   * §9aa gave a leaf in the story somewhere to put a picture and left a leaf
   * among the front or back pages refusing, with a sentence naming a route:
   * *+ Add puts one in, and its row drags to where you want it*. That is the
   * two-step detour §9aa was itself written to remove — the writer pointed at
   * a page and was told to make the thing elsewhere and drag it back. The
   * page of art goes **here** instead, which is `addPart`'s new position.
   */
  newPageBefore: string | null;
  /**
   * **The rule holding this page blank, which the act frees** (§9al, from
   * Ken: *these blank pages are treated as special somehow, where they're
   * not… I should be able to pick a page, even if it's the back of a text
   * page or the back of a chapter page, and add something to it*).
   *
   * Three leaves refused a picture — the back of a picture, the back of a
   * page whose own screen asked for one, and the sheet the book leaves
   * between two whole works — each naming in a sentence the switch that would
   * free it. That is honest and it is a detour: the writer pointed at a page
   * and was sent to another screen to turn something off before they could
   * come back and do what they had just asked for, which is §9aa's own
   * complaint about §9w, and §4b's about a door.
   *
   * §9ae settled it one control over: **where a rule holds the page, the act
   * frees the rule.** Putting a picture on the back of a page *is* a writer
   * saying they want something printed there, so the press says it and the
   * switch goes with it. What it costs is said before the press and never
   * found after it, which is the half this room always owes.
   *
   * `leaf` is the writer's own sheet, which `takesLeaf` has named since
   * §9aa and which is the same question's first answer; it stays its own
   * field because the act differs — a sheet is **taken away** while a back is
   * **printed on**, and the book's length depends on which.
   */
  frees: FreedBlank | null;
  /**
   * **Which end of `spot` the picture stands at** (§9ap). Every answer this
   * room gives reads *in front of* something, which is the one direction with
   * nothing to offer on the last page of a book — so the end of the book is
   * the one place it reads backwards, and says so rather than leaving the
   * caller to work it out from the absence of anything ahead.
   */
  anchor: 'before' | 'after';
  /** Why a picture may not be asked for here, in a sentence a writer can act on. */
  refusal: string | null;
}

/**
 * **Why a blank page takes a picture and not the other two** (§9ap, from Ken:
 * *I want to be able to add a vector or a picture or have the same formatting
 * as any other page*).
 *
 * One copy of it, here, because two screens draw these controls and a sentence
 * each would be two answers to what a blank page can carry
 * (`describePhoneShelf`'s reason).
 *
 * **It names what this page can have rather than a route to the other two**,
 * which the first draft got wrong and looking at the real room caught: it read
 * *the picture above makes it a page of the book, and then both are offered
 * here*, which is true of the **domain** — a page carrying the art answers
 * `ownPageOnly: false` — and not of the screen, where a page that *is* a
 * picture draws the figure's own section instead of these controls. A sentence
 * that promises a control the next press does not produce is worse than the
 * absence it was written to explain.
 */
export const OWN_PAGE_ONLY_NOTE = N_(
  'A box is cut into the words and a graphic is set over them, and this page has none of either. What can stand here is a picture that is the page itself.',
);

/**
 * **A picture goes on a blank page by designing the page** (§9ar, from Ken,
 * who gave the diagnosis and then the design: *it doesn't want me to put a
 * picture on certain pages… I tried to put a picture on page 68 and it put
 * it on the right on page 69 for some reason… it just keeps going in circles
 * and it never gets fixed. We need to think about this in another way*, and
 * then — *if we just use the design a page function, it works fine. So
 * instead of trying to do it the other way, we'll just make sure that the
 * only way to do it is to design a page*).
 *
 * He is right about both halves, and **measuring the two routes side by side
 * is what shows why**. On a collection with a story opening on a right-hand
 * page, standing on each of the six blank pages in turn:
 *
 * - **designing** landed the page on the page pointed at, every time;
 * - **the picture** took one of three branches depending on what lay ahead
 *   of the leaf — a page of art as a *part* in the front matter, a *figure*
 *   anchored before an element in the story, a backwards reading at the end
 *   of the book — and each of the three decides where it lands **from the
 *   record it anchors to** rather than from the page the writer pointed at.
 *
 * That is the whole of the circle. A figure that is a page of its own carries
 * `starts`, and `starts` is about *which side of the paper a plate falls on*
 * — a real rule, and one that has no business overruling somebody who pointed
 * at page 68. Three branches, three landing rules, and the writer's own press
 * is not among them.
 *
 * So the routes become one. **A blank page the design route can reach refuses
 * the picture and names it**, and the end of the book — the one page
 * designing cannot reach, nothing standing after it to go in front of — keeps
 * its own backwards answer (§9ap), so no page is left with nothing.
 *
 * It is this room's own idiom and not a retreat: *a route rather than a
 * second copy* (§15c), arrived at by the shorter road of finding out which of
 * two answers is true and deleting the other.
 */
/**
 * **What a blank page becomes**, in one copy, because two sentences about it
 * would be two answers to the question a writer actually has — *can I put my
 * illustration here?* (§9ar).
 */
export const BECOMES_YOUR_PAGE = 'becomes a page you set yourself — a picture, a few words, or both.';

export const PICTURE_BY_DESIGNING = N_(
  'A picture goes on a blank page by designing the page: press Design this page… and choose the picture there, and it lands on this page. Put in among the writing instead, a picture that is a page of its own is placed by the rules that decide which side of the paper a plate falls on — which is how one asked for here came out on the page opposite.',
);

export const pictureOffer = (
  place: PagePlace,
  rows: readonly BookPageRow[],
  sheet: number,
  /** What the book holds, in the format's own plural (addendum 22 §9). */
  divisions = N_('works'),
): PictureOffer => {
  const page = rows.find((one) => one.sheet === sheet);
  const none = (refusal: string): PictureOffer => ({
    spot: null,
    pageSpot: null,
    of: null,
    beforeOpening: false,
    note: null,
    takesLeaf: null,
    takesLeafAt: null,
    ownPageOnly: false,
    newPageBefore: null,
    anchor: 'before',
    frees: null,
    refusal,
  });
  if (!page) return none(tx('The book is still being set.'));
  /**
   * **On a blank page there is one route and it is the design** (§9ar). It is
   * asked here, before any of the three branches below, because the point is
   * that a blank page no longer has three answers — the one that lands where
   * the writer pointed is the one it gets, and `designOffer` is the reading
   * that knows whether it can reach this page, so the two screens cannot
   * disagree about which act a blank page takes.
   *
   * The end of the book is deliberately **not** caught by it: nothing stands
   * after that page for a page of your own to go in front of, so designing
   * refuses there and §9ap's backwards answer below still stands. No blank
   * page is left with nothing, which is the rule this room keeps breaking and
   * is what every one of these reports has been about.
   */
  if (page.blank && !designOffer(place, rows, sheet, divisions).refusal) return none(tx(PICTURE_BY_DESIGNING));
  /**
   * **A leaf held empty by a rule is freed by the act** (§9al). §9aa refused
   * here and named the switch, which is §9w's detour in another control: the
   * writer points at a page and is sent elsewhere to turn something off.
   *
   * What is freed is read from `blankHold`, the one place that knows which
   * record carries the rule, so this and the page's × cannot reach different
   * ones. The `recto` leaf is **not** among them: it is the cutter's gap and
   * a picture asked for there **fills** it (§9aa), which is the note further
   * down and not a rule to turn off.
   */
  const hold = page.blank ? blankHold(rows, sheet) : null;
  const frees = freedBlank(hold);
  /**
   * **What it costs, said before the press** — and the two differ enough that
   * one sentence for both would be true of neither.
   *
   * A back is **printed on**: the leaf keeps its place and the side of the
   * paper it had, the switch goes, and the book is exactly as long. A
   * separating sheet is **taken away** and the picture stands in its place,
   * which was **measured rather than reasoned about**: the first draft gave
   * the picture its own blank back on §9ad's rule (two pages out and two back
   * in) and that is right for the writer's own sheet, which nothing forces
   * onto a side — here the next work opens on a right-hand page, so a picture
   * asked to leave its back blank takes a recto (§9j) and the book came back
   * **one page longer** than the sheet it replaced rather than the same
   * length. Without it the picture faces the work that follows and the book
   * is a page shorter. No number is given: it depends on the parity, which
   * is the room's business, and §9ae's own sentence is the precedent.
   */
  const freedNote = frees ? sayBlankFreed(hold, divisions) : null;
  if (!place.elementId && !place.partId) {
    /**
     * **§9ab's page of art for a leaf in the front matter is gone, not
     * disabled** (§9ar). It stood here and answered with `newPageBefore`, a
     * third landing rule for a blank page — and a blank page in the front or
     * back matter is exactly a page the design route reaches, so the refusal
     * above now answers first and this could never run again. A branch that
     * cannot run is a second answer waiting for somebody to restore it, which
     * is what §9ak did with the redraw: deleted rather than kept beside it.
     *
     * Nothing is lost. Designing the leaf makes a page of the writer's own
     * standing where the leaf stood, whose own screen offers the picture and
     * the full-page art — more than this branch gave, by the one route that
     * lands where it was asked for.
     */
    /**
     * **And at the end of the book the picture looks backwards** (§9ap, from
     * Ken standing on the last page of a book with no back matter: *if I add a
     * blank page, I can do nothing with it… in this instance, I need to add
     * the final picture on page 173*).
     *
     * Every answer in this room until now reads **forwards** — a picture
     * stands in front of something — which is the one direction that has
     * nothing to offer on the last page of a book. §9aa's walk found nothing
     * and §9ab's part was not there, so the refusal named the mechanism, which
     * is true and is a poor answer to somebody pointing at a page their book
     * plainly has (§9ao's own finding, one control over).
     *
     * **What the picture goes after is the last thing the book has**, and
     * which act that is depends on what that thing is: after the story's last
     * words it is a **figure**, which `placeFigure` has anchored after an
     * element since it was written and which §9z made this room able to say;
     * after a **part** — a book ending in back matter, where the backwards
     * walk breaks at it and `lastElementId` is null — it is a page of art
     * appended, which `BOOK_END` says, naming no part so `addPart` puts it
     * last. One constant, one meaning, the leaf and the picture reaching it.
     *
     * A part is deliberately **not** the answer where the story is what ends
     * the book, and measuring is what settled it: on a collection the plate
     * would be back matter, so §9ao's sheet would stand between the story and
     * it and the picture a writer asked for on the next page would land three
     * pages later behind two blanks nobody asked for. The final picture of a
     * story belongs to the story.
     */
    /**
     * **§9ap's backwards reading is gone with the rest** (§9ar). It was the
     * third of the three landing rules and the cleverest — the one place this
     * room read backwards, because the last page of a book has nothing ahead
     * of it — and measuring is what retired it: over four book shapes, every
     * blank page the room draws is reachable by the design route, the end of
     * the book included, so this branch could never run again.
     *
     * What it was for is kept and is better served. §9ap's own report was *I
     * need to add the final picture on page 173*, and designing that page
     * stands a page of the writer's own on it — on the page pointed at, with
     * the book the length it was — whose screen offers the picture and the
     * full-page art. One act, one landing rule, and the clever one deleted
     * rather than left for somebody to restore.
     */
    /**
     * **A page with nothing of the book on it and nothing of the book after
     * it.** A leaf is not a record — it is where the cutter stopped — so there
     * is no paragraph, no part and no chapter to hang a picture from, and
     * §9aa's walk forward has found none either.
     */
    return none(
      page.blank
        ? tx('This page is blank and nothing of the book follows it, so there is nowhere for a picture to stand.')
        : tx('Nothing of the book stands on this page yet.'),
    );
  }
  /**
   * **A sheet the writer put in takes the picture itself** (§9ad): standing on
   * one, `takesLeaf` names it and the picture lands on this very page, so the
   * sentence about a picture standing a page earlier is not about this press
   * at all — it named the cutter's gap in front of the writer's own sheet,
   * which is a page they did not point at and the act never touches.
   */
  const leaf = place.elementId !== null && page.blankFor === null && blankReason(rows, sheet - 1) !== null
    ? rows.find((one) => one.sheet === sheet - 1)
    : undefined;
  /**
   * **The page a picture asked for here would really reach** (§9af), where
   * this page is nothing but the middle of one paragraph. Said in the
   * writer's own numbering, which is the whole use of saying it (§9w).
   */
  const began =
    place.elementBegins != null ? rows.find((one) => one.sheet === place.elementBegins)?.counted ?? null : null;
  return {
    // **In front of it**, which is every page but the last (§9ap).
    anchor: 'before',
    spot: place.elementId ?? place.partId,
    pageSpot: place.topElementId ?? place.partId,
    of: place.elementId ? 'story' : 'part',
    takesLeaf: page.blankFor,
    // **Which** of that record's leaves it takes (§19a), so a picture asked
    // for on the second of two does not land on the first.
    takesLeafAt: page.blankAt,
    ownPageOnly: page.blank,
    /**
     * **The page the division opens on**, which is the fact the writer has
     * just stated by pointing at it. Where the opening and the first words
     * share a page, *before the opening* and *before the first element* are
     * the same page and this changes nothing; where they do not, it is the
     * whole difference between the page asked for and the next one.
     */
    beforeOpening: place.opensMarkerId !== null,
    /**
     * **It names the page**, which is the whole use of saying it: *one page
     * earlier* is arithmetic a writer has to do while looking at a rail that
     * has already done it, and beside `blankOffer`'s own sentence about the
     * same leaf the two read as one fact said twice.
     */
    /**
     * **And where it moves the opening, said before the press** (§9ae, from
     * Ken: *when I go to add a picture to that page, there needs to be some
     * kind of warning or ask if you want to make this a chapter page… it adds
     * the picture in the right place, but moves that text to the next page*).
     *
     * The act is right and §9p settled it: a picture that is a page of its own
     * stands **in front of** the opening, which is where an illustration
     * facing a chapter belongs. What was missing is that the room said so
     * only in the `?` — so the one consequence a writer cares about arrived
     * after the press, and the other act (art **on** the opening, which moves
     * nothing) was a button away with nothing joining the two.
     *
     * The two cases cannot both hold: where a leaf already stands in front,
     * the picture fills it and the opening does not move at all, which is why
     * this is one note with two readings rather than two notes that would one
     * day both be true.
     */
    /**
     * **And where this page opens in the middle of a paragraph** (§9af). A
     * third reading of the same note, and the three cannot overlap: a blank
     * leaf in front and a chapter opening here both break the flow, so
     * neither page can be carrying the tail of anything.
     */
    /**
     * **And the rule this page is held blank by** (§9al), which comes
     * **first**: a leaf the book is keeping empty is the one fact a writer
     * standing on it needs, and it cannot overlap the other three — a page
     * held blank carries no chapter opening, no half paragraph, and where it
     * follows another blank it is that one's own reason rather than the
     * cutter's gap.
     */
    note:
      freedNote ??
      (leaf
        ? tx('A picture of its own will stand on page {page}: the leaf in front of this page is empty, and it fills that rather than adding one.', { page: leaf.counted })
        : place.opensMarkerId !== null && place.standsBefore === null
          ? tx('A picture of its own goes in front of the opening that stands here, so the opening moves on a page. Setting this page’s own art instead puts the picture on the opening, and nothing moves.')
          : began
            ? tx('This page is the middle of one paragraph, which begins on page {page}. A picture cut into the text stands in front of a paragraph rather than inside one, so a box asked for here will stand on page {page}; a picture of its own still stands on this page.', { page: began })
            : null),
    newPageBefore: null,
    frees,
    refusal: null,
  };
};

/**
 * Put a blank leaf in, or take it away. **One act for all three**, because
 * which of them an id names is a fact the caller should not have to carry:
 * the ids are distinct, so the act reads which it is and nothing on a screen
 * holds a second answer.
 */
export const setBlankPage = (file: ProjectFile, id: string, blank: boolean): ProjectFile =>
  // **One is a sheet** (§9ad, §9ae): the switch means *a blank page*, and a
  // blank page is two sides of paper. The count is in pages since the shift
  // (§9ae), so the act that still speaks in whole pages says how many that is
  // rather than leaving `1` to mean a half of one.
  setBlankPages(file, id, blank ? SHEET : 0);

/**
 * **How many leaves stand there, said in one act** (§9ac, from Ken: *you
 * should be able to just put as many pages in between as you want*).
 *
 * The caller says the number it wants rather than *one more* or *one fewer*,
 * which is what lets the ceiling and the floor live here: a screen that
 * incremented would have to know both, and the two screens that reach the
 * field would then hold two answers. `leavesBefore` clamps, so asking for
 * thirteen gives twelve and asking for less than none gives none.
 */
export const setBlankPages = (file: ProjectFile, id: string, count: number): ProjectFile => {
  const want = pagesBefore(count);
  // **The end of the book is a record too** (§9ao), read first so no id a
  // document happens to carry can shadow it.
  if (id === BOOK_END) return setBookSettings(file, { blankAtEnd: want });
  if (file.beats.some((beat) => beat.manuscript.elements.some((element) => (element.id as string) === id))) {
    return setBlanksBefore(file, id, want);
  }
  if (partsOf(file).some((part) => part.id === id)) return setPartBlank(file, id, 'before', want);
  if (file.markers.some((marker) => (marker.id as string) === id)) return setChapterBlank(file, id, 'before', want);
  return file;
};

/**
 * **Move one of the writer's own blank pages to another page** (§9an, from
 * Ken: *in the right menu outliner, I should be able to grab that blank page
 * and just move it down below page 174. That would solve a lot of problems.
 * Just be able to shift pages and then it'll renumber*).
 *
 * It is **one page off one record and onto another**, which is the whole act:
 * a page is not a record, so there is nothing about page 174 to change — what
 * moves is which piece of the writing the leaf stands in front of, and the
 * numbering follows as it always has. That is also why only the writer's own
 * leaves move: the cutter's are a consequence of a rule and a drag could only
 * disagree with it.
 *
 * It refuses the same things the drop target does, so a caller cannot get past
 * the reading by not reading it (`trackRemoval`'s shape).
 */
export const moveBlankPage = (file: ProjectFile, from: string, to: string): ProjectFile => {
  if (from === to) return file;
  const standing = blankPagesAt(file, from);
  const landing = blankPagesAt(file, to);
  if (standing < 1 || landing >= MAX_BLANK_PAGES) return file;
  return setBlankPages(setBlankPages(file, from, standing - 1), to, landing + 1);
};

/** How many leaves stand before whatever this id names (§9ac), or after the
 * last page of the book where it names the book itself (§9ao). */
export const blankPagesAt = (file: ProjectFile, id: string): number => {
  if (id === BOOK_END) return pagesBefore(bookSettingsOf(file).blankAtEnd);
  for (const beat of file.beats) {
    const element = beat.manuscript.elements.find((one) => (one.id as string) === id);
    if (element) return blanksBefore(element);
  }
  const part = partsOf(file).find((one) => one.id === id);
  if (part) return pagesBefore(part.blankBefore);
  const marker = file.markers.find((one) => (one.id as string) === id);
  if (marker) return pagesBefore(chapterPageSchema.parse(marker.page ?? {}).blankBefore);
  return 0;
};

/**
 * **The leaf the picture stands on, taken** (§9ap, from Ken: *if I add a blank
 * page, I can do nothing with it*).
 *
 * `takesLeaf` says *which* record and this is what both screens then do with
 * it. Until now they took **two** pages and left the picture's own back blank,
 * which is §9ad's answer — *a leaf is two pages, so one goes and the picture
 * stands where its front was* — left standing after §9an settled that **the
 * unit is a page**. Two things went wrong with it, both measured in the real
 * room. The Add menu has put one page in at a time since §9an, so on the
 * commonest shape one page stands, `standing - SHEET` is negative, the clamp
 * keeps the leaf and the picture lands on the **next** page: *12 Blank · 13
 * Illustration · 14 Blank*, with the book two pages longer. And asking for the
 * picture's own back blank forces it onto a **recto** (§9j), so where the
 * leaf's front is a verso the picture slips a page even when the arithmetic is
 * right — which is §9al's own finding said at the other end of the book.
 *
 * So the rule is the unit again: **a picture is a page, and it takes the one
 * page it stands on.** Measured on both shapes and both parities, the art
 * lands on the page that was pointed at and the book is exactly as long as it
 * was. §9ad's *a separating sheet with art on it* is better served by it than
 * by the switch: the blank behind the art is the writer's own second page,
 * with its own × in the rail, rather than a field on the figure.
 */
export const takePictureLeaf = (file: ProjectFile, leafId: string): ProjectFile =>
  setBlankPages(file, leafId, blankPagesAt(file, leafId) - 1);

/**
 * **What designing a blank page would do** (§19, from Ken: *on blank pages, I
 * want this level of styling to where you can add a graphic at the top, you
 * can add text in it, you can add a graphic at the bottom… you're able to put
 * the text and everything in the dialog box*).
 *
 * `trackRemoval`'s shape: a sentence a writer can act on, or a refusal that
 * says why, answered **before the act can be asked for** — and `designPage`
 * refuses the same things again, so a caller cannot get past the reading by
 * not reading it.
 */
export interface DesignOffer {
  /**
   * The writer's **own** leaf this would take, or null where a rule of the
   * book's holds the page instead — which is then what `frees` turns off.
   */
  leafId: string | null;
  /** Which of that record's leaves, counted from nought (§19a). */
  leafAt: number;
  /**
   * The record the page stands in front of, which is where the designed page
   * is anchored. Null is the only thing that refuses: a page is not a record,
   * so with nothing of the book after it there is nowhere for one to stand.
   */
  beforeId: string | null;
  /**
   * The rule holding this page blank, turned off as the page is made (§9al) —
   * `back` the switch on the page in front, `sheet` the separation between two
   * whole works, `ending` the one after the last. The **recto gap is not
   * among them**: nothing is turned off there, the page simply standing in it
   * (§9ac), which is why the book does not grow by it.
   */
  frees: FreedBlank | null;
  /** What a press would do, in the writer's own words. */
  note: string;
  refusal: string | null;
}

/**
 * **Every blank page is a page you can design** (from Ken: *any blank page, I
 * should be able to design the page. I didn't even get to look at that
 * function. And now I can't find it*).
 *
 * §19 offered this on the writer's **own** leaf alone, and reading it back
 * against the real book is what showed how narrow that is: a writer who asks
 * for one blank page in front of a page the book holds on a right-hand side
 * gets **two** — theirs and the one the cutter then has to leave — measured on
 * a collection as *v ✓ design · vi ✗ the book leaves this page blank*. Two
 * pages side by side, identical to look at, and only the first with an act on
 * it; and the refusal drew **nothing at all**, so the function a writer had
 * just seen was simply not there any more. That is Ken's report word for word.
 *
 * So §9al's rule arrives in one more control: **where a rule holds the page,
 * the act frees the rule.** What each costs is measured and said before the
 * press, because the four differ:
 *
 * - the writer's own leaf becomes the page, as it always did;
 * - the **recto gap** is stood in rather than freed — a designed page is a
 *   block that takes the next page, and the verso in front of an opening is
 *   exactly that page, so the book is the length it was (§9ac's *the first
 *   blank asked for in that gap takes its place and becomes the writer's*,
 *   said of a page rather than of a leaf);
 * - a **back** is printed on: the switch goes, the leaf keeps its place and
 *   its side of the paper, and nothing else moves;
 * - a **separating sheet** is taken away and the page stands in its place,
 *   facing the work that follows — two pages out and one back in, which is
 *   what §9al measured for a picture and is the same arithmetic here.
 */
export const designOffer = (
  place: PagePlace,
  rows: readonly BookPageRow[],
  sheet: number,
  /** What the book holds, in the format's own plural (addendum 22 §9). */
  divisions = N_('works'),
): DesignOffer => {
  const page = rows.find((one) => one.sheet === sheet);
  const none = (refusal: string): DesignOffer => ({ leafId: null, leafAt: 0, beforeId: null, frees: null, note: '', refusal });
  if (!page) return none(tx('The book is still being set.'));
  if (!page.blank) return none(tx('There is writing on this page already.'));
  /**
   * **Which record carries the rule** — `blankHold`, the one place that knows,
   * so this and the page's × cannot reach different ones (§9al).
   */
  const hold = blankHold(rows, sheet);
  const frees = freedBlank(hold);
  if (hold && (hold.frees === 'back' || hold.frees === 'sheet') && !frees) {
    return none(tx('Nothing on the page in front of this one says why it is kept empty, so there is no rule here to free.'));
  }
  /**
   * **Where the page stands**, which `blankSpot` has answered since §9r: the
   * writer's own leaf names its record, and a leaf the book left answers with
   * the record the page after it hangs on, `pagePlace`'s own walk forward
   * (§9aa). One reading, so a designed page and a blank leaf asked for on the
   * same page cannot land in different places.
   */
  /**
   * **And in the front and back matter the answer is the next part** (§9ab).
   * `pagePlace`'s walk forward stops at a part without answering with it,
   * because a part's *picture* is its own art or an inset in its words — so a
   * leaf there answers with a position and no record, and `blankSpot` has
   * nothing to give. A page of the writer's own has no such trouble: it
   * **stands in front of that part**, which is the same reading
   * `pictureOffer` makes for its page of art.
   */
  const ahead = rows.find((one) => one.sheet > sheet && one.partId !== null);
  const beforeId = blankSpot(place, page) ?? ahead?.partId ?? null;
  if (!beforeId) return none(tx('Nothing of the book stands after this page for a page of your own to go in front of.'));
  /**
   * **After the writer's own leaves on that record** (§19a). A gap the cutter
   * left falls immediately before the opening, so it stands after any leaf the
   * writer put in front of it; anchoring at nought would have put the designed
   * page in front of their own blank pages.
   */
  const leafAt = page.blankFor ? page.blankAt ?? 0 : rows.filter((one) => one.blankFor === beforeId).length;
  return {
    leafId: page.blankFor,
    leafAt,
    beforeId,
    frees,
    /**
     * **What it does, and no number** — §9al's own rule, learned here by
     * driving it: the leaf becomes this page, which costs nothing by itself,
     * and what the book then does depends on the parity and on whether the
     * page after it opens on a right-hand page. A sentence promising *the
     * book stays the length it is* was measured taking a 14-page book to 16.
     */
    /**
     * **And it says what the page becomes, not only what it costs** (§9ar).
     *
     * Driving the real room is what caught it: on a leaf the **cutter** left —
     * which is nearly every blank page in a book — the note was
     * `sayBlankFreed`'s alone, which is one sentence about *the page* and
     * says what happens to the book. True, and the word **picture** then
     * appeared nowhere at all on the one panel a writer opens in order to put
     * a picture on the page, which is this whole run of reports in miniature:
     * the act was there, the sentence was true, and it answered a question
     * nobody was asking.
     *
     * The writer's own leaf had always said it. Now both do, in the same
     * words, one copy — what it costs first where there is a cost, then what
     * it becomes.
     */
    note: page.blankFor
      ? tx('This blank page becomes a page you set yourself — a picture, a few words, or both.')
      : `${sayBlankFreed(hold, divisions)} ${tx('It becomes a page you set yourself — a picture, a few words, or both.')}`,
    refusal: null,
  };
};

/**
 * **Design this page.** The leaf becomes a page of the writer's own, standing
 * where it stood — and where a rule of the book's was holding it empty, that
 * rule goes with the press (§9al).
 *
 * It is `takePictureLeaf`'s rule said of words rather than of a picture: a
 * page is a page, so the leaf goes and the designed page takes its place,
 * which is why the book does not grow by it. And it is a **part**, which is
 * what gives it a template, a drop, a rule, an alignment, a face and its own
 * words without one of them being written a second time (§19).
 *
 * It **refuses the same things again** and frees the rule itself, so a caller
 * cannot get past the reading by not reading it — `trackRemoval`'s shape.
 */
export const designPage = (
  file: ProjectFile,
  place: PagePlace,
  rows: readonly BookPageRow[],
  sheet: number,
  divisions = N_('works'),
): { file: ProjectFile; partId: string | null; refusal: string | null } => {
  const offer = designOffer(place, rows, sheet, divisions);
  if (offer.refusal || !offer.beforeId) return { file, partId: null, refusal: offer.refusal };
  let next = file;
  if (offer.frees?.rule === 'back' && offer.frees.id) next = setBackBlank(next, offer.frees.id, false);
  // **For this work and never for every one of them at once** (addendum 22
  // §9): `null` is *use the book's*, which is the separation switched on.
  if (offer.frees?.rule === 'sheet' && offer.frees.id) next = setSheetBefore(next, offer.frees.id, false);
  if (offer.frees?.rule === 'ending') next = setSheetAfter(next, false);
  if (offer.leafId) next = takePictureLeaf(next, offer.leafId);
  // **Where the leaf stood**, which is the whole of §19a: the record may
  // carry several and a page made from the second of them stands second.
  const made = addPart(next, 'leaf', { beforeId: offer.beforeId, afterLeaves: offer.leafAt });
  return { file: made.file, partId: made.partId, refusal: null };
};

/**
 * **A blank leaf before a part's page, or behind it** (§9r): the same act as
 * the manuscript's, said of the front and back matter, where *wherever you
 * want* had no answer at all.
 */
export const setPartBlank = (
  file: ProjectFile,
  partId: string,
  where: 'before' | 'back',
  // A count in front (§9ac) and a switch behind: there is one back to a leaf.
  blank: boolean | number,
): ProjectFile =>
  updatePart(
    file,
    partId,
    where === 'before' ? { blankBefore: pagesBefore(blank) } : { backBlank: pagesBefore(blank) > 0 },
  );

/**
 * **A blank leaf before a chapter opens, or on the back of its page** (§9r).
 *
 * On the chapter rather than on its first element, because a chapter opening
 * is emitted by the unit: hung on the element it lands between the numeral
 * and the words, which is §9p's fault exactly.
 */
export const setChapterBlank = (
  file: ProjectFile,
  markerId: string,
  where: 'before' | 'back',
  // A count in front (§9ac) and a switch behind: there is one back to a leaf.
  blank: boolean | number,
): ProjectFile => ({
  ...file,
  markers: file.markers.map((marker) => {
    if ((marker.id as string) !== markerId) return marker;
    const page = chapterPageSchema.parse(marker.page ?? {});
    return {
      ...marker,
      page:
        where === 'before'
          ? { ...page, blankBefore: pagesBefore(blank) }
          : { ...page, backBlank: pagesBefore(blank) > 0 },
    };
  }),
});

/**
 * **Whether this chapter opens on a right-hand page** (§9x), or back to the
 * book's answer. It is the act behind the × on the empty leaf the recto rule
 * leaves in front of a chapter: the leaf is not the thing to remove, the rule
 * that made it is.
 */
export const setChapterRecto = (file: ProjectFile, markerId: string, recto: boolean | null): ProjectFile => ({
  ...file,
  markers: file.markers.map((marker) => {
    if ((marker.id as string) !== markerId) return marker;
    const page = chapterPageSchema.parse(marker.page ?? {});
    return { ...marker, page: { ...page, opensRecto: recto } };
  }),
});

/**
 * **Whether a blank sheet stands in front of this whole work** (addendum 22
 * §9), or back to the book's answer. `setChapterRecto`'s twin, and it is the
 * act behind the × on either of that sheet's two pages: the pages are not the
 * thing to remove, the separation that made them is — and it is removed for
 * **this** work, never for every one of them at once.
 */
export const setSheetBefore = (file: ProjectFile, markerId: string, sheet: boolean | null): ProjectFile => ({
  ...file,
  markers: file.markers.map((marker) => {
    if ((marker.id as string) !== markerId) return marker;
    const page = chapterPageSchema.parse(marker.page ?? {});
    return { ...marker, page: { ...page, sheetBefore: sheet } };
  }),
});

/**
 * **Whether a blank sheet ends the story** (§9ao): the same separation said of
 * the other end, and the act behind the × on either of its two pages.
 *
 * It is the **book's** rather than a work's, which is the one place this
 * parts from `setSheetBefore`: which work is last changes the day another is
 * imported, so a sheet set on *that* work would become a sheet between two
 * works and duplicate the one already there.
 */
export const setSheetAfter = (file: ProjectFile, sheet: boolean): ProjectFile =>
  setBookSettings(file, { sheetAfterWorks: sheet });

/**
 * Ask for that leaf, or stop asking. Only what differs from the default is
 * stored.
 *
 * **One act for all three, like `setBlankPage`** (§17e). It read the
 * manuscript and nothing else, which was the whole of what §9i needed — a
 * picture's back — and then §17d gave a **part** the same switch and §9r gave
 * a **chapter page** one, so the act had three callers and could answer for
 * one. The cost showed where the room reaches the field from a page rather
 * than from a record: the leaf behind the title page had no × on it, and the
 * sentence beside it named the recto rule, which is the reason for a different
 * leaf two pages away. Which collection an id is in is a fact the caller
 * should not have to carry, and that is this function's twin's own argument.
 */
export const setBackBlank = (file: ProjectFile, id: string, blank: boolean): ProjectFile => {
  if (partsOf(file).some((part) => part.id === id)) return setPartBlank(file, id, 'back', blank);
  if (file.markers.some((marker) => (marker.id as string) === id)) return setChapterBlank(file, id, 'back', blank);
  return setElementBackBlank(file, id, blank);
};

const setElementBackBlank = (file: ProjectFile, elementId: string, blank: boolean): ProjectFile => ({
  ...file,
  beats: file.beats.map((beat) => ({
    ...beat,
    manuscript: {
      ...beat.manuscript,
      elements: beat.manuscript.elements.map((element) => {
        if ((element.id as string) !== elementId) return element;
        const attributes = { ...element.attributes };
        if (blank) attributes.bookBackBlank = true;
        else delete attributes.bookBackBlank;
        return { ...element, attributes };
      }),
    },
  })),
});

/**
 * **Which opening a page-figure stands in front of** (§9w). Written only where
 * the writer pointed at a division's own opening page, and cleared otherwise,
 * so the figure never carries a stale answer about a page it has left.
 */
export const setBeforeOpening = (file: ProjectFile, elementId: string, before: boolean): ProjectFile => ({
  ...file,
  beats: file.beats.map((beat) => ({
    ...beat,
    manuscript: {
      ...beat.manuscript,
      elements: beat.manuscript.elements.map((element) => {
        if ((element.id as string) !== elementId) return element;
        const attributes = { ...element.attributes };
        if (before) attributes.bookBeforeOpening = true;
        else delete attributes.bookBeforeOpening;
        return { ...element, attributes };
      }),
    },
  })),
});

export const figurePlacement = (element: ManuscriptElement): BookFigurePlacement => {
  const place = element.attributes.bookPlace;
  const span = element.attributes.bookSpan;
  const side = element.attributes.bookSide;
  const standoff = element.attributes.bookStandoff;
  const chosen: FigurePlace =
    place === 'left' || place === 'right' || place === 'page' || place === 'free' ? place : 'measure';
  // A free graphic's width is a share of the **page** and may be anything
  // from an ornament to the whole sheet, so it is not held to an inset's
  // band — the two are different measurements of different things.
  //
  // **And one across the measure is the measure wide until it is narrowed**
  // (§9ak): its own band, whose default is 1, so a figure carrying no width
  // reads exactly as it did before there was anything to read.
  const band = chosen === 'free' ? FREE_SPAN : chosen === 'measure' ? MEASURE_SPAN : INSET_SPAN;
  const fraction = typeof span === 'number' && Number.isFinite(span) ? Math.min(band.max, Math.max(band.min, span)) : band.default;
  const place01 = (value: unknown, fallback: number): number =>
    typeof value === 'number' && Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : fallback;
  return {
    place: chosen,
    span: fraction,
    side: side === 'verso' || side === 'recto' ? side : 'either',
    standoff:
      typeof standoff === 'number' && Number.isFinite(standoff)
        ? Math.min(INSET_STANDOFF.max, Math.max(INSET_STANDOFF.min, standoff))
        : INSET_STANDOFF.default,
    boxHeight: place01(element.attributes.bookBoxHeight, 0),
    x: place01(element.attributes.bookX, 0.1),
    y: place01(element.attributes.bookY, 0.1),
  };
};

/** A figure in the book, for the rail: where it is and what it shows. */
export interface BookFigure {
  elementId: string;
  beatId: string;
  caption: string;
  assetId: string | null;
  assetName: string;
  placement: BookFigurePlacement;
  chapterTitle: string;
  /**
   * The chapter it falls in, so the rail can sit it under the chapter it is
   * in rather than walking the manuscript a second time to find out. Null
   * before the first chapter, where it belongs to none.
   */
  markerId: string | null;
  /**
   * The section it stands in (§9l). On a collection a story's sections are its
   * chapters, so the marker alone puts every picture in the story at the end
   * of it rather than under the numeral it actually falls in.
   */
  unitId: string | null;
  /** Marked decorative for the eBook (addendum 23 §11). */
  decorative: boolean;
  /** The leaf behind it left blank (§9i). Meaningless off a picture page. */
  backBlank: boolean;
}

export const bookFigures = (file: ProjectFile): BookFigure[] => {
  const names = new Map(file.assets.map((asset) => [asset.id as string, asset.name]));
  const divisions = new Map<string, PlacedMarker>(contentsDivisions(file).map((placed) => [placed.marker.unitId as string, placed]));
  const out: BookFigure[] = [];
  let chapterTitle = bookNames(file).title;
  let markerId: string | null = null;
  for (const unit of unitsInStoryOrder(file)) {
    if (!unit.inScript) continue;
    const placed = divisions.get(unit.id as string);
    if (placed) {
      chapterTitle = placed.marker.title.trim() || placed.label || chapterTitle;
      markerId = placed.marker.id as string;
    }
    for (const beat of beatsInScript(file, unit.id)) {
      for (const element of beat.manuscript.elements) {
        if (element.type !== 'figure') continue;
        const assetId = typeof element.attributes.assetId === 'string' ? element.attributes.assetId : null;
        out.push({
          elementId: element.id as string,
          beatId: beat.id as string,
          caption: element.text,
          assetId,
          assetName: (assetId && names.get(assetId)) || '',
          placement: figurePlacement(element),
          chapterTitle,
          markerId,
          unitId: unit.id as string,
          decorative: element.attributes.decorative === true,
          backBlank: backBlank(element),
        });
      }
    }
  }
  return out;
};

/**
 * Say whether a figure is decorative (addendum 23 §11): an ornament a
 * reader who cannot see it loses nothing by. On the element's attributes,
 * like its placement; off means the picture needs a description, which is
 * the default because a picture nobody has looked at is not known to be
 * decoration.
 */
export const markFigureDecorative = (file: ProjectFile, elementId: string, decorative: boolean): ProjectFile => ({
  ...file,
  beats: file.beats.map((beat) =>
    beat.manuscript.elements.some((element) => element.id === elementId)
      ? {
          ...beat,
          manuscript: {
            ...beat.manuscript,
            elements: beat.manuscript.elements.map((element) => {
              if (element.id !== elementId) return element;
              const { decorative: _was, ...rest } = element.attributes;
              return { ...element, attributes: decorative ? { ...rest, decorative: true } : rest };
            }),
          },
        }
      : beat,
  ),
});

/**
 * Place a figure in the book. Written on the element's attributes, which
 * the manuscript carries and never reads; *across the measure* clears them,
 * so an unplaced figure and one put back read the same.
 */
/** What a caller must say to place a figure: where, and anything else it is changing. */
export type FigurePlacementInput = Pick<BookFigurePlacement, 'place'> & Partial<BookFigurePlacement>;

export const placeBookFigure = (file: ProjectFile, elementId: string, placement: FigurePlacementInput): ProjectFile => ({
  ...file,
  beats: file.beats.map((beat) =>
    beat.manuscript.elements.some((element) => element.id === elementId)
      ? {
          ...beat,
          manuscript: {
            ...beat.manuscript,
            elements: beat.manuscript.elements.map((element) => {
              if (element.id !== elementId) return element;
              // The back leaf goes with the page: a picture cut into the text
              // has no back page to leave, so an answer left behind on it
              // would come back the next time it was made a page again.
              const {
                bookPlace: _place,
                bookSpan: _span,
                bookSide: _side,
                bookStandoff: _off,
                bookBackBlank: _back,
                bookBeforeOpening: _opening,
                bookX: _x,
                bookY: _y,
                ...rest
              } = element.attributes;
              // **The drawn height is not stripped** (§9z): it is the size
              // the box was dragged to rather than anything about the
              // arrangement, so it survives being made an inset and made a
              // measure figure again, and only a picture overrides it.
              const tall = placement.boxHeight ?? figurePlacement(element).boxHeight;
              if (tall > 0) rest.bookBoxHeight = tall;
              else delete rest.bookBoxHeight;
              if (placement.place === 'measure') {
                /**
                 * **A picture across the measure keeps its width** (§9ak).
                 * It carried none, so a corner dragged on one in the white
                 * under a page's last line had nowhere to be written down —
                 * and `MEASURE_SPAN`'s default being the whole measure,
                 * **only a narrowed one is written**, which is what leaves
                 * every figure made before this byte for byte as it was.
                 */
                const held = figurePlacement(element);
                // **A width is carried only from a figure that was already
                // across the measure.** An inset's span is a share of the
                // measure measured against a different rule — half of it at
                // most — so reading one here would make a picture lifted out
                // of the text 40% wide, which is a size nobody chose.
                const was = held.place === 'measure' ? held.span : MEASURE_SPAN.default;
                const wide = Math.min(MEASURE_SPAN.max, Math.max(MEASURE_SPAN.min, placement.span ?? was));
                if (wide < MEASURE_SPAN.max) rest.bookSpan = wide;
                return { ...element, attributes: rest };
              }
              const attributes: Record<string, string | number | boolean> = { ...rest, bookPlace: placement.place };
              if (placement.place === 'page') {
                // A page needs no width and no standoff: it is the page.
                if (placement.side && placement.side !== 'either') attributes.bookSide = placement.side;
                if (element.attributes.bookBackBlank === true) attributes.bookBackBlank = true;
                // **Which opening it stands in front of goes with the page**
                // (§9w), for the back leaf's own reason: a picture cut into
                // the text is not in front of anything, so an answer left on
                // it would come back the next time it was made a page.
                if (element.attributes.bookBeforeOpening === true) attributes.bookBeforeOpening = true;
              } else if (placement.place === 'free') {
                // Where it stands and how wide, and nothing else: a free
                // graphic is out of the text's way, so it has no side to
                // take and no standoff to keep (§8c).
                const held = figurePlacement(element);
                attributes.bookSpan = Math.min(FREE_SPAN.max, Math.max(FREE_SPAN.min, placement.span ?? held.span));
                attributes.bookX = Math.min(1, Math.max(0, placement.x ?? held.x));
                attributes.bookY = Math.min(1, Math.max(0, placement.y ?? held.y));
              } else {
                /**
                 * **A placement says what it changes** (§9af, from Ken: *it
                 * doesn't allow me to move the box anywhere… and it pops the
                 * box on the wrong page at the wrong size*).
                 *
                 * These two read `INSET_SPAN.default` and
                 * `INSET_STANDOFF.default` where the line above reads the
                 * element's own — and the slide passes a placement carrying
                 * nothing but `place`, so **every slide rewrote the drawn
                 * width as 40% of the measure** and the border with it. A box
                 * dragged down the page came back narrower than it was
                 * dropped, which is the `1.67 × 3.21 in · 40% of the measure`
                 * in Ken's own screenshot: 40% is not a width anybody chose,
                 * it is this constant.
                 *
                 * The argument is `boxHeight`'s, two lines up, and the `free`
                 * branch's: a default is the answer for a figure that has
                 * never been given one, never for a caller that did not
                 * mention the field.
                 */
                const held = figurePlacement(element);
                attributes.bookSpan = Math.min(INSET_SPAN.max, Math.max(INSET_SPAN.min, placement.span ?? held.span));
                const standoff = Math.min(INSET_STANDOFF.max, Math.max(INSET_STANDOFF.min, placement.standoff ?? held.standoff));
                // Only what differs from the default is written down, so a
                // document says what the writer chose and nothing else.
                if (standoff !== INSET_STANDOFF.default) attributes.bookStandoff = standoff;
              }
              return { ...element, attributes };
            }),
          },
        }
      : beat,
  ),
});

/**
 * **A corner dragged on a picture** (§9ak, from Ken: *you can resize it with
 * the corner pins, but it stays proportional to its original dimensions*).
 *
 * The one act the handle's corners run, because it carries the one rule that
 * tells this gesture from drawing a box: **the width is the writer's and the
 * height is the picture's**. Which made the drawn height a problem the moment
 * §9aj taught the cutter to keep it — a box drawn in the white under a
 * paragraph and then filled still measured as that box, so the corner moved
 * one edge of a shape the picture then sat letterboxed inside, which is the
 * *errors* his message names. A corner drag **mentions the size**, so the
 * drawn height goes: `boxHeight`'s own argument, that a stored answer is for
 * a figure nobody has given one and never for a caller who has just said
 * otherwise.
 *
 * An **empty** box has no proportions to keep, so there the dragged height is
 * the answer and is written down — which is §9af's finding unchanged, and the
 * only kind of figure a corner ever gave a height to.
 */
export const sizeBookFigure = (
  file: ProjectFile,
  elementId: string,
  /** The new width, as a share of whatever this kind of figure measures against. */
  span: number,
  /** The dragged height as a share of the measure, for a box with no picture in it. */
  boxHeight = 0,
): ProjectFile => {
  const element = file.beats
    .flatMap((beat) => beat.manuscript.elements)
    .find((one) => (one.id as string) === elementId);
  if (!element) return file;
  const held = figurePlacement(element);
  const empty = typeof element.attributes.assetId !== 'string';
  return placeBookFigure(file, elementId, {
    ...held,
    span,
    boxHeight: empty && boxHeight > 0 ? boxHeight : 0,
  });
};

/**
 * What a page on the spread stands on (§9a, from Ken: *you select a page in
 * the layout view and then add picture… and it scoots all the text down*).
 *
 * A page is not a record — it is where the laying happened to cut — so a
 * press on one is answered by reading what is *on* it: the first block, and
 * through it the part or the manuscript element the page begins with. A
 * picture put in before that element makes the page start with the picture
 * and pushes everything after it down, which is the whole of what Ken asked
 * for and needs nothing stored about pages at all.
 */
export interface PagePlace {
  /** The manuscript element the page opens with, where it is in the story. */
  elementId: string | null;
  /**
   * **The last thing the book has, for a page that stands after all of it**
   * (§9ap, from Ken on the final blank page of a book with no back matter:
   * *if I add a blank page, I can do nothing with it… I need to add the final
   * picture on page 173*).
   *
   * Every other field here reads **forwards** — what this page, or the page
   * it stands in front of, begins with — which is the one direction with
   * nothing to offer past the last page of the book. So this is the walk
   * backwards, and it is filled **only** where nothing of the book stands on
   * this page and nothing of it follows: the last manuscript element, or null
   * where what ends the book is a page of the book rather than the story.
   *
   * It is read from the **blocks** rather than from a page's elements because
   * a page's own list holds what stands *whole* on it, and the last paragraph
   * of a book very often begins on the page before — measured, a book whose
   * final page is one paragraph's tail answered with the second-to-last
   * element, so the picture went in one paragraph early.
   */
  lastElementId?: string | null;
  /** The part the page belongs to, where it is in the front or back matter. */
  partId: string | null;
  /** The chapter in force on it. */
  markerId: string | null;
  /** The chapter whose opening stands **on** this page, where one does (§9r). */
  opensMarkerId?: string | null;
  /**
   * **The section that opens on this page** (§9ac, from Ken: *then you can be
   * able to turn a blank page into a chapter page with a blank back or not*).
   *
   * A division begins where a section begins (§9ab), so the one thing that
   * could make a blank leaf into a chapter page is the section it stands in
   * front of — and the rail's own `opensUnitId` is a fact about the row, which
   * on a leaf is nothing at all. This is the same question asked of the place,
   * so §9aa's walk forward answers it and the act is offered on the leaf.
   */
  opensUnitId?: string | null;
  /**
   * Whether that opening **stands alone on its page**, so there is a back to
   * leave blank (§9r). Read from the laid page rather than from the block's
   * own `display` flag: a chapter page carrying nothing but its title stands
   * alone whether or not it was given a device, and Ken's stories are exactly
   * that shape — gating on the flag offered the control on none of them.
   */
  opensAlone?: boolean;
  /**
   * **The page this place was read off, where that is not this page** (§9aa,
   * from Ken: *I'm trying to put a picture on a page that is blank and there's
   * nothing I can do to edit it… every page should be editable*).
   *
   * A blank leaf carries nothing of the book, so for ten sections this
   * answered *nowhere* and every act built on it was absent — a picture, a
   * graphic, the route to the chapter's own page — on the one page in the book
   * a writer most often wants to use, and the one they deliberately put in.
   *
   * The sentence in this function's own doc finishes itself: a press on a page
   * is answered by reading what is **on** it, and where nothing is on it, by
   * reading what it stands **in front of**. The two are the same position — a
   * page of its own takes the next page there is, so the cutter fills an empty
   * leaf rather than adding one (§9w) — which is why what is asked for here
   * lands here, and why this is the existing rule applied one page along
   * rather than a second answer.
   *
   * Null wherever a page answers for itself, so a caller that must know what a
   * page **is** (rather than what may go on it) can tell them apart.
   */
  standsBefore?: number | null;
  /**
   * **The page the element at the head of this one begins on**, where that is
   * not this page (§9af, from Ken: *it pops the box on the wrong page… I was
   * trying on page 85. It ended up putting the box on page 84*).
   *
   * A page very often opens with the **tail of a paragraph that began on the
   * page before** — the cutter splits one wherever the page runs out — and
   * `elementId` is that paragraph. Everything built on this answer puts its
   * thing **in front of** the element: so a picture, or a blank sheet, asked
   * for at the head of such a page reaches back to where the paragraph
   * begins, which is a page the writer did not point at. Measured on a novel:
   * pressing *Put a blank sheet here…* on page 12 left the sheet where it was
   * asked for and took page 11 from 1,538 characters to 781, the rest of it
   * moving two pages on.
   *
   * It is **said rather than refused**, which is §9w's own answer to this
   * shape: a picture stands in front of a paragraph and never inside one, so
   * where this page opens in the middle of one there is no position on it to
   * be had and the honest thing is to name the page the act will really
   * reach. A box **drawn** over a paragraph that begins here is unaffected —
   * the drag names its own anchor — so the way to a picture on this page is
   * already on the screen.
   *
   * Null where the element begins on this page, which is every other page.
   */
  elementBegins?: number | null;
  /**
   * **The element whose own start is the top of this page** (§9af), which is
   * where a picture that is **a page of its own** goes in — `topElement` says
   * why the two are two positions rather than two answers. The same as
   * `elementId` on every page that does not open with somebody's half
   * paragraph, which is most of them.
   */
  topElementId?: string | null;
}

/**
 * What stands on one laid page: `pagePlace`'s answer for a page that has
 * something of the book on it, lifted out so the walk forward over a blank
 * leaf (§9aa) can ask the same question of the page ahead rather than keeping
 * a second, coarser copy of it.
 */
/**
 * **The element at the head of a page** (§9af, from Ken: *it pops the box on
 * the wrong page… I was trying on page 85. It ended up putting the box on
 * page 84*).
 *
 * Three rules, and the middle one is the fix. **Never a block that stands in
 * for a missing heading** (§9s): its id names the unit, so every act built on
 * this answer would look it up in the manuscript, find nothing and change
 * nothing — the first *real* element is the answer, and what is anchored to
 * it is emitted in front of the stand-in, so the whole opening moves on
 * together.
 *
 * **Never the tail of something that began on an earlier page.** `piece.from`
 * is the line of the block a piece starts at, so a piece with lines above it
 * is the **continuation** of a paragraph the cutter split — and everything
 * built on this answer puts its thing *in front of* the element, which for a
 * continuation is wherever that paragraph begins, a page or more back.
 * Measured on a novel before the fix: *Put a blank sheet here…* on page 12
 * took page 11 from 1,538 characters to 781, the rest of it moving two pages
 * on, and a picture asked for at the head of such a page landed on the page
 * before. **The head of a page is the first thing that begins on it**; a tail
 * is the head of nothing.
 *
 * **And where the page is nothing but a tail, that tail**, rather than
 * silence: a page carrying the middle of one long paragraph has no position
 * on it to be had, and answering *nowhere* would take every act off it, which
 * is §9aa's own fault. `elementBegins` names the page it reaches so the room
 * says so before the press.
 *
 * It is **one reading** because `bookPageRows` kept its own copy — *which is
 * `pagePlace`'s answer for one sheet*, said in that field's own doc while
 * answering differently (it skipped neither a stand-in nor a tail) — so a
 * row and a place disagreed about where a picture dropped on a page goes in.
 */
export const headElement = (page: BookPage, index: ReadonlyMap<string, BookBlock>): string | null => {
  let tail: string | null = null;
  for (const piece of page.pieces) {
    const block = index.get(piece.blockId);
    if (!block || !BODY_KINDS.has(block.kind) || block.standsIn) continue;
    if (piece.from === 0) return block.id;
    if (!tail) tail = block.id;
  }
  return tail;
};

/**
 * **The element whose own start is the top of this page** (§9af) — the first
 * body block on it, tail or not, which is what `headElement` answered before.
 *
 * It is kept because the two are **two positions and not two answers**, and
 * which one *here* means depends on what is going there:
 *
 * A picture cut into the text, and the writer's own blank sheet, **appear
 * where they are anchored**, so for them the head of the page is the first
 * thing that begins on it — anchored in front of a tail they reach back to
 * wherever that paragraph began.
 *
 * A picture that is **a page of its own** is *reached* rather than placed:
 * §9q made a plate wait for the next leaf while the text goes on filling the
 * page it was reached on, so it lands on the leaf **after** the break it
 * stands at. Anchored in front of a tail it is reached on the page before and
 * takes this one, with that page left exactly as full as it was — which is
 * why that is the right position for it and why the fix above would have put
 * every plate a page late. §9q's own suite is what caught it.
 */
export const topElement = (page: BookPage, index: ReadonlyMap<string, BookBlock>): string | null => {
  for (const piece of page.pieces) {
    const block = index.get(piece.blockId);
    if (block && BODY_KINDS.has(block.kind) && !block.standsIn) return block.id;
  }
  return null;
};

const onPage = (
  page: BookPage,
  index: Map<string, BookBlock>,
  blocks: readonly BookBlock[],
): Required<Pick<PagePlace, 'elementId' | 'topElementId' | 'partId' | 'opensMarkerId' | 'opensAlone' | 'opensUnitId'>> => {
  let elementId: string | null = headElement(page, index);
  let topElementId: string | null = topElement(page, index);
  let partId: string | null = null;
  for (const piece of page.pieces) {
    const block = index.get(piece.blockId);
    if (!block) continue;
    /**
     * **A blank leaf is not the part's own page** (§9aq, from Ken: *I didn't
     * even get to look at that function. And now I can't find it*).
     *
     * The blank block in front of a part carries that part's id, so the rail
     * can fold the row under it — and read here it answered *this page is the
     * contents page* about a page with nothing of the contents on it. The cost
     * was the whole of the second half of the report: `openPage` short-circuits
     * on this field, so a writer who double-clicked the blank page they had
     * just put in front of the contents page landed on the screen that sets
     * the **contents page**, where nothing says anything about their leaf —
     * and `pictureOffer` took the part's branch, so a picture asked for there
     * would have gone onto the page ahead.
     *
     * §9aa's own comment says this in so many words (*nor does a part answer:
     * a leaf in the front matter given one would put it on the page ahead
     * rather than on itself, which is the very fault this fixes*) and guarded
     * only the walk forward with it; the leaf carrying the part's id walked
     * straight past the guard.
     */
    if (block.kind === 'blank') continue;
    if (block.partId && !partId) partId = block.partId;
  }
  /**
   * **Which chapter opens *on* this page** (§9r), as against the chapter in
   * force, which every page inside one has. A blank leaf and a blank back are
   * the chapter page's own, so the room has to tell the page a chapter opens
   * on from the pages that merely follow it.
   */
  const opening = page.pieces
    .map((piece) => index.get(piece.blockId))
    .find((block) => block?.kind === 'chapter_opening');
  /**
   * **A page that only opens a chapter still has somewhere to put a picture**
   * (§9p, from Ken: *I tried to put a picture in chapter one and it didn't
   * even allow me to put a picture, it just did nothing*).
   *
   * A chapter opening is not a manuscript element, so a page carrying one and
   * nothing else answered *nowhere* — and the room greys its picture buttons
   * on exactly that answer, which is a control that does nothing for a reason
   * the writer cannot see. The chapter's **first element** is the answer, on
   * that page or on the next: putting a figure before it now puts it before
   * the opening, so the picture takes this page and the chapter opens after.
   */
  /**
   * **The section the page opens** (§9ac). `unitId` is on the first block of
   * each unit (§9b), which is what says a section opens here rather than
   * merely running through — and where the page carries a **chapter opening**
   * and nothing else, that block is on the page after it, so the opening's own
   * unit is read the way its first element is below. Without it a leaf in
   * front of a story's own page answered *no section*, which is the one page
   * a writer is most likely standing on when they want a story to begin
   * there.
   */
  let opensUnitId: string | null =
    page.pieces.map((piece) => index.get(piece.blockId)).find((one) => one?.unitId !== undefined)?.unitId ?? null;
  if ((!elementId || !opensUnitId) && opening) {
    const from = blocks.findIndex((block) => block.id === opening.id);
    // The first **real** element, for §9s's reason: a stand-in head names
    // the unit, so answering with one sends every act looking for an
    // element that is not there.
    const next = blocks.slice(from + 1).find((block) => BODY_KINDS.has(block.kind) && !block.standsIn);
    if (next && !elementId && !partId) elementId = next.id;
    // The chapter's first element is the top of this page too: a page that
    // opens a chapter cannot be carrying the tail of anything (§9af).
    if (next && !topElementId && !partId) topElementId = next.id;
    if (!opensUnitId) {
      opensUnitId = blocks.slice(from + 1).find((block) => block.unitId !== undefined)?.unitId ?? null;
    }
  }
  return {
    elementId,
    topElementId,
    partId,
    opensMarkerId: opening ? opening.id : null,
    opensAlone: opening !== undefined && page.pieces.length === 1,
    opensUnitId,
  };
};

export const pagePlace = (pages: readonly BookPage[], blocks: readonly BookBlock[], sheet: number): PagePlace => {
  const page = pages.find((one) => one.sheet === sheet);
  const index = new Map(blocks.map((block) => [block.id, block]));
  const place: PagePlace = {
    elementId: null,
    partId: null,
    markerId: null,
    lastElementId: null,
    opensMarkerId: null,
    opensUnitId: null,
    opensAlone: false,
    standsBefore: null,
    elementBegins: null,
    topElementId: null,
  };
  if (!page) return place;
  // The chapter in force is read from the last opening at or before the page,
  // so a page in the middle of a chapter still knows which chapter it is in.
  for (const block of blocks) {
    if (block.kind !== 'chapter_opening') continue;
    const at = pages.find((one) => one.pieces.some((piece) => piece.blockId === block.id));
    if (at && at.sheet <= sheet) place.markerId = block.id;
  }
  Object.assign(place, onPage(page, index, blocks));
  /**
   * **A blank leaf answers with the page it stands in front of** (§9aa).
   *
   * Three things are deliberately **not** carried over from that page. The
   * chapter does **not** open here, so `opensAlone` stays false and the back
   * of the chapter's own page is still set from that page rather than from
   * this leaf — two leaves a sheet apart being two different sides of paper.
   * Nor does a **part** answer: a part's picture is the part's own art or an
   * inset in its words, so a leaf in the front matter given one would put it
   * on the page ahead rather than on itself, which is the very fault this
   * fixes. `opensMarkerId` **is** carried, because §9t's hoist needs to know
   * the leaf stands in front of a division's whole opening rather than
   * between a collection's two — and `opensAlone` is what gates the controls
   * that would otherwise be fooled by it.
   */
  if (!place.elementId && !place.partId) {
    for (const after of pages) {
      if (after.sheet <= sheet) continue;
      const ahead = onPage(after, index, blocks);
      if (!ahead.elementId) {
        // A part ahead ends the walk rather than being skipped past: the leaf
        // stands in front of *that* page, and looking further would answer
        // with a page of the story on the other side of the front matter.
        if (ahead.partId) break;
        continue;
      }
      place.elementId = ahead.elementId;
      place.topElementId = ahead.topElementId;
      place.opensMarkerId = ahead.opensMarkerId;
      // **And the section that opens there** (§9ac): what makes a leaf into a
      // chapter page is a break started on the section it stands in front of,
      // and nothing on the leaf itself names one.
      place.opensUnitId = ahead.opensUnitId;
      place.standsBefore = after.sheet;
      break;
    }
  }
  /**
   * **And where nothing is ahead either, the last thing behind** (§9ap). A
   * page past the end of the book is the one place the forward walk can say
   * nothing, so this one goes the other way — and it stops at a **part**, for
   * the forward walk's own reason: what follows a page of the book is another
   * page of the book, which is `addPart`'s answer rather than a figure's.
   */
  if (!place.elementId && !place.partId) {
    for (let at = blocks.length - 1; at >= 0; at -= 1) {
      const block = blocks[at] as BookBlock;
      if (block.partId) break;
      if (!BODY_KINDS.has(block.kind) || block.standsIn) continue;
      place.lastElementId = block.id;
      break;
    }
  }
  /**
   * **Where that element begins** (§9af). A block's first page is the first
   * that carries a piece of it, so this is a reading of the pages already in
   * hand and nothing is stored; it is asked of the page the answer came off,
   * which on a leaf is the page ahead (§9aa).
   */
  if (place.elementId) {
    const on = place.standsBefore ?? sheet;
    const first = pages.find((one) => one.pieces.some((piece) => piece.blockId === place.elementId));
    place.elementBegins = first && first.sheet < on ? first.sheet : null;
  }
  return place;
};

/** The block kinds whose id is a manuscript element's. */
const BODY_KINDS = new Set<BlockKind>(['paragraph', 'heading', 'blockquote', 'scene_break', 'figure']);

/**
 * One page of the book, for the rail (§9h, from Ken: *you should be able to
 * drop down each chapter and see how many pages, so you can select an
 * individual page… and on that page you can see which one is art and which
 * one is not*).
 *
 * A page is still not a record — this is `pagePlace` said for every sheet at
 * once and with a word for what stands on it, so nothing is stored and a
 * chapter that grows a page grows a row with nothing run.
 */
export interface BookPageRow {
  sheet: number;
  /** The number it prints, roman or arabic, or empty where it prints none. */
  folio: string;
  /** What stands on it, in two or three words. Never a sentence. */
  says: string;
  /** The chapter in force, so the rail can sit it under one. */
  markerId: string | null;
  /**
   * The division in force one level down (§6b): a collection's chapter is a
   * **section**, so its pages are found by the unit rather than by a marker.
   * The rail folds a row on whichever of the two it stands for.
   */
  unitId: string | null;
  /**
   * The section that **opens** on this page, as against the one in force
   * (§9ab). `unitId` is carried forward so a page in the middle of a section
   * knows which it is in; starting a division needs the other question, a
   * marker sitting on a unit and so being placeable only where one begins.
   */
  opensUnitId: string | null;
  /** The part it belongs to, where it is front or back matter rather than story. */
  partId: string | null;
  /** The picture that **is** the page, where it is one — what the inspector edits. */
  figureId: string | null;
  /**
   * The manuscript element the page opens with (§9i): where a picture dropped
   * on this page goes in, which is `pagePlace`'s answer for one sheet.
   */
  elementId: string | null;
  /** Which page this is, printed or not (§9l): a picture page still counts. */
  counted: string;
  /**
   * Where this page is a blank leaf the *writer* put in (§9i): the element it
   * stands before, which is what taking it away again needs. Null on a leaf
   * the cutter left and on the back of a picture, neither being this page's
   * to remove.
   */
  blankFor: string | null;
  /** Which of that record's leaves this is, counted from nought (§19a). */
  blankAt: number | null;
  /**
   * Whether this blank page is the **back** of the leaf in front of it (§9w):
   * a picture page's, or a chapter page's. Said by the block rather than
   * guessed from what stands on the page before.
   */
  blankBack: boolean;
  /**
   * Where this blank page is one of the two the book leaves **between one
   * whole work and the next** (addendum 22 §9): the work it stands in front
   * of, which is what taking the separation away again needs. Said by the
   * block for `blankBack`'s reason — it falls exactly where the recto gap
   * falls, and the two mean different things to a reader.
   */
  blankBetween: string | null;
  /**
   * Whether this blank page is one of the two the book leaves **at the end of
   * the last whole work** (§9ao), between the story and the back matter. A
   * flag rather than an id for the block field's own reason: no work carries
   * it, the book does.
   */
  blankEnds: boolean;
  blank: boolean;
  /**
   * **The manuscript elements that stand whole on this page** (§9x): what a ×
   * on the page's row cuts, and what the sentence counts before the press.
   *
   * Only the blocks the cutter did **not** split, because a paragraph that
   * runs on to the next page is not this page's to take — *the words on this
   * page go* has to mean the words on this page.
   */
  elementIds: string[];
}

/**
 * **Whether this page is the part's own page** (§9aq), as against a blank leaf
 * standing in front of it.
 *
 * A row carries the part it falls under so the rail can fold it there, and
 * two screens read that as *this page is that part's page* — which sent a
 * writer who double-clicked their own blank page to the screen that sets the
 * contents page, and then, with that fixed in one of the two, to no screen at
 * all. One predicate, because *which screen does this page open* must have one
 * answer.
 */
export const partsOwnPage = (row: Pick<BookPageRow, 'partId' | 'blank'>): boolean => row.partId !== null && !row.blank;

export const bookPageRows = (
  pages: readonly BookPage[],
  blocks: readonly BookBlock[],
): BookPageRow[] => {
  const index = new Map(blocks.map((block) => [block.id, block]));
  let marker: string | null = null;
  let unit: string | null = null;
  return pages.map((page) => {
    const on = page.pieces.map((piece) => index.get(piece.blockId)).filter((block): block is BookBlock => block !== undefined);
    const opening = on.find((block) => block.kind === 'chapter_opening');
    // A new division ends the last one's run (§9j). Without this the unit in
    // force ran on past its own writing — the next story's opening page, and
    // the blank leaf before the back matter, were both credited to the last
    // section of the story before, so folding it open listed pages that were
    // not in it. The unit that opens on this page sets it again below.
    if (opening) {
      marker = opening.id;
      unit = null;
    }
    // `unitId` is on the first block of each unit (§9b), which is how a row
    // finds the page it opens on; read in order it is also what says which
    // division a page in the middle of one belongs to.
    const opened = on.find((block) => block.unitId !== undefined);
    if (opened) unit = opened.unitId ?? null;
    const part = on.find((block) => block.partId !== undefined);
    // A picture is a page of its own where its block takes the whole page,
    // which is the same `display` the print reads — not a second rule.
    const art = on.find((block) => block.kind === 'figure' && block.display);
    // The leaf asked for behind a picture (§9i). The cutter leaves a page
    // empty of its own accord too, and to a reader they are one thing: a
    // page with nothing on it. So the row says the same of both.
    const leaf = on.find((block) => block.kind === 'blank');
    const empty = page.blank || leaf !== undefined;
    // A chapter inside a story opens with its heading rather than with a
    // `chapter_opening` (addendum 22 §6), so without this every numeral's
    // page read *Text* and nothing on the rail said where a chapter began.
    const opensSection = on[0]?.kind === 'heading' && on[0]?.starts !== 'none';
    const says = empty
      ? 'Blank'
      : art
        ? 'Illustration'
        : opening || opensSection
          ? 'Chapter opens'
          : part
            ? 'Page'
            : 'Text';
    return {
      sheet: page.sheet,
      folio: page.folio,
      counted: page.counted,
      says,
      markerId: part ? null : marker,
      unitId: part ? null : unit,
      opensUnitId: part ? null : (opened?.unitId ?? null),
      partId: part?.partId ?? null,
      figureId: art?.id ?? null,
      // **`pagePlace`'s own answer, which this field's doc already claimed to
      // be** (§9af): it was the first body block on the page, stand-in or
      // tail, so a row and a place disagreed about where a picture dropped on
      // a page goes in.
      elementId: headElement(page, index),
      blankFor: leaf?.blankFor ?? null,
      blankAt: leaf?.blankAt ?? null,
      blankBack: leaf?.blankBack === true,
      blankBetween: leaf?.blankBetween ?? null,
      blankEnds: leaf?.blankEnds === true,
      blank: empty,
      elementIds: page.pieces
        .filter((piece) => piece.cut !== true)
        .map((piece) => index.get(piece.blockId))
        .filter((block): block is BookBlock => block !== undefined && BODY_KINDS.has(block.kind) && !block.standsIn)
        .map((block) => block.id),
    };
  });
};

/**
 * Move a figure so it stands just before another element, wherever in the
 * manuscript that is. This is what re-drawing a picture's box on a different
 * page means: the box is where the picture goes, so drawing it elsewhere
 * moves the picture rather than making a second one.
 */
/**
 * Take a figure out of the manuscript, by its element alone (addendum 20 §9d).
 *
 * `removeFigure` wants the beat as well, which the room does not have: a page
 * knows the elements standing on it and nothing about which beat they came
 * from. Finding the beat here is the same walk `moveFigureBefore` already
 * does, so this is that walk with nothing put back — what the **✗** on a box
 * being placed presses, and the only thing that undoes drawing one.
 *
 * The picture itself is the library's and is not touched, which is the rule
 * every figure has followed since addendum 16 §9: cutting a figure keeps the
 * picture.
 */
export const removeBookFigure = (file: ProjectFile, elementId: string): ProjectFile => ({
  ...file,
  beats: file.beats.map((beat) => ({
    ...beat,
    manuscript: {
      ...beat.manuscript,
      elements: beat.manuscript.elements.filter((element) => (element.id as string) !== elementId),
    },
  })),
});

export const moveFigureBefore = (file: ProjectFile, elementId: string, beforeElementId: string): ProjectFile =>
  moveFigureTo(file, elementId, { elementId: beforeElementId, after: false });

/**
 * **Where a picture stands, said of an element** (§9z, from Ken: *I was trying
 * to fill the bottom of a last page of a section with a picture but it doesn't
 * allow me to move the picture around or place it somewhere*).
 *
 * A figure has always been anchored **before** an element, which is every
 * position in the writing but one — **after the last words on the page**,
 * which is exactly the foot of a page whose text runs short, and so exactly
 * what he was reaching for. The handle could not express it either: sliding
 * below the last line asked for *before the last paragraph*, which is a line
 * higher up, so the picture could be put anywhere except where he wanted it.
 *
 * So the anchor says which end, and the two acts are one act: *before* and
 * *after* are the same insertion with the index one apart, and writing them
 * separately would be two answers to where a picture goes.
 */
export interface FigureAnchor {
  elementId: string;
  /** True to stand after that element rather than in front of it. */
  after: boolean;
}

export const moveFigureTo = (file: ProjectFile, elementId: string, anchor: FigureAnchor): ProjectFile => {
  if (elementId === anchor.elementId) return file;
  const from = file.beats.find((beat) => beat.manuscript.elements.some((element) => (element.id as string) === elementId));
  const moving = from?.manuscript.elements.find((element) => (element.id as string) === elementId);
  if (!from || !moving) return file;
  // **Put down once** (§9z). It inserted wherever the anchor was found, so a
  // document with the same id in two beats — which a fixture is more likely
  // to hold than a manuscript, but nothing refuses — came back with the
  // picture in both: one act making two pictures. The first match is the
  // move, and every beat after it only has the picture taken out of it.
  let put = false;
  const beats = file.beats.map((beat) => {
    const elements = beat.manuscript.elements.filter((element) => (element.id as string) !== elementId);
    const at = put ? -1 : elements.findIndex((element) => (element.id as string) === anchor.elementId);
    if (at === -1) return beat.id === from.id || elements.length !== beat.manuscript.elements.length ? { ...beat, manuscript: { ...beat.manuscript, elements } } : beat;
    put = true;
    const where = anchor.after ? at + 1 : at;
    return { ...beat, manuscript: { ...beat.manuscript, elements: [...elements.slice(0, where), moving, ...elements.slice(where)] } };
  });
  return { ...file, beats };
};

/**
 * **What a box drawn on the page means** (§9z). The browser measures and the
 * domain decides (§4), so the share of the measure comes in and what the
 * picture *is* comes back.
 *
 * A box wider than an inset may ever be is **across the measure**: an inset
 * is a picture text runs round, and `INSET_SPAN.max` is already the widest
 * one where words still fit beside it — so past it there is no text to cut
 * into, and the drawing tool silently clamping a full-width box to 60% and
 * calling it *cut in at the left* was a picture that could not be what it
 * was drawn as. The number is the band's own; nothing new decides it.
 */
export const drawnFigurePlace = (share: number, side: 'left' | 'right'): FigurePlace =>
  share > INSET_SPAN.max ? 'measure' : side;

/**
 * **What a picture dropped on the page means** (§9ak, from Ken: *but if there
 * is a blank lower half of the page, that you can drag and drop it in there
 * and resize it and it won't touch the text*).
 *
 * `drawnFigurePlace`'s sibling: that one reads a box drawn and this one reads
 * a picture let go, and both answer the same question — what the picture *is*
 * where it has landed, which is the room's business and never the writer's.
 *
 * **Below the words it is not a picture the text runs round.** An anchor says
 * `after` only where the pointer was past every block on the page, which is
 * exactly the white under a section's closing line; there is nothing there to
 * cut into, so calling it an inset named the picture after which half of the
 * page it was dropped on rather than after what it does — and §8's rule then
 * drew it across the measure anyway, so the words on the screen and the
 * picture on the page disagreed and a corner dragged on it had nowhere to be
 * written down.
 */
export const droppedFigurePlace = (side: 'left' | 'right', anchor: FigureAnchor | null): FigurePlace =>
  anchor?.after ? 'measure' : side;

/**
 * **Move a picture onto the page an offer describes** (§9w): the act both of
 * the rail's drops run, so dragging a picture onto a page row and dragging it
 * onto a chapter's row cannot put it in two different places.
 *
 * It is `moveFigureBefore` with the one thing the move alone cannot say —
 * which of a division's two openings the writer pointed at — written on the
 * way, and cleared where they pointed at an ordinary page.
 */
export const movePictureTo = (file: ProjectFile, elementId: string, offer: PictureOffer): ProjectFile => {
  /**
   * **The act reads what the picture is** (§9af), so no caller has to choose
   * between the two positions: a page of its own takes the break at the top
   * of the page and anything cut into the text the first paragraph that
   * begins on it. `topElement` says why.
   */
  const element = file.beats
    .flatMap((beat) => beat.manuscript.elements)
    .find((one) => (one.id as string) === elementId);
  const spot = element && figurePlacement(element).place === 'page' ? offer.pageSpot : offer.spot;
  if (!spot || offer.of !== 'story') return file;
  return setBeforeOpening(moveFigureBefore(file, elementId, spot), elementId, offer.beforeOpening);
};

/**
 * **The leaf behind a page that asked to leave its back empty** (§9i), in one
 * place (§9w). It was written out where the manuscript's own elements are
 * emitted and **not** on the hoist path, so a picture standing in front of a
 * chapter's opening lost its back leaf — invisibly, because a picture on a
 * recto followed by a chapter on a recto leaves the verso between them empty
 * anyway. What was wrong was not the book but what the page then said about
 * itself: the cutter's reason, for a leaf the writer had asked for.
 */
const backLeaf = (id: string, chapterTitle: string, starts: BlockStart = 'page'): BookBlock =>
  block({
    id: `${id}:back`,
    kind: 'blank',
    numbering: 'arabic',
    // **A back leaf in front of its picture must be the recto immediately
    // before it** (addendum 22 §9a): left to take any page it could land on a
    // verso, and the picture's own `verso` would then skip to the next one,
    // putting an unasked-for gap between the blank and the thing it is the
    // back of.
    starts,
    display: true,
    folio: false,
    unbreakable: true,
    chapterTitle,
    blankBack: true,
  });

/**
 * **Which side of the leaf the blank back falls on** (addendum 22 §9a).
 *
 * A leaf is a recto and the verso behind it, so the back of a picture on a
 * **recto** is the page after it and the back of one on a **verso** is the
 * page **before** — §9j's own rule (*the back of a leaf is the other side of
 * that sheet*) read in both directions rather than only in the one it was
 * written for. Null where no back was asked for.
 */
const backLeafSide = (element: ManuscriptElement): 'before' | 'after' | null => {
  if (!backBlank(element)) return null;
  return figurePlacement(element).side === 'verso' ? 'before' : 'after';
};

const elementBlock = (element: ManuscriptElement, chapterTitle: string, opensChapter: boolean): BookBlock | null => {
  const id = element.id as string;
  const set = setting(element);
  switch (element.type) {
    case 'paragraph':
      return block({ id, kind: 'paragraph', numbering: 'arabic', text: element.text, spans: parseInline(element.text), chapterTitle, opensChapter, ...set });
    case 'heading':
      return block({ id, kind: 'heading', numbering: 'arabic', text: element.text, spans: parseInline(element.text), chapterTitle, keepWithNext: true, unbreakable: true, ...set });
    case 'blockquote':
      return block({ id, kind: 'blockquote', numbering: 'arabic', text: element.text, spans: parseInline(element.text), chapterTitle, ...set });
    case 'scene_break':
      return block({ id, kind: 'scene_break', numbering: 'arabic', chapterTitle, unbreakable: true, keepWithNext: true });
    case 'figure': {
      // An illustrated page inside the story (§8a): a page of its own, on
      // the side the writer asked for, with no running head over it.
      const placed = figurePlacement(element);
      const page = placed.place === 'page';
      // **The back of a leaf is the other side of that sheet** (§9j, from
      // Ken: *when you insert a picture on the left-hand page, leaving a
      // blank page just makes the next page blank — it's not the back of the
      // page*). He is right, and it is why a picture asked to leave its back
      // blank takes a **recto** where its side is not spoken for: a recto's
      // back is the verso after it, so the blank that follows really is
      // behind the picture.
      //
      // **It is the default and no longer the override** (addendum 22 §9a,
      // from Ken: *when I added the picture, it only would add it on the
      // right-hand side of the page. I wanted the picture to be on page 66*).
      // It used to beat the side outright, so ticking *leave the back blank*
      // silently moved the picture to the next right-hand page — a control
      // about what is **behind** a page deciding **which page it is**, with
      // nothing saying so and, since §9j took the side control away, no way
      // left to ask for a verso at all. The side is the writer's; where they
      // have not said, this still answers, so no book made before this moves.
      const leafToItself = page && backBlank(element);
      return block({
        id,
        kind: 'figure',
        numbering: 'arabic',
        chapterTitle,
        unbreakable: true,
        display: page,
        folio: !page,
        starts: !page
          ? 'none'
          : placed.side === 'verso'
            ? 'verso'
            : placed.side === 'recto'
              ? 'recto'
              : leafToItself
                ? 'recto'
                : 'page',
        assetId: typeof element.attributes.assetId === 'string' ? element.attributes.assetId : null,
        caption: element.text,
        decorative: element.attributes.decorative === true,
        ...(placed.boxHeight > 0 ? { boxHeight: placed.boxHeight } : {}),
        // **Narrowed across the measure** (§9ak). Only where the placement is
        // `measure`: an inset's span rides in the paragraph it cuts into, and
        // an inset with nothing left to cut into is pushed as a block of its
        // own and draws full width, which is §8's rule since the inset was
        // built and is left exactly as it was.
        ...(placed.place === 'measure' && placed.span < MEASURE_SPAN.max ? { span: placed.span } : {}),
      });
    }
    default:
      // A script's elements have no place in a book; a prose project has none.
      return null;
  }
};

/**
 * The whole book as blocks (§5): the front matter, then the story with its
 * chapter openings and any plate anchored before one, then the back matter.
 * Numbering is roman across the front and arabic from the first page of the
 * story, continuing through the back.
 */
export const bookBlocks = (file: ProjectFile): BookBlock[] => {
  const settings = bookSettingsOf(file);
  const parts = partsOf(file);
  const bookTitle = bookNames(file).title;
  // What a prose part starts as: the book's chapter opening for its heading
  // and the book's body for its words (§7a), so nothing drawn before the
  // control existed moves.
  const prose = proseStyleBase(chapterPageStyleSchema.parse(file.settings.chapterPageStyle ?? {}), settings.size);
  const out: BookBlock[] = [];

  for (const part of frontParts(parts)) out.push(...partBlocks(part, 'roman', bookTitle, prose, file, parts));

  const platesBefore = new Map<string, BookPart[]>();
  for (const part of parts) {
    if (part.kind !== 'plate' || !part.beforeMarkerId) continue;
    const list = platesBefore.get(part.beforeMarkerId) ?? [];
    list.push(part);
    platesBefore.set(part.beforeMarkerId, list);
  }

  const divisions = new Map<string, PlacedMarker>(
    contentsDivisions(file).map((placed) => [placed.marker.unitId as string, placed]),
  );
  let chapterTitle = bookTitle;
  let opensChapter = false;
  /** On a collection a story's sections are its chapters (addendum 22 §6). */
  const chapters = isCollection(file.project.format);
  /** A book's section and subsection headings, printed (see `book-headings.ts`). */
  const headed = printsBookHeadings(file);
  const headNumbers = structureNumbers(file);
  /**
   * **Whether a sheet stands between one whole work and the next** (addendum
   * 22 §9, from Ken: *between stories, there needs to be a full blank
   * sheet*), and how many have gone by — a separation is between two things,
   * so the first story gets none, the front matter already standing in front
   * of it.
   *
   * On a collection and a series alone (`holdsWholeWorks`): a chapter is a
   * division *of* a novel, and a reader turning from chapter four to chapter
   * five has not finished anything.
   */
  const separates = holdsWholeWorks(file.project.format);
  let worksSoFar = 0;
  let pending: BookBlock | null = null;
  /** Free graphics waiting for the next block to ride (§8c). */
  const floating: FigureFree[] = [];
  const elementById = new Map<string, ManuscriptElement>(
    file.beats.flatMap((beat) => beat.manuscript.elements.map((element) => [element.id as string, element] as const)),
  );
  for (const unit of unitsInStoryOrder(file)) {
    if (!unit.inScript) continue;
    const placed = divisions.get(unit.id as string);
    /**
     * **A picture that is a page of its own, standing at the head of a
     * chapter, comes before the chapter opens** (§9p, from Ken: *I went to add
     * a picture on a page that had chapter two on it, but it didn't shift the
     * chapter page to the next page and then put the picture on the wrong page
     * and started chapter two with the format all messed up*).
     *
     * The room's rule is that a picture goes in **before the element the page
     * opens with** (§9a), and on a chapter's opening page that element is the
     * chapter's first paragraph — so the figure landed *between* the opening
     * and the words. The numeral was left alone on its page, the picture took
     * the next one and the chapter's text began on the one after, which is
     * three pages doing the work of two and none of them what was asked for.
     *
     * The opening is emitted by the **unit** rather than by an element, so
     * *before it* cannot be said with a `beforeElementId` at all. Saying it
     * here instead is one branch and needs nothing stored: a page-figure at
     * the head of the unit is emitted first, and the chapter opens after it.
     * The figure keeps the chapter it is in, which is where §9l's rail puts
     * it and where a writer would look for it.
     */
    const leading: ManuscriptElement[] = [];
    if (placed) {
      const run: ManuscriptElement[] = [];
      let next: ManuscriptElement | null = null;
      walk: for (const beat of beatsInScript(file, unit.id)) {
        for (const element of beat.manuscript.elements) {
          if (element.type === 'figure' && element.attributes?.bookPlace === 'page') run.push(element);
          else {
            next = element;
            break walk;
          }
        }
      }
      /**
       * **Only where nothing else would stand between the picture and the
       * opening** (§9t, from Ken: *I go to add a picture on that page, which
       * should shift that Roman numeral to the following page. But instead it
       * adds the picture on the opposite of the chapter page*).
       *
       * The hoist above is right for a chapter whose opening and whose first
       * words share a page: there is nowhere else for a picture to be, so it
       * goes in front. It is wrong where the unit carries **a division heading
       * of its own** — a story's first section opens twice, once with the
       * story's page and again with its numeral (addendum 22 §6) — because
       * then the picture asked for on the numeral's page has a real place
       * between the two, which is exactly where the writing already puts it.
       * Hoisting took the only expression of *before the opening* and used it
       * for both, so a picture asked for on page four landed facing page two.
       *
       * The unit's own heading is a heading element, or the title §9l stands
       * in where the manuscript carries none — his book being the second.
       */
      const opensTwice = chapters && (next?.type === 'heading' || unit.title.trim().length > 0);
      /**
       * **Where it opens twice, the figure says which opening it stands in
       * front of** (§9w). §9t's guard is right about the numeral's page and
       * was silently wrong about the story's own: a picture asked for *there*
       * also landed between the two, because *before the heading* is the only
       * thing a `beforeElementId` can say and both openings are before it.
       * Which of them the writer meant is not derivable from the manuscript —
       * they said it by pointing at a page — so `bookBeforeOpening` carries
       * it, and nothing written before this carries it, which is why no
       * existing book moves.
       */
      leading.push(...(opensTwice ? run.filter((element) => element.attributes?.bookBeforeOpening === true) : run));
    }
    const beforeOpening = new Set(leading.map((element) => element.id as string));
    if (placed) {
      if (pending) {
        out.push(pending);
        pending = null;
      }
      /**
       * **The sheet between one whole work and the next** (addendum 22 §9),
       * and it stands in front of everything the next work brings with it —
       * its plates, its facing pictures, the leaves the writer asked for —
       * because what it separates is the works themselves and all of that
       * belongs to the one beginning.
       *
       * It is a **sheet and never a side** (§9ad), so it cannot change which
       * side anything after it is on and every story opens exactly where the
       * recto rule already put it: what a reader gains is a spread with
       * nothing on either page, which is what finishing something looks like
       * in a printed book.
       */
      if (
        separates &&
        worksSoFar > 0 &&
        // The work's own answer where it has one, the book's otherwise
        // (`opensRecto`'s shape) — so the × on one of these two pages takes
        // this separation and leaves every other one standing.
        (chapterPageSchema.parse(placed.marker.page ?? {}).sheetBefore ?? settings.sheetBetweenWorks)
      ) {
        out.push(
          ...blankPages(SHEET, (suffix) =>
            block({
              id: `${placed.marker.id as string}:between:${suffix}`,
              kind: 'blank',
              numbering: 'arabic',
              starts: 'page',
              display: true,
              folio: false,
              unbreakable: true,
              chapterTitle,
              // **No `blankFor`**, which is the whole of what it is: the
              // writer did not put it here, so its rows carry no × and the
              // way to be rid of it is the setting that makes it.
              blankBetween: placed.marker.id as string,
            }),
          ),
        );
      }
      worksSoFar += 1;
      for (const plate of platesBefore.get(placed.marker.id as string) ?? []) {
        out.push(...partBlocks(plate, 'arabic', chapterTitle));
      }
      // The running head is still the chapter before's, which is what these
      // leaves stand after — and a picture that fills the page prints none
      // anyway, so it is the honest answer rather than a consequential one.
      for (const element of leading) {
        const made = elementBlock(element, chapterTitle, false);
        if (!made) continue;
        // The leaf behind it goes with it (§9w): the main element loop has
        // always emitted one and this path did not, so the writer's own
        // answer was lost on exactly the pictures §9w lets them ask for.
        // **And on whichever side the back is** (addendum 22 §9a).
        const back = backLeafSide(element);
        if (back === 'before') out.push(backLeaf(element.id as string, chapterTitle, 'recto'));
        out.push(made);
        if (back === 'after') out.push(backLeaf(element.id as string, chapterTitle));
      }
      /**
       * **A blank leaf before the chapter opens** (§9r). It is the chapter's
       * rather than the manuscript's for §9p's reason: hung on the chapter's
       * first *element* it lands between the numeral and the words and splits
       * the chapter in two, which is the very fault §9p fixed for pictures.
       */
      const own = chapterPageSchema.parse(placed.marker.page ?? {});
      /**
       * **As many as the writer asked for** (§9ac), each one a **sheet** and
       * not a side (§9ad).
       */
      out.push(
        ...leafRun(
          parts,
          placed.marker.id as string,
          pagesBefore(own.blankBefore),
          (suffix, at) =>
            block({
              id: `${placed.marker.id as string}:${suffix}`,
              kind: 'blank',
              numbering: 'arabic',
              starts: 'page',
              display: true,
              folio: false,
              unbreakable: true,
              chapterTitle,
              blankFor: placed.marker.id as string,
              blankAt: at,
            }),
          (part) => partBlocks(part, 'arabic', chapterTitle, prose, file, parts),
        ),
      );
      const leaf = chapterLeafContent(file, placed);
      chapterTitle = leaf.title.trim() || leaf.label;
      const onLeaf = opensOnLeaf(leaf);
      out.push(
        block({
          id: placed.marker.id as string,
          kind: 'chapter_opening',
          numbering: 'arabic',
          /**
           * The chapter's own answer where it has one (§9x), the book's
           * otherwise — null-means-the-book's, so nothing existing moves.
           *
           * §9ac stood this rule down wherever a writer had put a leaf in
           * front, so that one leaf could be one page. **§9ad takes that
           * back**: a leaf is a sheet and two pages cannot change which side
           * anything is on, so the chapter opens exactly where it always did
           * and the writer's sheets go in front of it.
           */
          starts: (own.opensRecto ?? settings.chaptersOpenRecto) ? 'recto' : 'page',
          display: onLeaf,
          folio: settings.folioOnOpening,
          keepWithNext: !onLeaf,
          unbreakable: true,
          chapter: leaf,
          leaf: onLeaf,
          chapterTitle,
        }),
      );
      /**
       * **A blank on the chapter page's back** (§9r, Ken's own words): the
       * leaf right behind the page the chapter opens on.
       *
       * It is emitted whenever it is asked for, because it is an explicit
       * ask; **where it is offered** is the room's question, and the room
       * offers it where the opening stands alone on its page (`opensAlone`)
       * — on a page that carries the chapter's first words as well there is
       * no back to leave, the next page being the middle of the chapter.
       */
      if (own.backBlank) {
        out.push(backLeaf(placed.marker.id as string, chapterTitle));
      }
      opensChapter = true;
    }
    // A chapter inside a story (addendum 22 §6, from Ken: *divide short
    // stories into chapters at the Roman numerals*). In a collection the
    // chapter-kind marker is the **story**, so a division inside one is its
    // section — and what makes that section read as a chapter is not a
    // second record but where it falls: a heading that opens a section
    // starts a new page, the way a chapter opening does. The running head
    // stays the story's, because a reader turning the page wants to know
    // which story they are in and not which numeral.
    // Every section of a story opens, **the first included** (§9j, from Ken).
    // It used to be `chapters && !placed`, which read *the story's opening is
    // this section's opening* — but they are two pages: the story's carries
    // its title, the section's carries its numeral, and skipping the second
    // left chapter one as the only chapter in the book that did not open.
    let atSectionHead = chapters;
    /**
     * What this section would print as its heading if the manuscript carries
     * none (§9l). Empty on every other format, and on a section the writer
     * left unnamed — there is nothing to print then, and nothing is invented.
     */
    const sectionHeading = chapters ? unit.title.trim() : '';
    // The first block of the unit carries it, whatever that block turns out
    // to be: a section with a heading and one without both need a page the
    // rail can find, and the heading is not guaranteed.
    let atUnitHead = true;
    // A book's own section and subsection headings (from Ken: *it just needs
    // to look like the manuscript… section numbers to the left and bold.
    // Title case*), each printed unless switched off. The section's goes
    // before its first subsection's.
    let sectionHeadDue = headed;
    for (const beat of beatsInScript(file, unit.id)) {
      let beatHeadDue = headed;
      for (const element of beat.manuscript.elements) {
        // Already drawn, before the chapter opened (§9p).
        if (beforeOpening.has(element.id as string)) continue;
        if (element.text.trim().length === 0 && element.type !== 'scene_break' && element.type !== 'figure') continue;
        const made = elementBlock(element, chapterTitle, opensChapter && element.type === 'paragraph');
        if (!made) continue;
        // A blank page the writer put in (§9i, from Ken: *insert a blank page
        // … and it will slide what was on that page to the next page*). It is
        // an attribute on the element the page opens with, so it moves with
        // the writing and nothing about pages is stored; the sliding is the
        // whole mechanism, there being nothing else to do.
        const leaves = blanksBefore(element);
        /**
         * **The leaves, and the pages the writer has made from them, in the
         * order they stand** (§9ac, §19, §19a). Each leaf is a page and not a
         * side (§9ad), and a page made from the second of them stands second.
         */
        const run = leafRun(
          parts,
          element.id as string,
          leaves,
          (suffix, at) =>
            block({
              id: `${element.id as string}:${suffix}`,
              kind: 'blank',
              numbering: 'arabic',
              starts: 'page',
              display: true,
              folio: false,
              unbreakable: true,
              chapterTitle,
              blankFor: element.id as string,
              blankAt: at,
            }),
          (part) => partBlocks(part, 'arabic', chapterTitle, prose, file, parts),
        );
        if (run.length > 0) {
          if (pending) {
            out.push(pending);
            pending = null;
          }
          out.push(...run);
        }
        if (beatHeadDue) {
          beatHeadDue = false;
          const heads = [
            ...(sectionHeadDue ? [bookSectionHeading(file, unit, headNumbers)] : []),
            bookSubsectionHeading(file, beat, headNumbers),
          ].filter((one) => one.shown);
          sectionHeadDue = false;
          for (const head of heads) {
            const line = headingLine(head);
            const heading = block({
              id: `${head.level === 'section' ? (unit.id as string) : (beat.id as string)}:book-head`,
              kind: 'heading',
              numbering: 'arabic',
              text: line,
              spans: parseInline(line),
              chapterTitle,
              keepWithNext: true,
              unbreakable: true,
              size: head.level === 'section' ? 15 : 13,
              align: 'left',
            });
            if (atUnitHead) {
              atUnitHead = false;
              heading.unitId = unit.id as string;
            }
            out.push(heading);
          }
        }
        if (atUnitHead) {
          atUnitHead = false;
          made.unitId = unit.id as string;
        }
        // **A picture that is a page of its own does not open the section**
        // (§9s): it stands in front of what does, so the head stays pending
        // and the numeral — real heading or §9l's stand-in — is emitted after
        // the picture. That is *open the chapter with a picture*, and it also
        // stops a unit that has a real heading being given a stand-in as well.
        if (atSectionHead && !(made.kind === 'figure' && figurePlacement(element).place === 'page')) {
          atSectionHead = false;
          if (made.kind === 'heading') {
            // A new page, never a forced recto: the **story** opens on a
            // right-hand page where the book says so, but a chapter inside
            // one that did the same would leave a blank verso between every
            // numeral, which in a ten-page story is most of the paper.
            made.starts = 'page';
            made.keepWithNext = true;
            opensChapter = true;
          } else if (sectionHeading.length > 0) {
            // **A chapter's heading is its own title where the manuscript has
            // none** (§9l, from Ken: *how that page is formatted, it should be
            // the same for the first chapter*).
            //
            // §9j taught the importer to keep a bare numeral, but a book
            // imported before that fix has a first section with no heading
            // element at all — and the rule above can only act on one. So the
            // *unit's* title stands in, which is the same words the rail shows
            // and the contents page lists: one chapter in the book opening
            // differently from every other is a fault whichever way it was
            // arrived at, and repairing the manuscript to fix a page is the
            // one thing this room may never do.
            const stand = block({
              id: `${unit.id as string}:head`,
              kind: 'heading',
              numbering: 'arabic',
              starts: 'page',
              keepWithNext: true,
              unbreakable: true,
              text: sectionHeading,
              spans: parseInline(sectionHeading),
              chapterTitle,
              unitId: unit.id as string,
              standsIn: true,
            });
            out.push(stand);
            atUnitHead = false;
            opensChapter = true;
          }
        }
        // A figure cut into the text (§8) waits for the paragraph it cuts
        // into, and rides in that block: the renderer measures the wrapped
        // paragraph with the float in place, so the cutter needs no rule
        // for it. With nothing to cut into, it stands across the measure.
        if (made.kind === 'figure') {
          const placement = figurePlacement(element);
          // The leaf behind a picture page, where the writer asked for one
          // (§9i). It follows the picture rather than preceding it, which is
          // what *back page* means, and it counts in the numbering and prints
          // nothing — the same two facts as the picture itself.
          const back = placement.place === 'page' ? backLeafSide(element) : null;
          if (back) {
            // **In front of a picture on a left-hand page** (addendum 22
            // §9a): that is where the other side of its leaf is, and the
            // blank takes a recto so the two really are one sheet.
            if (back === 'before') out.push(backLeaf(element.id as string, chapterTitle, 'recto'));
            out.push(made);
            if (back === 'after') out.push(backLeaf(element.id as string, chapterTitle));
            continue;
          }
          // A page stands where it is; only an inset waits for a paragraph
          // to cut into.
          if (placement.place === 'left' || placement.place === 'right') {
            if (pending) out.push(pending);
            pending = made;
            continue;
          }
          // A free graphic (§8c) waits for a paragraph too, but rides it
          // without taking a line — it is set over the page rather than in
          // the text — so several may wait at once and none of them ever
          // becomes a block of its own.
          if (placement.place === 'free') {
            floating.push({
              figureId: element.id as string,
              assetId: made.assetId ?? null,
              x: placement.x,
              y: placement.y,
              span: placement.span,
              decorative: made.decorative === true,
              caption: made.caption ?? '',
            });
            continue;
          }
        }
        if (pending) {
          if (made.kind === 'paragraph') {
            const placement = figurePlacement(elementById.get(pending.id) as ManuscriptElement);
            made.inset = {
              place: placement.place as 'left' | 'right',
              span: placement.span,
              side: placement.side,
              standoff: placement.standoff,
              figureId: pending.id,
              assetId: pending.assetId ?? null,
              caption: pending.caption ?? '',
              decorative: pending.decorative === true,
              boxHeight: placement.boxHeight,
            };
            made.unbreakable = true;
          } else {
            out.push(pending);
          }
          pending = null;
        }
        // Whatever is waiting rides the next block that lands on a page,
        // whether that is a paragraph or a heading — a free graphic asks
        // nothing of what it sits over.
        if (floating.length > 0) {
          made.free = [...floating];
          floating.length = 0;
        }
        if (made.kind === 'paragraph') opensChapter = false;
        out.push(made);
      }
    }
  }
  if (pending) out.push(pending);

  const back = backParts(parts);
  /**
   * **The sheet that ends the story** (§9ao, from Ken: *yes, make that
   * end-of-story page automatic*, approving §9an's named item — *there always
   * needs to be an extra page at the end of all the stories between the
   * stories and the back matter*).
   *
   * It is addendum 22 §9's own sheet said at the other end, so it is a
   * **sheet and never a side** for that section's reason and goes on a
   * collection and a series alone. Two things about where it stands:
   *
   * - **only where something follows the story**, because §9's own argument
   *   is that a separation is between two things — the first work gets none,
   *   the front matter already standing in front of it, and by the same
   *   reading a blank sheet at the very end of a book separates nothing and
   *   is merely two pages nobody turns to. A collection with no back matter
   *   is laid exactly as it was;
   * - **only where the story holds whole works at all** (`separates`) and
   *   where at least one has been laid, so an empty collection gains nothing.
   */
  if (separates && worksSoFar > 0 && back.length > 0 && settings.sheetAfterWorks) {
    out.push(
      ...blankPages(SHEET, (suffix) =>
        block({
          id: `book:ending:${suffix}`,
          kind: 'blank',
          numbering: 'arabic',
          starts: 'page',
          display: true,
          folio: false,
          unbreakable: true,
          chapterTitle,
          // **No `blankFor`** (addendum 22 §9): the writer did not put it
          // here, so its rows carry no grip and the way to be rid of it is
          // the book's own switch, which the × reaches through `blankEnds`.
          blankEnds: true,
        }),
      ),
    );
  }
  for (const part of back) out.push(...partBlocks(part, 'arabic', bookTitle, prose, file, parts));
  /**
   * **The writer's own leaves after the last page of the book** (§9ao). There
   * is no record after the last page, so the **book** is the record: this is
   * `BOOK_END`, and everything that reaches a leaf reaches it unchanged.
   *
   * It is emitted last of all and on **every** format, this being an act
   * rather than a separation — a page a writer asked for is theirs wherever
   * they asked for it.
   */
  /**
   * **And the pages the writer has made from those leaves** (§19a, from Ken:
   * *I'm trying to put a logo on the last page… if I add a page after and go
   * on that, it's adding the page on the page before*).
   *
   * Measured on his shape before a line was written: standing on the **last**
   * of two blank pages at the end of a book and asking for a picture put the
   * picture on the page **before** it and left the last one blank — because
   * an art page is appended to the plan and the plan is emitted above these,
   * so it could not land among them at all. It stands in the run now, where
   * the leaf it was made from stood.
   */
  out.push(
    ...leafRun(
      parts,
      BOOK_END,
      pagesBefore(settings.blankAtEnd),
      (suffix, at) =>
        block({
          id: `${BOOK_END}:${suffix}`,
          kind: 'blank',
          numbering: 'arabic',
          starts: 'page',
          display: true,
          folio: false,
          unbreakable: true,
          chapterTitle: bookTitle,
          blankFor: BOOK_END,
          blankAt: at,
        }),
      (part) => partBlocks(part, 'arabic', bookTitle, prose, file, parts),
    ),
  );
  return out;
};

/**
 * Bring a picture page into the story, at a page (§9i, from Ken: *when I
 * insert a picture it goes to the bottom, but it doesn't allow me to drag it
 * up and place it… I can drag it in between the pages, and it will change the
 * numbering of the pages*).
 *
 * An **art page is a part** — front matter, back matter, or facing a chapter —
 * and a part has nowhere to stand between page six and page seven of chapter
 * three. A **figure a page of its own** (§8a) does: it stands where it is in
 * the writing, which is what a place among the pages means. So dropping a
 * picture page on a page is a conversion rather than a move, and this is it:
 * the part goes, and its picture becomes a figure standing before the element
 * that page opens with.
 *
 * Nothing is stored about pages either way. The picture lands where it lands
 * because of what it stands in front of, so the numbering follows by itself —
 * which is Ken's *the illustration will be page seven and the story picks up
 * at eight*, and is what `layPages` has always done with a page that carries
 * no folio: it **counts** and prints nothing.
 */
export const plateIntoStory = (
  file: ProjectFile,
  partId: string,
  beforeElementId: string,
): { file: ProjectFile; elementId: string | null } => {
  const part = partsOf(file).find((one) => one.id === partId);
  if (!part || part.kind !== 'plate') return { file, elementId: null };
  const beat = file.beats.find((one) => one.manuscript.elements.some((element) => (element.id as string) === beforeElementId));
  if (!beat) return { file, elementId: null };
  const made = placeFigure(file, {
    beatId: beat.id,
    assetId: (part.assetId ?? null) as never,
    beforeElementId: beforeElementId as never,
    caption: part.title.trim(),
    attributes: { bookPlace: 'page' },
  });
  if (!made.elementId) return { file, elementId: null };
  return { file: removePart(made.file, partId), elementId: made.elementId as string };
};
