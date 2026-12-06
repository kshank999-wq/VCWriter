import { z } from 'zod';
import { lineStyleSchema, lineStyleVars, type LineStyle } from './chapter-style.js';
import { PART_FACES } from './part-style.js';
import { faceStackOf } from './book-layout.js';
import { nounsFor } from './formats.js';
import { tx, N_ } from './say.js';
import type { ProjectFormat } from './entities/project.js';
import type { BookFont } from './entities/book.js';
import type { BookFace, BookSettings, FolioPlace, HeadContent, HeadPlace, SectionLayout } from './entities/book.js';

/**
 * The running heads and the folios, and how they are set (addendum 20 §7a,
 * from Ken: *the running headers and footers need to be adjustable*).
 *
 * He was right and the gap was wider than the word suggests. There were four
 * dropdowns — what each side carries, where the page number sits, whether an
 * opening shows one — and **nothing at all about how any of it looks**, with a
 * sentence under them saying so out loud: *the words in the running heads are
 * read from the book and its chapters; nothing about them is typed here.* The
 * size, the case, the tracking and the face were hard-coded in the print
 * stylesheet, and the verso and the recto were hard-coded **differently**: one
 * in capitals, the other in italic, neither sayable and neither changeable. A
 * writer who set the whole book in a sans face still got a serif running head.
 *
 * The audit paid a **fourteenth** time: a running head is **a line of type**,
 * and `LineStyle` is already the record for that — size, case, weight, slope
 * and tracking — built for the chapter page and read again by the front
 * matter's pages. So there is no new vocabulary here, and `lineStyleVars` is
 * the one place that decides what a line's fields mean (it was two private
 * copies before this and would have been three).
 *
 * Three decisions carry it.
 *
 * **Three lines rather than one.** The verso, the recto and the folio are set
 * separately, because the hard-coded difference between the verso and the
 * recto was a real convention rather than an accident — the author's name in
 * capitals against the chapter's in italic. Collapsing them into one style
 * would have made every existing book change on the next open. So the defaults
 * are exactly what the stylesheet printed, and what was hidden is now the
 * writer's to see and to change.
 *
 * **One list of contents for both sides.** There were two enums: the verso
 * could carry the author or the title, the recto the chapter or the title.
 * Neither side could state why it was refused the other's, so both now offer
 * the same five, `custom` among them — the writer's own words, which nothing
 * else could say, a series name or a part's.
 *
 * **A size in points, not a share of the body.** The stylesheet set the head
 * at `0.8em`, so it grew when the body grew. A running head is its own size:
 * it is furniture rather than text, and a book set a point larger does not
 * want a larger running head. This is the one thing about an existing book
 * that reads differently, and only where the body is not 11 pt.
 */

// ------------------------------------------------------------------- style

export const runningHeadStyleSchema = z.object({
  /** The book's own face, or one chosen for the furniture alone. */
  face: z.enum(PART_FACES).default('book'),
  /** Left-hand pages: capitals, tracked open — what the stylesheet printed. */
  verso: lineStyleSchema.default({ size: 9, case: 'capitals', tracking: 12 }),
  /** Right-hand pages: italic, barely tracked — likewise. */
  recto: lineStyleSchema.default({ size: 9, italic: true, tracking: 2 }),
  /** The page number. */
  folio: lineStyleSchema.default({ size: 9 }),
});
export type RunningHeadStyle = z.infer<typeof runningHeadStyleSchema>;

/** The style as it stands, an older book reading as the defaults. */
export const runningHeadStyleOf = (settings: BookSettings): RunningHeadStyle =>
  runningHeadStyleSchema.parse(settings.runningHeadStyle ?? {});

/**
 * The style as CSS custom properties — the one place that decides what they
 * mean, read by the print, the spread and the eBook's fixed pages alike
 * (`chapterStyleVars`' rule). *Book* as the face means the book's body face.
 */
export const runningStyleVars = (
  style: RunningHeadStyle,
  bookFace: string,
  fonts: readonly BookFont[] = [],
): Record<string, string> => ({
  '--bk-run-face': faceStackOf(style.face === 'book' ? bookFace : style.face, fonts),
  ...lineStyleVars('--bk-run-verso', style.verso, fonts),
  ...lineStyleVars('--bk-run-recto', style.recto, fonts),
  ...lineStyleVars('--bk-run-folio', style.folio, fonts),
});

// ------------------------------------------------------------------- words

/** The names the book can put in a running head, for the reading below. */
export interface RunningNames {
  title: string;
  author: string;
}

/**
 * What one side's running head says on a page. **The one place the question is
 * answered**, so the laying, a preview and anything later cannot disagree —
 * and where a side carries `custom`, the writer's words are used exactly as
 * typed, trimmed and never cased here (the case is the style's).
 */
export const headTextFor = (
  side: 'verso' | 'recto',
  settings: BookSettings,
  names: RunningNames,
  chapterTitle: string,
  /** The division's own layout, whose words win where it has any (addendum 43 §10). */
  section: SectionLayout | null = null,
): string => {
  const own = section ? (side === 'verso' ? section.verso : section.recto) : null;
  if (own !== null) return fillHeadFields(own.trim(), names, chapterTitle);
  const heads = settings.runningHeads;
  const what: HeadContent = side === 'verso' ? heads.verso : heads.recto;
  const typed = (side === 'verso' ? heads.versoText : heads.rectoText).trim();
  if (what === 'author') return names.author;
  if (what === 'title') return names.title;
  if (what === 'chapter') return chapterTitle;
  if (what === 'custom') return fillHeadFields(typed, names, chapterTitle);
  return '';
};

/** The running foot on a page: the division's own, or the book's, its fields filled but for the page's. */
export const footTextFor = (settings: BookSettings, names: RunningNames, chapterTitle: string, section: SectionLayout | null = null): string =>
  fillHeadFields((section?.foot ?? settings.runningHeads.foot).trim(), names, chapterTitle);

// ------------------------------------------------------------------ fields

/**
 * **The fields a head or a foot may carry** (addendum 43 §10, Ken's spec §6:
 * *book title, current chapter/section title, author, page number, page
 * count, date, and custom text*). Typed in braces among the writer's words;
 * the custom text is everything else.
 */
export const HEAD_FIELDS = [
  { field: '{title}', words: N_('Book title') },
  { field: '{chapter}', words: N_('This division’s title') },
  { field: '{author}', words: N_('Author') },
  { field: '{page}', words: N_('Page number') },
  { field: '{pages}', words: N_('Page count') },
  { field: '{date}', words: N_('Date') },
] as const;

/** The fields the laying knows: the titles and the author. The page's own wait for the page. */
export const fillHeadFields = (text: string, names: RunningNames, chapterTitle: string): string =>
  text.replace(/\{title\}/g, names.title).replace(/\{author\}/g, names.author).replace(/\{chapter\}/g, chapterTitle);

/** The fields only a drawn page knows: its number, how many there are, and the day it is printed. */
export const fillPageFields = (text: string, values: { page: string; pages: number; date: string }): string =>
  text.replace(/\{page\}/g, values.page).replace(/\{pages\}/g, String(values.pages)).replace(/\{date\}/g, values.date);

/** A division's own layout, where the book has one for it. */
export const sectionLayoutOf = (settings: BookSettings, id: string | null | undefined): SectionLayout | null =>
  id ? (settings.sections.find((one) => one.id === id) ?? null) : null;

// ------------------------------------------------------------------ places

/** Which side of the page a head hangs on, given where it sits and which side. */
export const headSideClass = (place: HeadPlace, side: 'verso' | 'recto'): string => {
  if (place === 'centre') return 'centre';
  // The outside of a verso is its left edge; of a recto, its right.
  const outer = side === 'verso' ? 'left' : 'right';
  const inner = side === 'verso' ? 'right' : 'left';
  return place === 'outside' ? outer : inner;
};

/** Whether the book prints a page number at all. */
export const showsFolio = (place: FolioPlace): boolean => place !== 'none';

// ------------------------------------------------------- the two tops at once

/**
 * **What the two tops will print, in the book's own words** (§7c, from Ken:
 * *in the book settings, when you want to add the book title, there needs to
 * be another category called chapter or story title… right now, if you add a
 * book title, it adds it to both sides of the page for some reason. There's
 * no way to determine the title on one side or the other*).
 *
 * The audit paid his first sentence outright: §7a built **one list for both
 * sides** with `chapter` among its five, named in the format's own noun — on
 * a collection the select has read *The story's title* since the day it
 * shipped. What was wrong is **where that pair stood**: measured in the real
 * room, the book's title is typed at the top of a 2,662px dialog in a 760px
 * window and the pair that decides which top sat at y≈1,409, two screens
 * down, under a printer's word for the top of a page.
 *
 * §7b answered that with **one select naming both tops at once**, which is the
 * same shape as the thing he reported — a single control deciding both sides —
 * so it could not be *determining the title on one side or the other*. **Two
 * sides are two controls**, and they are the pair itself, moved up beside the
 * titles rather than copied.
 *
 * What stays here is the sentence, which is the half that answers *for some
 * reason*: on a collection of one story, imported from a file, the book's name
 * and the story's name are the same string — so both tops print the same words
 * and nothing on the screen says which of them is the story's. Naming the
 * category cannot show that; the words can.
 *
 * Where a side carries the division's title and the book has no division to
 * read yet, the phrase names the category rather than inventing a title.
 */
export const describeHeadTops = (
  settings: BookSettings,
  names: RunningNames,
  divisionTitle: string,
  format: ProjectFormat,
): string => {
  const noun = nounsFor(format).division.toLowerCase();
  /** What a top prints, or null where it prints nothing. */
  const phrase = (side: 'verso' | 'recto'): string | null => {
    const what: HeadContent = side === 'verso' ? settings.runningHeads.verso : settings.runningHeads.recto;
    if (what === 'chapter' && !divisionTitle.trim()) return tx('each {division}’s own title', { division: tx(noun) });
    const words = headTextFor(side, settings, names, divisionTitle).trim();
    return words ? `“${words}”` : null;
  };
  const left = phrase('verso');
  const right = phrase('recto');
  if (left === null && right === null) return tx('Nothing is printed along the top of either page.');
  const shownLeft = left ?? tx('nothing');
  const said = tx('{left} on the left, {right} on the right.', {
    left: `${shownLeft[0]!.toUpperCase()}${shownLeft.slice(1)}`,
    right: right ?? tx('nothing'),
  });
  // The two being the same words is a fact about the book rather than a fault,
  // and saying so is what stops it reading as one.
  return left === right ? `${said} ${tx('Both tops read the same words.')}` : said;
};

export const HEAD_CONTENT_WORDS: Record<HeadContent, string> = {
  author: N_('The author'),
  title: N_('The book’s title'),
  chapter: N_('The division’s title'),
  custom: N_('Words of your own'),
  none: N_('Nothing'),
};

export const HEAD_PLACE_WORDS: Record<HeadPlace, string> = {
  centre: N_('Centred'),
  outside: N_('At the outer edge'),
  inside: N_('At the inner edge'),
};

export const FOLIO_PLACE_WORDS: Record<FolioPlace, string> = {
  foot_outside: N_('At the outer foot'),
  foot_centre: N_('Centred at the foot'),
  head_outside: N_('At the outer head'),
  none: N_('No page numbers'),
};
