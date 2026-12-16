import { unitsInStoryOrder } from './selectors.js';
import type { ProjectFile } from './project-file.js';
import type { ProjectFormat } from './entities/project.js';
import type { ChapterLayoutId, ChapterTemplate, StoryMarker, StoryMarkerKind } from './entities/structure.js';
import { isCollection, isProseFormat } from './formats.js';
import { NAMED_CHAPTER_HEAD } from './importing.js';

/**
 * Markers: the points a writer puts in the story, and what they are called
 * (addendum 02 §11).
 *
 * Every format has them and every format means something different by them.
 * A screenplay's are **acts**, and what hangs off one is a note — there is no
 * page to design, because a script does not print a leaf between acts. A
 * novel's are **chapters**, and each can open a page of its own. A
 * collection's are **stories** (addendum 22): the same kind of marker, called
 * nothing before its number, since a story's page carries its title.
 *
 * The numbering is a project setting rather than a property of each marker,
 * because a book whose chapters are numbered three different ways is not a
 * book. What the writer types in a marker's title is *beside* the number, not
 * instead of it.
 */

export type MarkerNumbering = 'numeric' | 'roman' | 'roman_lower' | 'letters' | 'words' | 'symbol' | 'none';

export const MARKER_NUMBERINGS: ReadonlyArray<{ value: MarkerNumbering; label: string; example: string }> = [
  { value: 'numeric', label: 'Numbers', example: '4' },
  { value: 'roman', label: 'Roman numerals', example: 'IV' },
  { value: 'roman_lower', label: 'Roman, lower case', example: 'iv' },
  { value: 'letters', label: 'Letters', example: 'D' },
  { value: 'words', label: 'Words', example: 'Four' },
  { value: 'symbol', label: 'A symbol', example: '❦' },
  { value: 'none', label: 'No number', example: '' },
];

/** What a format calls its markers, and how they are numbered, before the writer says otherwise. */
export const defaultMarkerKind = (format: ProjectFormat): StoryMarkerKind =>
  format === 'series' ? 'episode' : isProseFormat(format) ? 'chapter' : 'act';

export const defaultMarkerNumbering = (format: ProjectFormat): MarkerNumbering => {
  // A screenplay's acts are numbered I, II, III by long convention. A novel
  // counts its chapters, and so does a series count its episodes — nobody
  // writes "Episode IV" on a call sheet. A collection's stories are titled
  // rather than numbered (addendum 22), until the writer says otherwise.
  if (format === 'novel' || format === 'series' || format === 'instructional') return 'numeric';
  if (isCollection(format)) return 'none';
  return 'roman';
};

/**
 * Whether this format prints a leaf ahead of each division. A book puts one
 * between chapters and an episodic script puts a title card in front of each
 * episode; a feature has nothing of the kind between its acts.
 */
export const hasChapterPages = (format: ProjectFormat): boolean =>
  isProseFormat(format) || format === 'series';

const ROMAN: ReadonlyArray<readonly [number, string]> = [
  [1000, 'M'],
  [900, 'CM'],
  [500, 'D'],
  [400, 'CD'],
  [100, 'C'],
  [90, 'XC'],
  [50, 'L'],
  [40, 'XL'],
  [10, 'X'],
  [9, 'IX'],
  [5, 'V'],
  [4, 'IV'],
  [1, 'I'],
];

export const toRoman = (value: number): string => {
  if (!Number.isFinite(value) || value < 1) return '';
  let left = Math.floor(value);
  let out = '';
  for (const [amount, glyph] of ROMAN) {
    while (left >= amount) {
      out += glyph;
      left -= amount;
    }
  }
  return out;
};

/** A, B … Z, AA, AB — the spreadsheet column scheme, which never runs out. */
export const toLetters = (value: number): string => {
  if (!Number.isFinite(value) || value < 1) return '';
  let left = Math.floor(value);
  let out = '';
  while (left > 0) {
    const remainder = (left - 1) % 26;
    out = String.fromCharCode(65 + remainder) + out;
    left = Math.floor((left - 1) / 26);
  }
  return out;
};

const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
const TEENS = [
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

/** "Chapter Thirty-Two", which plenty of books use and no library gives you. */
export const toWords = (value: number): string => {
  if (!Number.isFinite(value) || value < 1) return '';
  const whole = Math.floor(value);
  if (whole >= 1000) return String(whole);
  const hundreds = Math.floor(whole / 100);
  const rest = whole % 100;
  const parts: string[] = [];
  if (hundreds > 0) parts.push(`${ONES[hundreds]} Hundred`);
  if (rest >= 20) {
    const tens = TENS[Math.floor(rest / 10)] as string;
    const ones = ONES[rest % 10] as string;
    parts.push(ones ? `${tens}-${ones}` : tens);
  } else if (rest >= 10) {
    parts.push(TEENS[rest - 10] as string);
  } else if (rest > 0) {
    parts.push(ONES[rest] as string);
  }
  return parts.join(' ');
};

/** The number itself, in the scheme asked for. */
export const markerNumber = (position: number, numbering: MarkerNumbering, symbol = '❦'): string => {
  switch (numbering) {
    case 'numeric':
      return String(position);
    case 'roman':
      return toRoman(position);
    case 'roman_lower':
      return toRoman(position).toLowerCase();
    case 'letters':
      return toLetters(position);
    case 'words':
      return toWords(position);
    case 'symbol':
      // Every one the same: a symbol says *a break happens here*, not which.
      return symbol;
    case 'none':
      return '';
  }
};

/**
 * What a marker of this kind is called before its number: "Chapter 4". In a
 * collection the chapter-kind marker is a story, and a story is called
 * nothing before its number — its page carries its title, and "Story 4" is
 * not something a book prints (addendum 22 §2).
 */
export const markerNoun = (kind: StoryMarkerKind, format?: ProjectFormat): string =>
  kind === 'chapter'
    ? format !== undefined && isCollection(format)
      ? ''
      : 'Chapter'
    : kind === 'episode'
      ? 'Episode'
      : kind === 'part'
        ? 'Part'
        : kind === 'sequence'
          ? 'Sequence'
          : kind === 'note'
            ? ''
            : 'Act';

export interface MarkerNumbers {
  numbering: MarkerNumbering;
  symbol: string;
}

/** Empty means "whatever this format does", which is the setting's default. */
const settingsOf = (file: ProjectFile): MarkerNumbers => ({
  numbering: (file.settings.markerNumbering as MarkerNumbering) || defaultMarkerNumbering(file.project.format),
  symbol: file.settings.markerSymbol || '❦',
});

/** The scheme in force, whether it was chosen or inherited from the format. */
export const markerNumbering = (file: ProjectFile): MarkerNumbering => settingsOf(file).numbering;

/**
 * The markers of a project in story order, each with the position it holds
 * among markers of its own kind — so a chapter is the fourth chapter whether
 * or not there are parts interleaved with it.
 */
export interface PlacedMarker {
  marker: StoryMarker;
  /** 1-based, among the markers of the same kind. */
  position: number;
  /** Where it sits in the story: the index of the unit it is anchored to. */
  unitIndex: number;
  /** "Chapter 4", "ACT II", "IV" — what to draw on it and print at its head. */
  label: string;
  /** Just the number part, for a page that shows the two separately. */
  number: string;
}

/**
 * **A chapter called Prologue, Epilogue or Interlude** (from Ken, 16
 * December, with the Fictionary importer): it prints under that name with no
 * number, and the chapters after it are numbered as though it were not there
 * — *Prologue*, then *Chapter One*.
 */
export const isNamedChapter = (marker: Pick<StoryMarker, 'kind' | 'title'>): boolean =>
  marker.kind === 'chapter' && NAMED_CHAPTER_HEAD.test(marker.title.trim());

export const placedMarkers = (file: ProjectFile): PlacedMarker[] => {
  const order = unitsInStoryOrder(file);
  const indexOf = new Map(order.map((unit, index) => [unit.id as string, index]));
  const { numbering, symbol } = settingsOf(file);

  const inOrder = file.markers
    .filter((marker) => indexOf.has(marker.unitId as string))
    .sort((a, b) => (indexOf.get(a.unitId as string) ?? 0) - (indexOf.get(b.unitId as string) ?? 0));

  const counts = new Map<StoryMarkerKind, number>();
  const numbered = new Map<StoryMarkerKind, number>();
  return inOrder.map((marker) => {
    const position = (counts.get(marker.kind) ?? 0) + 1;
    counts.set(marker.kind, position);
    // "Just a note" is a labelled point rather than a division of the work:
    // it has no noun, so it takes no number either, and what it says is what
    // the writer typed. That is what a milestone of one's own is made of on
    // the Sculptor's canvas (addendum 03 §2). A prologue is a chapter with a
    // name for a number, and neither takes one nor uses one up.
    if (marker.kind === 'note' || isNamedChapter(marker)) {
      return {
        marker,
        position,
        unitIndex: indexOf.get(marker.unitId as string) ?? 0,
        number: '',
        label: marker.kind === 'note' ? marker.title : '',
      };
    }
    const count = (numbered.get(marker.kind) ?? 0) + 1;
    numbered.set(marker.kind, count);
    const number = markerNumber(count, numbering, symbol);
    const noun = markerNoun(marker.kind, file.project.format);
    // A script prints ACT TWO and EPISODE 2 in capitals; a book prints
    // Chapter Two.
    const shouts = marker.kind === 'act' || marker.kind === 'episode';
    const head = shouts ? `${noun} ${number}`.trim().toUpperCase() : `${noun} ${number}`.trim();
    return {
      marker,
      position,
      unitIndex: indexOf.get(marker.unitId as string) ?? 0,
      number,
      // A division with neither noun nor number (a story in an unnumbered
      // collection) has no label at all, its title being drawn beside it.
      label: head,
    };
  });
};

/** The marker anchored to a unit, with its number and label worked out. */
export const placedMarkerForUnit = (file: ProjectFile, unitId: string): PlacedMarker | undefined =>
  placedMarkers(file).find((placed) => (placed.marker.unitId as string) === unitId);

/**
 * A project file's project title and a chapter page's own words, ready to
 * draw. The label is the marker's, and `title` is what the writer named it —
 * both are optional on the page, and a page that shows neither is a device
 * on a blank leaf, which is a real thing books do.
 */
export interface ChapterPageContent {
  label: string;
  title: string;
  epigraph: string;
  /** What the chapter covers (addendum 19 §7); empty on a page without one. */
  summary: string;
  image: { dataUrl: string; name: string; width: number } | null;
  align: 'left' | 'center';
  /**
   * Where the picture sits. Resolved — never `book` — by `chapterLeafContent`,
   * which knows the book's; read alone, a page that defers to the book draws
   * the way every page always has, the picture between the heading and the
   * lines under it.
   */
  template: ChapterTemplate;
  /**
   * How the page is placed, resolved against the book (addendum 20 §9c).
   *
   * Set by `chapterLeafContent`, which knows the book's; **absent** when the
   * content is read alone, and a caller with no placement uses the book's
   * style unchanged — which is what every caller did before page settings
   * existed, so nothing that has not been touched moves.
   */
  placement?: ChapterPlacement;
  /**
   * The layout the opening is drawn with (addendum 20 §14). Resolved by
   * `chapterLeafContent`, which knows the book's and the older `template`
   * spelling; **absent** when the content is read alone, and a caller with
   * none falls back to the template exactly as it always did.
   */
  layout?: ChapterLayoutId;
  /**
   * What the chapter covers, as a list of its own sections (addendum 36).
   *
   * A **reading**, filled by `chapterLeafContent` and only where the book
   * asks for one — so a page read alone carries none and draws none, which
   * is `placement`'s and `layout`'s own shape. Nothing about it is stored:
   * moving a section renumbers this list with nothing run.
   */
  contents?: ChapterContentsLine[];
  /**
   * The words over that list (addendum 36 §10) — the writer's, or the
   * format's own. Resolved by `chapterLeafContent` like everything else here;
   * a page read alone carries none and draws none, so nothing a caller built
   * before this moves.
   */
  contentsHeading?: string;
}

/**
 * One line of a chapter opening's own contents — *1.2  Refraction*.
 *
 * It is `ContentsSection` **without the page**, and the absence is the
 * decision: a chapter leaf is a block that goes *into* the laying, so what
 * page section 1.2 falls on is not known when it is built — and a chapter
 * opening that printed page numbers would be the table of contents said over
 * again at the front of every chapter.
 */
export interface ChapterContentsLine {
  /** "1.1", "1.2" — read from `structureNumbers`, never typed. */
  number: string;
  /** What the writer named the section. May be empty, as it may on the contents page. */
  title: string;
}

/** The three things a page places for itself (addendum 20 §9c). */
export interface ChapterPlacement {
  rule: boolean;
  dropInches: number;
  openingLines: number;
}

export const chapterPageContent = (placed: PlacedMarker): ChapterPageContent => ({
  label: placed.marker.page.showNumber ? placed.label : '',
  title: placed.marker.page.showTitle ? placed.marker.title : '',
  epigraph: placed.marker.page.epigraph,
  summary: placed.marker.page.summary,
  image: placed.marker.page.image,
  align: placed.marker.page.align,
  template: placed.marker.page.template === 'book' ? 'graphic_middle' : placed.marker.page.template,
});

/**
 * The chapter pages a printing should carry, in story order — none at all
 * for a format that has no such thing, or when the printing asks for them to
 * be left out.
 */
export const chapterPagesFor = (
  file: ProjectFile,
  options: { includeChapterPages?: boolean } = {},
): PlacedMarker[] => {
  if (!hasChapterPages(file.project.format)) return [];
  const wanted = options.includeChapterPages ?? file.settings.includeChapterPagesInExport ?? true;
  if (!wanted) return [];
  return placedMarkers(file).filter((placed) => placed.marker.page.include);
};

/** A cap on what can be pasted onto a chapter page: the project is a text file. */
export const MAX_CHAPTER_IMAGE_BYTES = 5 * 1024 * 1024;

/**
 * The contents page a document is bound with (addendum 02 §11, §17).
 *
 * A stack wants a list at the front of it saying what is in the stack, and so
 * does a book. What the list says differs, because what a reader needs from
 * it differs:
 *
 *  - **A series** is a stack of scripts, each numbering from its own page one
 *    (§17), so "page 34" would name three pages at once. Its lines carry how
 *    long each script runs and how far into the stack it begins — the
 *    **sheet**, every leaf of the printing counted from the front.
 *  - **A book** numbers straight through, so its lines carry the page each
 *    chapter opens on, which is what a table of contents has always said.
 */
export type ContentsKind = 'episodes' | 'chapters';

/**
 * A section listed under its chapter on a book that numbers its divisions
 * (addendum 19 §6): the third level, drawn as an indent. Its number is
 * `structureNumbers`', so the contents and the page agree by construction.
 */
export interface ContentsSection {
  /** "1.1", "1.2". */
  number: string;
  title: string;
  /** The page it opens on, as the page itself prints it. */
  page: number;
}

export interface ContentsEntry {
  /** "EPISODE 2", "Chapter 4" — in whatever scheme the project numbers by. */
  label: string;
  /** What the writer named it. May be empty; the label never is. */
  title: string;
  /** How long it runs, in pages. */
  pages: number;
  /**
   * Which sheet of the printing it begins on, counting every leaf from the
   * front — the contents page is sheet one — and pointing at the division's
   * own leaf where it has one, because that is where it begins.
   */
  sheet: number;
  /** The page it opens on, as the page itself prints it. */
  page: number;
  /** The numbered sections under it, on a book that numbers them; empty otherwise. */
  sections: ContentsSection[];
}

export interface ContentsPage {
  kind: ContentsKind;
  /** The work's title, at the head of the page. */
  title: string;
  entries: ContentsEntry[];
}

/**
 * The divisions a contents page would list: a series' episodes, a book's
 * chapters, a short story's sections. Nothing else has one — a screenplay's
 * acts are not a table of contents, they are three marks in one script.
 */
export const contentsDivisions = (file: ProjectFile): PlacedMarker[] => {
  const format = file.project.format;
  if (format !== 'series' && !isProseFormat(format)) return [];
  const kind = defaultMarkerKind(format);
  return placedMarkers(file).filter((placed) => placed.marker.kind === kind);
};

/**
 * Whether this printing carries a contents page: only where there is **more
 * than one** division to list — a contents page naming a single thing is a
 * sheet of paper saying nothing — and only where the printing asked for it.
 */
export const hasContentsPage = (
  file: ProjectFile,
  options: { includeContentsPage?: boolean } = {},
): boolean => options.includeContentsPage !== false && contentsDivisions(file).length > 1;
