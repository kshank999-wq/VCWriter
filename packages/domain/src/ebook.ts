import { tx } from './say.js';
import { isFullPageArt } from './chapter-style.js';
import { bookBlocks, partsOf, partHeading, type BookBlock } from './book-plan.js';
import { bookNames, bookSettingsOf } from './book-layout.js';
import { parseInline, type InlineSpan } from './entities/inline.js';
import { bookCitationsOf, type BookCitations } from './citation-style.js';
import { titlePageOf } from './entities/title-page.js';
import { nowIso } from './entities/common.js';
import { ebookRulesFor, type EbookRules } from './ebook-presets.js';
import { ebookCss, ebookMargins, ebookTransferLog, lineStyleAttr, type EbookMargins } from './ebook-style.js';
import { writeZip } from './zip-write.js';
import type { ProjectFile } from './project-file.js';
import type { BookPart, BookSettings, EbookSettings } from './entities/book.js';
import type { Asset } from './entities/asset.js';

/**
 * The eBook (addendum 23).
 *
 * **The book's blocks are the eBook's model.** `bookBlocks` already reads
 * the project into the semantic sequence the Layout room sets — front
 * matter, chapter openings with their leaves, paragraphs with their marks,
 * headings, quotations, scene breaks, figures, plates, back matter — and
 * that is exactly what the spec's *intermediate representation* asks for.
 * So this module is a second reader of the same blocks: where the Layout
 * room measures them into pages at a trim, this writes them as XHTML that
 * the reader's device will flow however it likes. Nothing about a page
 * survives the journey — no folio, no running head, no blank verso, no
 * trim — and the log says so.
 *
 * One package for every store. What differs between stores is checked by
 * the preflight against `ebook-presets.ts`, never built twice here. And
 * the fixed-layout book (`ebook-fixed.ts`, §10) is a third reader — of the
 * *pages* rather than the blocks — that shares everything below the
 * content: the image bank, the cover, the accessibility reading and
 * `finishPackage`, which writes the navigation, the package document, the
 * container and the mimetype for either.
 */

// --------------------------------------------------------------- metadata

export interface EbookMetadata {
  title: string;
  authors: string[];
  language: string;
  identifier: { scheme: 'isbn' | 'uuid'; value: string; urn: string };
  publisher: string;
  published: string;
  description: string;
  rights: string;
  series: { name: string; number: string } | null;
  /** UTC, to the second, as EPUB wants it. */
  modified: string;
}

export type EbookLayout = 'reflowable' | 'fixed';

const splitAuthors = (author: string): string[] =>
  author
    .split(/\s*(?:,|&|\band\b)\s*/i)
    .map((one) => one.trim())
    .filter((one) => one.length > 0);

const isoSeconds = (iso: string): string => `${iso.slice(0, 19)}Z`;

export const ebookMetadataOf = (file: ProjectFile, options: { modified?: string } = {}): EbookMetadata => {
  const settings = bookSettingsOf(file);
  const own: EbookSettings = settings.ebook;
  const titlePage = titlePageOf(file.project, file.settings);
  const isbn = own.isbn.replace(/[^0-9Xx]/g, '');
  return {
    title: bookNames(file).title.trim() || 'Untitled',
    authors: splitAuthors(bookNames(file).author),
    language: own.language.trim() || 'en-US',
    identifier: isbn.length > 0
      ? { scheme: 'isbn', value: isbn, urn: `urn:isbn:${isbn}` }
      : { scheme: 'uuid', value: file.project.id, urn: `urn:uuid:${file.project.id}` },
    publisher: (own.publisher || settings.imprint).trim(),
    published: own.published.trim(),
    description: (own.description || file.project.synopsis || file.project.logline).trim(),
    rights: own.rights.trim(),
    series: own.seriesName.trim().length > 0 ? { name: own.seriesName.trim(), number: own.seriesNumber.trim() } : null,
    modified: isoSeconds(options.modified ?? nowIso()),
  };
};

// ----------------------------------------------------------------- pieces

export interface EpubEntry {
  /** Inside the archive: `OEBPS/text/003-chapter.xhtml`. */
  path: string;
  mediaType: string;
  data: string | Uint8Array;
  /** Written uncompressed; the mimetype must be. */
  stored?: boolean;
  /** Its manifest id; absent for the three files outside the manifest. */
  id?: string;
  properties?: string;
}

export interface EbookSection {
  id: string;
  /** Relative to OEBPS: `text/003-chapter.xhtml`. */
  href: string;
  title: string;
  kind: 'cover' | 'front' | 'body' | 'chapter' | 'back';
  /** On a fixed-layout page: which side of the spread it is (§10). */
  spread?: 'left' | 'right' | 'center';
  /** Read in order but not listed in the contents: an art page, or a chapter's words after one (§13). */
  unlisted?: boolean;
}

export interface EbookImage {
  id: string;
  href: string;
  mediaType: string;
  data: Uint8Array;
  /** As it came, for the preview, which shows the file without unzipping it. */
  dataUrl: string;
  /** The library picture it is, where it is one; the screen edits its description there. */
  assetId: string | null;
  alt: string;
  width: number;
  height: number;
  name: string;
  /** Whether a writer gave it a description. */
  described: boolean;
  /**
   * Whether the book still owes it one (§11): undescribed, and used
   * somewhere the writer did not mark decorative. The preflight asks this
   * rather than `described`, because an ornament needs no words.
   */
  needsDescription: boolean;
}

export interface EbookCover extends EbookImage {
  /** `cover.jpg` — what the file beside the package is called. */
  fileName: string;
}

export interface EbookNavItem {
  href: string;
  title: string;
}

export interface EbookPackage {
  metadata: EbookMetadata;
  rules: EbookRules;
  layout: EbookLayout;
  entries: EpubEntry[];
  sections: EbookSection[];
  images: EbookImage[];
  cover: EbookCover | null;
  /** The contents, as the navigation document lists them. */
  nav: EbookNavItem[];
  /** The book's own margins, for the preview (§12); null on a fixed-layout book. */
  margins: EbookMargins | null;
  /** What was done to the book on the way, one sentence each. */
  log: string[];
  /** `The Lighthouse.epub` */
  fileName: string;
  /** Bytes before compression, for the size checks. */
  size: number;
  /** On a fixed-layout book: how many pages, and how many carry a picture. */
  pages: { count: number; pictured: number; width: number; height: number } | null;
}

export const escapeXml = (value: string): string =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const styledSpan = (span: InlineSpan, inner: string): string => {
  if (!span.bold && !span.italic && !span.underline) return inner;
  const open = `${span.bold ? '<strong>' : ''}${span.italic ? '<em>' : ''}${span.underline ? '<span class="u">' : ''}`;
  const close = `${span.underline ? '</span>' : ''}${span.italic ? '</em>' : ''}${span.bold ? '</strong>' : ''}`;
  return `${open}${inner}${close}`;
};

/**
 * Where a footnote style's markers are linked from and to (addendum 43 §9):
 * the keys cited in the section being written, gathered as its markers are
 * set, so its notes can follow it.
 */
interface NoteSink {
  cites: BookCitations;
  keys: string[];
}

const renderSpans = (spans: InlineSpan[], text: string, sink?: NoteSink | null): string => {
  if (spans.length === 0) return escapeXml(text);
  let before = '';
  return spans
    .map((span) => {
      if (span.citation !== undefined) {
        const said = sink?.cites.inText.get(span.citation);
        if (!said || !sink) return '';
        const key = escapeXml(span.citation);
        if (sink.cites.raised) {
          // A marker linked to its note, and back: EPUB 3's noteref, which
          // most readers open as a pop-up where the reader is.
          const first = !sink.keys.includes(span.citation);
          if (first) sink.keys.push(span.citation);
          return `<sup class="noteref"><a epub:type="noteref" role="doc-noteref" href="#fn-${key}"${first ? ` id="ref-${key}"` : ''}>${escapeXml(said)}</a></sup>`;
        }
        const gap = before.length > 0 && !/[\s(\[“‘—–-]$/.test(before) ? ' ' : '';
        before = said;
        return `${gap}${renderSpans(parseInline(said), said)}`;
      }
      if (span.text.length > 0) before = span.text;
      return styledSpan(span, escapeXml(span.text));
    })
    .join('');
};

/** A section's notes, after its text: each an aside its marker links to, linking back. */
const notesSection = (sink: NoteSink): string => {
  if (sink.keys.length === 0) return '';
  const notes = sink.keys
    .map((key) => {
      const note = sink.cites.notes.get(key);
      if (!note) return '';
      const id = escapeXml(key);
      const mark = /^[0-9a-z]+$/.test(note.marker) ? `${note.marker}.` : note.marker;
      return `<aside epub:type="footnote" role="doc-footnote" id="fn-${id}" class="footnote"><p><a href="#ref-${id}" role="doc-backlink">${escapeXml(mark)}</a> ${renderSpans(parseInline(note.text), note.text)}</p></aside>`;
    })
    .join('\n');
  return `<section class="footnotes" aria-label="Notes">\n<hr class="notes-rule"/>\n${notes}\n</section>`;
};

/**
 * **A line the writer left blank travels too** (addendum 20 §9as, from Ken:
 * *when you skip a line, it doesn't skip a line*).
 *
 * The same decision as the printed page and in the opposite shape: there the
 * blank paragraph was drawn at nought pixels, and here it was **dropped
 * outright** — so a dedication set two lines apart in the book arrived in the
 * eBook with the lines run together, which is one writer's intention lost two
 * different ways. It keeps the gap now and names it, and the stylesheet gives
 * it a line box the way the book does.
 *
 * A blank line at the **top or the foot** is still dropped: that is the edge
 * of a page rather than a gap between two lines, and a reflowable book has no
 * use for air above its first words.
 */
const lines = (text: string, style = '', render: (line: string) => string = escapeXml): string => {
  const all = text.split(/\n/).map((line) => line.trim());
  let from = 0;
  let to = all.length;
  while (from < to && all[from]!.length === 0) from += 1;
  while (to > from && all[to - 1]!.length === 0) to -= 1;
  return all
    .slice(from, to)
    .map((line) => (line.length === 0 ? '<p class="gap"></p>' : `<p${style}>${render(line)}</p>`))
    .join('');
};

/** A file name a filesystem and a zip both take: letters, digits, dashes. */
const LIGATURES: Record<string, string> = { æ: 'ae', Æ: 'AE', ø: 'o', Ø: 'O', œ: 'oe', Œ: 'OE', ß: 'ss', ð: 'd', Ð: 'D', þ: 'th', Þ: 'Th', ł: 'l', Ł: 'L', đ: 'd', Đ: 'D' };

export const safeName = (text: string, fallback = 'book'): string => {
  const slug = text
    // The letters a decomposition leaves alone, spelt out rather than dropped.
    .replace(/[æÆøØœŒßðÐþÞłŁđĐ]/g, (letter) => LIGATURES[letter] ?? letter)
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();
  return slug.length > 0 ? slug : fallback;
};

export const IMAGE_EXTENSIONS: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/svg+xml': 'svg',
};

/** A data URL's bytes and type; null where it is not one this can read. */
export const decodeDataUrl = (url: string): { mediaType: string; bytes: Uint8Array } | null => {
  const match = /^data:([^;,]+);base64,(.*)$/s.exec(url.trim());
  if (!match) return null;
  const mediaType = (match[1] as string).toLowerCase();
  if (!(mediaType in IMAGE_EXTENSIONS)) return null;
  try {
    const binary = atob((match[2] as string).replace(/\s+/g, ''));
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    return { mediaType, bytes };
  } catch {
    return null;
  }
};

const EPUB_TYPES: Record<string, string> = {
  half_title: 'halftitlepage',
  title_page: 'titlepage',
  copyright: 'copyright-page',
  dedication: 'dedication',
  epigraph: 'epigraph',
  foreword: 'foreword',
  preface: 'preface',
  introduction: 'introduction',
  prologue: 'prologue',
  epilogue: 'epilogue',
  afterword: 'afterword',
  acknowledgements: 'acknowledgments',
  glossary: 'glossary',
  about_the_author: 'backmatter',
  also_by: 'backmatter',
};

// ------------------------------------------------------------ the pictures

export interface ImageBank {
  images: EbookImage[];
  /**
   * A picture by a key of the caller's, named in the order first used.
   * `meaningful` false is a decorative use, which asks for no description.
   */
  take(key: string, dataUrl: string, alt: string, name: string, width: number, height: number, described: boolean, meaningful?: boolean): EbookImage | null;
  /** A picture from the library, by asset id; the fallback is the alt where the asset has none. */
  asset(assetId: string | null | undefined, fallbackAlt: string, decorative?: boolean): EbookImage | null;
}

export const imageBank = (assets: ReadonlyMap<string, Asset>, log: string[]): ImageBank => {
  const images: EbookImage[] = [];
  const byKey = new Map<string, EbookImage>();
  const take: ImageBank['take'] = (key, dataUrl, alt, name, width, height, described, meaningful = true) => {
    const known = byKey.get(key);
    if (known) {
      if (meaningful && !known.described) known.needsDescription = true;
      return known;
    }
    const decoded = decodeDataUrl(dataUrl);
    if (!decoded) {
      log.push(tx('The picture "{name}" is in a form an eBook cannot carry and was left out.', { name }));
      return null;
    }
    const index = images.length + 1;
    const image: EbookImage = {
      id: `img-${String(index).padStart(3, '0')}`,
      href: `images/img-${String(index).padStart(3, '0')}.${IMAGE_EXTENSIONS[decoded.mediaType]}`,
      mediaType: decoded.mediaType,
      data: decoded.bytes,
      dataUrl,
      assetId: key.startsWith('asset:') ? key.slice('asset:'.length) : null,
      alt,
      width,
      height,
      name,
      described,
      needsDescription: !described && meaningful,
    };
    images.push(image);
    byKey.set(key, image);
    return image;
  };
  const asset: ImageBank['asset'] = (assetId, fallbackAlt, decorative = false) => {
    if (!assetId) return null;
    const one = assets.get(assetId);
    if (!one || one.kind !== 'image' || one.data.length === 0) {
      log.push(tx('A figure named a picture the library no longer holds and was left out.'));
      return null;
    }
    const described = one.altText.trim().length > 0;
    return take(`asset:${assetId}`, one.data, described ? one.altText.trim() : fallbackAlt, one.name || 'picture', one.width, one.height, described, !decorative);
  };
  return { images, take, asset };
};

/** The cover: the chosen picture, or the project's key art, or none. */
export const coverOf = (
  file: ProjectFile,
  settings: BookSettings,
  assets: ReadonlyMap<string, Asset>,
  metadata: EbookMetadata,
  log: string[],
): EbookCover | null => {
  const coverAssetId = settings.ebook.coverAssetId ?? file.project.posterAssetId ?? null;
  if (!coverAssetId) return null;
  const asset = assets.get(coverAssetId as string);
  const decoded = asset && asset.kind === 'image' ? decodeDataUrl(asset.data) : null;
  if (!asset || !decoded) {
    log.push(tx('The chosen cover is not a picture an eBook can carry and was left out.'));
    return null;
  }
  const extension = IMAGE_EXTENSIONS[decoded.mediaType] as string;
  if (!settings.ebook.coverAssetId) log.push(tx('The project\'s key art stands as the cover, no cover having been chosen.'));
  return {
    id: 'cover-image',
    href: `images/cover.${extension}`,
    mediaType: decoded.mediaType,
    data: decoded.bytes,
    dataUrl: asset.data,
    assetId: asset.id as string,
    alt: `Cover of ${metadata.title}`,
    width: asset.width,
    height: asset.height,
    name: asset.name,
    described: true,
    needsDescription: false,
    fileName: `${safeName(metadata.title)}-cover.${extension}`,
  };
};

// ------------------------------------------------------- the document shell

/** An XHTML content document: escaped, closed, namespaced, the stylesheet linked. */
export const xhtmlDocument = (input: { lang: string; title: string; css: string; body: string; head?: string; bodyClass?: string }): string =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE html>\n<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${escapeXml(input.lang)}" lang="${escapeXml(input.lang)}">\n<head>\n<meta charset="utf-8"/>\n<title>${escapeXml(input.title)}</title>\n${input.head ?? ''}<link rel="stylesheet" type="text/css" href="${input.css}"/>\n</head>\n<body${input.bodyClass ? ` class="${escapeXml(input.bodyClass)}"` : ''}>\n${input.body}\n</body>\n</html>\n`;

/**
 * What the package may truthfully say about its own accessibility (§11).
 * Every claim is read off the package: the modes from whether there are
 * pictures, `alternativeText` only when no picture still owes a
 * description, `displayTransformability` only on a book the reader may
 * reflow, and the summary in words. No conformance claim is made — EPUB
 * Accessibility conformance is a certification of the whole book, which no
 * program that has not read it can give.
 */
export const accessibilityMeta = (images: readonly EbookImage[], cover: EbookCover | null, layout: EbookLayout): string => {
  const pictures = images.length > 0 || cover !== null;
  const allDescribed = images.every((image) => !image.needsDescription);
  const summary =
    layout === 'fixed'
      ? `Fixed layout: every page as laid, which the reader scales rather than reflows. ${pictures ? (allDescribed ? 'Every picture is described.' : 'Some pictures are not described.') : 'No pictures.'}`
      : `Reflowable text with a table of contents and real headings${
          !pictures ? '; no pictures.' : allDescribed ? '; every picture is described.' : '; some pictures are not described.'
        }`;
  return [
    `<meta property="schema:accessMode">textual</meta>`,
    pictures ? `<meta property="schema:accessMode">visual</meta>` : '',
    allDescribed ? `<meta property="schema:accessModeSufficient">textual</meta>` : '',
    `<meta property="schema:accessibilityFeature">tableOfContents</meta>`,
    `<meta property="schema:accessibilityFeature">readingOrder</meta>`,
    `<meta property="schema:accessibilityFeature">structuralNavigation</meta>`,
    layout === 'reflowable' ? `<meta property="schema:accessibilityFeature">displayTransformability</meta>` : '',
    pictures && allDescribed ? `<meta property="schema:accessibilityFeature">alternativeText</meta>` : '',
    `<meta property="schema:accessibilityHazard">none</meta>`,
    `<meta property="schema:accessibilitySummary">${escapeXml(summary)}</meta>`,
  ]
    .filter(Boolean)
    .join('\n');
};

/** One printed page in the navigation's page list: where its marker is, and its number. */
export interface EbookPageTarget {
  href: string;
  label: string;
}

/** The highest page number among the arabic ones, for the EPUB 2 navigation. */
const maxPageNumber = (pages: readonly EbookPageTarget[]): number =>
  pages.reduce((most, page) => (/^\d+$/.test(page.label) ? Math.max(most, Number(page.label)) : most), 0);

/**
 * What a book carrying the print's pages says of them (§28): that it has
 * page-break markers and a page list, and which edition they are the pages
 * of — the print book of the same title.
 */
const printPagesMeta = (pages: readonly EbookPageTarget[], metadata: EbookMetadata): string =>
  pages.length === 0
    ? ''
    : [
        `<meta property="schema:accessibilityFeature">printPageNumbers</meta>`,
        `<meta property="schema:accessibilityFeature">pageBreakMarkers</meta>`,
        `<meta property="schema:accessibilityFeature">pageNavigation</meta>`,
        `<meta property="a11y:pageBreakSource">${escapeXml(`${metadata.title}, print edition`)}</meta>`,
      ].join('\n') + '\n';

export interface PackageDraft {
  metadata: EbookMetadata;
  rules: EbookRules;
  layout: EbookLayout;
  /** The reading order, without the navigation document (added here where it belongs in it). */
  sections: EbookSection[];
  /** The content documents, in the reading order, with their ids. */
  content: EpubEntry[];
  images: EbookImage[];
  cover: EbookCover | null;
  /** What the navigation document lists. */
  nav: EbookNavItem[];
  /** Where the body starts, for the landmarks. */
  firstBody: EbookSection | null;
  /** The navigation document stands in the reading order after the front matter, as a visible contents page. */
  navInSpine: boolean;
  /** The stylesheet: its path under OEBPS and its text. */
  css: { href: string; text: string };
  /**
   * **The book's own margins** (§12), carried so the device preview can draw
   * them rather than inventing a second set. A reflowable file puts them on
   * `body`, and the preview fakes its pagination with CSS columns, where a
   * padding on the container falls outside **all** the columns — so the
   * preview has to put the same numbers on the children, and the two must be
   * the same numbers.
   */
  margins?: EbookMargins | null;
  /** Package-level `rendition:` and other `meta` lines beyond the standard set. */
  extraMeta?: string[];
  /** The print's pages, where the book carries them (§28): the navigation's page list. */
  pageList?: EbookPageTarget[];
  log: string[];
  fileName: string;
  pages: EbookPackage['pages'];
}

/**
 * From the content to the package: the navigation document (and the EPUB 2
 * one where the store wants it), the stylesheet, the pictures, the package
 * document, the container and the mimetype, and the size.
 */
export const finishPackage = (draft: PackageDraft): EbookPackage => {
  const { metadata, rules, layout, images, cover, log } = draft;
  const pageList = draft.pageList ?? [];
  const lang = escapeXml(metadata.language);
  const sections = draft.sections.slice();
  const entries: EpubEntry[] = draft.content.slice();

  const navSection: EbookSection = { id: 'nav', href: 'toc.xhtml', title: 'Contents', kind: 'front' };
  if (draft.navInSpine) {
    const lastFront = sections.reduce((found, section, index) => (section.kind === 'front' ? index : found), -1);
    sections.splice(lastFront + 1, 0, navSection);
  }

  // ---- navigation
  const landmarks = [
    cover ? `<li><a epub:type="cover" href="text/000-cover.xhtml">Cover</a></li>` : '',
    draft.navInSpine ? `<li><a epub:type="toc" href="toc.xhtml">Contents</a></li>` : '',
    draft.firstBody ? `<li><a epub:type="bodymatter" href="${draft.firstBody.href}">${escapeXml(draft.firstBody.title)}</a></li>` : '',
  ]
    .filter(Boolean)
    .join('\n');
  const nav =
    `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE html>\n<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${lang}" lang="${lang}">\n<head>\n<meta charset="utf-8"/>\n<title>Contents</title>\n<link rel="stylesheet" type="text/css" href="${draft.css.href}"/>\n</head>\n<body>\n` +
    `<nav epub:type="toc" id="toc">\n<h1>Contents</h1>\n<ol>\n${draft.nav.map((item) => `<li><a href="${item.href}">${escapeXml(item.title)}</a></li>`).join('\n')}\n</ol>\n</nav>\n` +
    `<nav epub:type="landmarks" hidden="hidden">\n<h1>Landmarks</h1>\n<ol>\n${landmarks}\n</ol>\n</nav>\n` +
    // The print's pages (§28): a reader goes to page 37 as it is in the printed book.
    (pageList.length > 0
      ? `<nav epub:type="page-list" hidden="hidden">\n<h1>Pages</h1>\n<ol>\n${pageList.map((page) => `<li><a href="${page.href}">${escapeXml(page.label)}</a></li>`).join('\n')}\n</ol>\n</nav>\n`
      : '') +
    `</body>\n</html>\n`;
  entries.push({ path: 'OEBPS/toc.xhtml', mediaType: 'application/xhtml+xml', id: 'nav', properties: 'nav', data: nav });

  if (rules.includeNcx) {
    const points = draft.nav
      .map(
        (item, index) =>
          `<navPoint id="np-${index + 1}" playOrder="${index + 1}"><navLabel><text>${escapeXml(item.title)}</text></navLabel><content src="${item.href}"/></navPoint>`,
      )
      .join('\n');
    entries.push({
      path: 'OEBPS/toc.ncx',
      mediaType: 'application/x-dtbncx+xml',
      id: 'ncx',
      data:
        `<?xml version="1.0" encoding="UTF-8"?>\n<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">\n<head>\n<meta name="dtb:uid" content="${escapeXml(metadata.identifier.urn)}"/>\n<meta name="dtb:depth" content="1"/>\n<meta name="dtb:totalPageCount" content="${pageList.length}"/>\n<meta name="dtb:maxPageNumber" content="${maxPageNumber(pageList)}"/>\n</head>\n` +
        `<docTitle><text>${escapeXml(metadata.title)}</text></docTitle>\n<navMap>\n${points}\n</navMap>\n` +
        (pageList.length > 0
          ? `<pageList>\n${pageList
              .map(
                (page, index) =>
                  `<pageTarget id="pt-${index + 1}" type="${/^\d+$/.test(page.label) ? 'normal' : 'front'}" value="${/^\d+$/.test(page.label) ? page.label : index + 1}" playOrder="${draft.nav.length + index + 1}"><navLabel><text>${escapeXml(page.label)}</text></navLabel><content src="${page.href}"/></pageTarget>`,
              )
              .join('\n')}\n</pageList>\n`
          : '') +
        `</ncx>\n`,
    });
  }

  // ---- stylesheet and pictures
  entries.push({ path: `OEBPS/${draft.css.href}`, mediaType: 'text/css', id: 'css', data: draft.css.text });
  for (const image of images) entries.push({ path: `OEBPS/${image.href}`, mediaType: image.mediaType, id: image.id, data: image.data });
  if (cover) entries.push({ path: `OEBPS/${cover.href}`, mediaType: cover.mediaType, id: cover.id, properties: 'cover-image', data: cover.data });

  // ---- the package document
  const creators = metadata.authors
    .map((author, index) => `<dc:creator id="creator-${index + 1}">${escapeXml(author)}</dc:creator>\n<meta refines="#creator-${index + 1}" property="role" scheme="marc:relators">aut</meta>`)
    .join('\n');
  const optional = [
    metadata.publisher ? `<dc:publisher>${escapeXml(metadata.publisher)}</dc:publisher>` : '',
    metadata.published ? `<dc:date>${escapeXml(metadata.published)}</dc:date>` : '',
    metadata.description ? `<dc:description>${escapeXml(metadata.description)}</dc:description>` : '',
    metadata.rights ? `<dc:rights>${escapeXml(metadata.rights)}</dc:rights>` : '',
    metadata.series
      ? `<meta property="belongs-to-collection" id="series">${escapeXml(metadata.series.name)}</meta>\n<meta refines="#series" property="collection-type">series</meta>${
          metadata.series.number ? `\n<meta refines="#series" property="group-position">${escapeXml(metadata.series.number)}</meta>` : ''
        }`
      : '',
    cover ? `<meta name="cover" content="cover-image"/>` : '',
    ...(draft.extraMeta ?? []),
  ]
    .filter(Boolean)
    .join('\n');
  const manifest = entries
    .filter((entry) => entry.id)
    .map(
      (entry) =>
        `<item id="${entry.id}" href="${escapeXml(entry.path.replace(/^OEBPS\//, ''))}" media-type="${entry.mediaType}"${entry.properties ? ` properties="${entry.properties}"` : ''}/>`,
    )
    .join('\n');
  const spine = sections
    .map((section) => `<itemref idref="${section.id}"${section.spread ? ` properties="rendition:page-spread-${section.spread}"` : ''}/>`)
    .join('\n');
  const prefix = layout === 'fixed' ? ' prefix="rendition: http://www.idpf.org/vocab/rendition/#"' : '';
  const opf =
    `<?xml version="1.0" encoding="UTF-8"?>\n<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="pub-id" xml:lang="${lang}"${prefix}>\n` +
    `<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">\n<dc:identifier id="pub-id">${escapeXml(metadata.identifier.urn)}</dc:identifier>\n<dc:title id="title">${escapeXml(metadata.title)}</dc:title>\n${creators}\n<dc:language>${lang}</dc:language>\n<meta property="dcterms:modified">${escapeXml(metadata.modified)}</meta>\n${optional}\n${accessibilityMeta(images, cover, layout)}\n${printPagesMeta(pageList, metadata)}</metadata>\n` +
    `<manifest>\n${manifest}\n</manifest>\n<spine${rules.includeNcx ? ' toc="ncx"' : ''}>\n${spine}\n</spine>\n</package>\n`;

  const container = `<?xml version="1.0" encoding="UTF-8"?>\n<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">\n<rootfiles>\n<rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>\n</rootfiles>\n</container>\n`;

  const all: EpubEntry[] = [
    { path: 'mimetype', mediaType: 'application/epub+zip', data: 'application/epub+zip', stored: true },
    { path: 'META-INF/container.xml', mediaType: 'application/xml', data: container },
    { path: 'OEBPS/content.opf', mediaType: 'application/oebps-package+xml', data: opf },
    ...entries,
  ];

  const encoder = new TextEncoder();
  const size = all.reduce((total, entry) => total + (typeof entry.data === 'string' ? encoder.encode(entry.data).length : entry.data.length), 0);

  return { metadata, rules, layout, entries: all, sections, images, cover, nav: draft.nav, margins: draft.margins ?? null, log, fileName: draft.fileName, size, pages: draft.pages };
};

// ---------------------------------------------------------------- building

interface Draft {
  id: string;
  slug: string;
  title: string;
  kind: EbookSection['kind'];
  epubType: string;
  html: string[];
  /** The citations whose notes follow this section (addendum 43 §9). */
  notes: string[];
  /** The printed pages that begin in this section (§28): each marker's id and number. */
  pages: { id: string; label: string }[];
  /**
   * **A page that is one picture** (addendum 23 §13): the cover, a title page
   * brought in as art, a plate, a chapter's full-page art, an illustrated
   * page inside a story. Its own file, so every reader starts it on a fresh
   * screen, with no margins, the picture as large as the screen allows.
   */
  art?: boolean;
  /** Not in the contents: an art page, or the rest of a chapter after one. */
  unlisted?: boolean;
}

/**
 * **Where a printed page begins** (addendum 43 §28): the block it opens in
 * and how far into that block's words, in characters, with the number the
 * page carries. Worked out by the Layout room from the pages it laid, and
 * handed to the reflowable eBook so its page-break markers stand where the
 * print's pages turn.
 */
export interface PrintPageStart {
  label: string;
  blockId: string;
  /** Characters into the block's words (its spans' text, citations not counted); 0 at its start. */
  at: number;
}

/** A private-use character standing in a block's words for a page break, while the words are set. */
const SENTINEL = 0xe000;

/** The spans with a stand-in character at each offset, so a marker can be set inside the words. */
const markSpans = (spans: InlineSpan[], text: string, offsets: readonly number[]): InlineSpan[] => {
  const source: InlineSpan[] = spans.length > 0 ? spans : [{ text, bold: false, italic: false, underline: false }];
  const out: InlineSpan[] = [];
  let seen = 0;
  let next = 0;
  for (const span of source) {
    if (span.citation !== undefined || span.text.length === 0) {
      out.push(span);
      continue;
    }
    let rest = span.text;
    let start = seen;
    while (next < offsets.length && (offsets[next] as number) < start + rest.length) {
      const cut = (offsets[next] as number) - start;
      if (cut > 0) out.push({ ...span, text: rest.slice(0, cut) });
      out.push({ text: String.fromCharCode(SENTINEL + next), bold: false, italic: false, underline: false });
      rest = rest.slice(cut);
      start += cut;
      next += 1;
    }
    if (rest.length > 0) out.push({ ...span, text: rest });
    seen += span.text.length;
  }
  // An offset at the very end goes after the last word.
  while (next < offsets.length) {
    out.push({ text: String.fromCharCode(SENTINEL + next), bold: false, italic: false, underline: false });
    next += 1;
  }
  return out;
};

/**
 * Build the package: the blocks read into sections, the pictures pulled out
 * of their data URLs, the navigation, the package document and the
 * stylesheet. Deterministic but for `modified`: the same book gives the same
 * files with the same names, so a second export replaces the first cleanly.
 */
export const ebookOf = (
  file: ProjectFile,
  options: {
    modified?: string;
    target?: string;
    /** Where the print's pages begin (§28), from the Layout room: the eBook marks them and lists them. */
    printPages?: readonly PrintPageStart[];
  } = {},
): EbookPackage => {
  const settings = bookSettingsOf(file);
  const rules = ebookRulesFor(options.target ?? settings.ebook.target);
  const metadata = ebookMetadataOf(file, options);
  const titlePage = titlePageOf(file.project, file.settings);
  const log: string[] = [];
  const parts = new Map<string, BookPart>(partsOf(file).map((part) => [part.id, part]));
  const assets = new Map<string, Asset>(file.assets.map((asset) => [asset.id as string, asset]));
  const bank = imageBank(assets, log);
  const figure = (image: EbookImage | null, caption: string, cls: string, decorative = false): string => {
    if (!image) return '';
    const cap = caption.trim().length > 0 ? `<figcaption>${escapeXml(caption.trim())}</figcaption>` : '';
    const img = decorative
      ? `<img src="../${image.href}" alt="" role="presentation"/>`
      : `<img src="../${image.href}" alt="${escapeXml(image.alt)}"/>`;
    return `<figure class="${cls}">${img}${cap}</figure>`;
  };

  const cover = coverOf(file, settings, assets, metadata, log);

  // ---- the sections, from the blocks
  const drafts: Draft[] = [];
  let current = null as Draft | null;
  let chapters = 0;
  let opening: string | null = null;
  const openingClass = settings.opening === 'small_caps' ? ' opens-small-caps' : settings.opening === 'drop_cap' ? ' opens-drop' : '';
  const ornament = settings.ornament.trim() || '* * *';
  /**
   * **The body's size, which every other size is said against** (§12). A
   * reflowable book leaves the size to the reader, so what travels is the
   * ratio — a fourteen-point heading in an eleven-point book is a quarter
   * again as big as the body, whatever the body turns out to be.
   */
  const bodyPt = settings.size > 0 ? settings.size : 11;
  const begin = (draft: Omit<Draft, 'html' | 'notes' | 'pages'>) => {
    current = { ...draft, html: [], notes: [], pages: [] };
    drafts.push(current);
    return current;
  };
  const body = () => {
    if (!current) {
      current = begin({ id: 'body', slug: 'body', title: metadata.title, kind: 'body', epubType: 'bodymatter' });
      opening = openingClass;
    }
    return current;
  };
  /** A picture as a whole screen, centred, as large as it will go without cropping. */
  const artPage = (image: EbookImage, alt: string): string =>
    `<div class="art-page"><img src="../${image.href}" alt="${escapeXml(alt)}"/></div>`;
  /**
   * **A picture that is a page, as a page of its own** (§13, from Ken: *it
   * double publishes the name instead of using the cover art to the edges …
   * the illustrations … fill the borders*). Where the section it lands in has
   * nothing yet, the section becomes the art page; otherwise the art gets a
   * file of its own and the words after it carry on in another, so the art
   * always starts and ends a screen. Returns the section the words go on in.
   */
  let artCount = 0;
  const placeArt = (image: EbookImage, alt: string): void => {
    const into = current as Draft | null;
    if (into && into.html.length === 0) {
      into.html.push(artPage(image, alt));
      into.art = true;
      return;
    }
    artCount += 1;
    const resume = into;
    const art = begin({ id: `art-${String(artCount).padStart(3, '0')}`, slug: 'art', title: resume?.title ?? metadata.title, kind: resume?.kind ?? 'body', epubType: resume?.epubType ?? 'bodymatter', art: true, unlisted: true });
    art.html.push(artPage(image, alt));
    if (resume) {
      begin({ id: `${resume.id}-${artCount}`, slug: resume.slug, title: resume.title, kind: resume.kind, epubType: resume.epubType, unlisted: true });
    } else {
      current = null;
    }
  };

  const cites = bookCitationsOf(file);

  /**
   * **The print's page numbers** (§28). Each page that begins in a block is a
   * marker there: at its start, or among its words where a page turns inside
   * a paragraph. A page that begins on something the eBook does not carry —
   * a blank leaf, the contents — is marked at the next thing it does.
   */
  const pageStarts = new Map<string, PrintPageStart[]>();
  for (const start of options.printPages ?? []) pageStarts.set(start.blockId, [...(pageStarts.get(start.blockId) ?? []), start]);
  for (const list of pageStarts.values()) list.sort((a, b) => a.at - b.at);
  const usedIds = new Set<string>();
  const pageMarker = (start: PrintPageStart, draft: Draft): string => {
    let id = `page-${safeName(start.label, 'n')}`;
    for (let n = 2; usedIds.has(id); n += 1) id = `page-${safeName(start.label, 'n')}-${n}`;
    usedIds.add(id);
    draft.pages.push({ id, label: start.label });
    return `<span epub:type="pagebreak" role="doc-pagebreak" id="${id}" aria-label="${escapeXml(start.label)}"></span>`;
  };
  /** Pages waiting for something to be marked on. */
  let waiting: PrintPageStart[] = [];
  const TEXTUAL = new Set(['paragraph', 'heading', 'blockquote']);
  /** The pages that turn inside a block's words, set where they turn. */
  const inside = (block: BookBlock): PrintPageStart[] =>
    TEXTUAL.has(block.kind) ? (pageStarts.get(block.id) ?? []).filter((start) => start.at > 0) : [];

  /** The words of a block, its citations linked to the notes of the section they land in, its page turns marked. */
  const words = (block: BookBlock, draft: Draft): string => {
    const turns = inside(block);
    if (turns.length === 0) return renderSpans(block.spans, block.text, cites ? { cites, keys: draft.notes } : null);
    const set = renderSpans(markSpans(block.spans, block.text, turns.map((one) => one.at)), block.text, cites ? { cites, keys: draft.notes } : null);
    return set.replace(/[\uE000-\uF8FF]/g, (mark) => {
      const start = turns[mark.charCodeAt(0) - SENTINEL];
      return start ? pageMarker(start, draft) : '';
    });
  };

  const partOf = (block: BookBlock): BookPart | undefined => (block.partId ? parts.get(block.partId) : undefined);

  // An id must be an XML name: the default parts are named `default:kind`,
  // and a colon is not a character an id may carry.
  const partKey = (part: BookPart): string => `part-${safeName(part.id)}`;

  for (const block of bookBlocks(file)) {
    const part = partOf(block);
    // The pages that begin at this block's start, and any still waiting for one.
    waiting = [...waiting, ...(pageStarts.get(block.id) ?? []).filter((start) => start.at === 0 || !TEXTUAL.has(block.kind))];
    if (part && (!current || current.id !== partKey(part))) {
      if (part.kind === 'contents') {
        log.push(tx('The contents page is the navigation document, which readers also show as their own table of contents.'));
        current = null;
        continue;
      }
      if (part.kind === 'index') {
        log.push(tx('The index was left out: it is a list of page numbers, and a reflowable book has no pages.'));
        current = null;
        continue;
      }
      const front = block.numbering === 'roman';
      begin({
        id: partKey(part),
        slug: safeName(part.kind.replace(/_/g, '-')),
        title: partHeading(part, file),
        // An art page is wherever it stands: facing a chapter it is body
        // matter, otherwise the half the writer put it in.
        kind: part.kind === 'plate' && part.beforeMarkerId ? 'body' : front ? 'front' : 'back',
        epubType:
          part.kind === 'plate' ? (part.beforeMarkerId ? 'bodymatter' : front ? 'frontmatter' : 'backmatter') : (EPUB_TYPES[part.kind] ?? (front ? 'frontmatter' : 'backmatter')),
      });
    } else if (part && current && current.id === partKey(part) && (part.kind === 'contents' || part.kind === 'index')) {
      continue;
    }
    if (!part && current && (current.kind === 'front' || current.kind === 'back') && block.kind !== 'chapter_opening') {
      // A body block after front matter, in a book with no chapter markers.
      current = null;
    }

    const markedIn = current as Draft | null;
    const markedAt = markedIn ? markedIn.html.length : 0;
    switch (block.kind) {
      case 'half_title': {
        const whole = block.assetId ? bank.asset(block.assetId, titlePage.title || metadata.title) : null;
        if (whole) {
          placeArt(whole, titlePage.title || metadata.title);
          break;
        }
        current?.html.push(`<h1 class="book-title">${escapeXml(titlePage.title || metadata.title)}</h1>`);
        break;
      }
      case 'title_page': {
        // A title page brought in whole as art (addendum 20 §8) is the
        // picture alone, the whole screen; the words are in it.
        const whole = block.assetId ? bank.asset(block.assetId, titlePage.title || metadata.title) : null;
        if (whole) {
          placeArt(whole, titlePage.title || metadata.title);
          break;
        }
        const art = titlePage.titleImage
          ? figure(bank.take('title-art', titlePage.titleImage, titlePage.title || metadata.title, 'title art', 0, 0, true), '', 'title-art')
          : `<h1 class="book-title">${escapeXml(titlePage.title || metadata.title)}</h1>`;
        const subtitle = (titlePage.episode ?? '').trim().length > 0 ? `<p class="subtitle">${escapeXml(titlePage.episode)}</p>` : '';
        const author = metadata.authors.length > 0 ? `<p class="author">${escapeXml(metadata.authors.join(', '))}</p>` : '';
        const imprint = metadata.publisher ? `<p class="imprint">${escapeXml(metadata.publisher)}</p>` : '';
        current?.html.push(`${art}${subtitle}${author}${imprint}`);
        break;
      }
      case 'copyright': {
        const text = block.text.trim().length > 0 ? block.text : metadata.rights || `Copyright © ${metadata.authors.join(', ')}`.trim();
        current?.html.push(`<div class="copyright">${lines(text)}</div>`);
        break;
      }
      case 'part_opening': {
        /**
         * **A designed page's own type travels** (§12, from Ken: *the
         * formatting is all messed up compared to what the layout has*).
         * §18 made the words of a dedication, an epigraph, a page of the
         * writer's own and every prose part a `LineStyle` the writer sets,
         * and the eBook drew all of them in one fixed size — so a foreword
         * set at ten point ranged left read as a centred heading's sibling.
         * The sizes are shares of the body, so the reader's own size still
         * rules (`lineCss`).
         */
        const own = block.partStyle;
        if (block.display) {
          const words = lineStyleAttr(own?.line, bodyPt, settings.fonts);
          const ranged = own?.align ? ` style="text-align:${own.align}"` : '';
          // A page of words cites too (addendum 43 §13): an epigraph's source.
          const draft = current as Draft | null;
          const said = (line: string) => (cites && draft ? renderSpans(parseInline(line), line, { cites, keys: draft.notes }) : escapeXml(line));
          current?.html.push(`<div class="words"${ranged}>${lines(block.text, words, said)}</div>`);
        } else {
          current?.html.push(
            `<h1 class="part-title"${lineStyleAttr(own?.title, bodyPt, settings.fonts)}>${escapeXml(block.title ?? current.title)}</h1>`,
          );
        }
        break;
      }
      case 'plate': {
        // An art page (§13): the picture is the page. A caption keeps the
        // figure, since words under it need the margins a page of art has not.
        const image = bank.asset(block.assetId, block.caption ?? '');
        if (image && !(block.caption ?? '').trim()) placeArt(image, image.alt);
        else current?.html.push(figure(image, block.caption ?? '', 'plate'));
        break;
      }
      // A blank leaf is a fact about a page (§9i), and nothing about a page
      // survives into a reflowable book — the log has said so since phase 1.
      case 'blank':
        break;
      case 'chapter_opening': {
        chapters += 1;
        const leaf = block.chapter;
        const label = leaf?.label ?? '';
        const name = leaf?.title ?? block.title ?? '';
        const title = name || label || `Chapter ${chapters}`;
        const id = `chapter-${String(chapters).padStart(3, '0')}`;
        /**
         * **Full-page art opens the chapter as the Layout opens it** (addendum
         * 19 §7, §13 here; from Ken: *it double publishes the name instead of
         * using the cover art*): the art is a whole screen of its own, and the
         * title, which the art already carries, is not printed again under
         * it. The heading stays in the file — the contents and a reader who
         * cannot see the picture still have it — but is not drawn, which is
         * what the printed book does.
         */
        const art = leaf && isFullPageArt(leaf) && leaf.image
          ? bank.take(`device:${id}`, leaf.image.dataUrl, leaf.image.name || 'chapter art', leaf.image.name || 'art', 0, 0, false, false)
          : null;
        if (art) {
          const page = begin({ id: `${id}-art`, slug: 'chapter-art', title, kind: 'chapter', epubType: 'chapter', art: true, unlisted: true });
          page.html.push(artPage(art, title));
        }
        const draft = begin({
          id,
          slug: 'chapter',
          title,
          kind: 'chapter',
          epubType: 'chapter',
        });
        const drawn = art ? ' titled-by-art' : '';
        const head =
          label && name
            ? `<h1 class="chapter-title${drawn}"><span class="chapter-label">${escapeXml(label)}</span><br/><span class="chapter-name">${escapeXml(name)}</span></h1>`
            : `<h1 class="chapter-title${drawn}">${escapeXml(title)}</h1>`;
        draft.html.push(head);
        if (leaf?.image && !art) {
          // A chapter device is an ornament: it asks for no description.
          const device = bank.take(`device:${draft.id}`, leaf.image.dataUrl, leaf.image.name || 'chapter device', leaf.image.name || 'device', 0, 0, false, false);
          if (device) draft.html.push(`<p class="device"><img src="../${device.href}" alt="" role="presentation"/></p>`);
        }
        if (leaf?.epigraph.trim()) draft.html.push(`<blockquote class="epigraph">${lines(leaf.epigraph)}</blockquote>`);
        if (leaf?.summary.trim()) draft.html.push(`<p class="summary">${escapeXml(leaf.summary.trim())}</p>`);
        // What the chapter covers (addendum 36). A real `<ol>` rather than
        // lines of text, because this is a list to a reading system as well
        // as to the eye, and its numbers are the book's own — so they are
        // written rather than counted by the list.
        if (leaf?.contents?.length) {
          const words = (leaf.contentsHeading ?? '').trim();
          // The heading is a paragraph rather than an `<h2>`: a reading
          // system builds its navigation from the headings, and *In this
          // chapter* is not a division of the book.
          if (words) draft.html.push(`<p class="chapter-contents-head">${escapeXml(words)}</p>`);
          const rows = leaf.contents
            .map((line) => `<li>${escapeXml([line.number, line.title.trim()].filter(Boolean).join('  '))}</li>`)
            .join('');
          draft.html.push(`<ul class="chapter-contents">${rows}</ul>`);
        }
        opening = openingClass;
        break;
      }
      case 'paragraph': {
        const draft = body();
        const first = opening !== null ? ` first${opening}` : '';
        opening = null;
        const align = block.align ? ` ${block.align}` : '';
        let inset = '';
        if (block.inset) {
          const image = bank.asset(block.inset.assetId, block.inset.caption || 'figure', block.inset.decorative);
          if (image) {
            const cap = block.inset.caption.trim() ? `<span class="cap">${escapeXml(block.inset.caption.trim())}</span>` : '';
            const img = block.inset.decorative ? `<img src="../${image.href}" alt="" role="presentation"/>` : `<img src="../${image.href}" alt="${escapeXml(image.alt)}"/>`;
            inset = `<span class="inset inset-${block.inset.place}" style="width:${Math.round(block.inset.span * 100)}%">${img}${cap}</span>`;
          }
        }
        // The page's own words where this paragraph belongs to a designed
        // part (§18), the story's own type otherwise.
        const own = lineStyleAttr(block.partStyle?.line, bodyPt, settings.fonts);
        draft.html.push(`<p class="p${first}${align}"${own}>${inset}${words(block, draft)}</p>`);
        break;
      }
      case 'heading': {
        const draft = body();
        /**
         * **A heading that opens a page opens it here too** (§13, from Ken:
         * *it also doesn't start a new chapter on another page … it doesn't
         * center the titles like it does in the layout*). In the Layout it
         * is a chapter inside a story (addendum 22 §6): a fresh page, the
         * number centred in the book's chapter-number type, dropped down the
         * page, and the first line after it opened the way a chapter's is.
         */
        if (block.starts !== 'none') {
          draft.html.push(`<h2 class="section-open">${words(block, draft)}</h2>`);
          opening = openingClass;
          break;
        }
        draft.html.push(`<h2 class="heading">${words(block, draft)}</h2>`);
        break;
      }
      case 'blockquote': {
        const draft = body();
        draft.html.push(`<blockquote><p>${words(block, draft)}</p></blockquote>`);
        break;
      }
      case 'scene_break':
        // A separator that reads as one, never an empty paragraph or three.
        current?.html.push(`<p class="break" role="separator" aria-label="Scene break">${escapeXml(ornament)}</p>`);
        opening = null;
        break;
      case 'figure': {
        const image = bank.asset(block.assetId, block.caption ?? 'figure', block.decorative);
        // An illustrated page inside the story (§13): in the Layout the
        // picture is the page, so here it is a screen of its own.
        if (block.display && image && !(block.caption ?? '').trim()) {
          body();
          placeArt(image, block.decorative ? '' : image.alt);
          break;
        }
        body().html.push(figure(image, block.caption ?? '', 'figure', block.decorative));
        break;
      }
      case 'contents':
      case 'index':
        break;
      default:
        break;
    }
    // The block's start pages, before the first thing it set; where it set
    // nothing, they wait for the next block that does.
    const landed = current as Draft | null;
    if (landed && waiting.length > 0) {
      const fresh = landed !== markedIn;
      const at = fresh ? 0 : markedAt;
      if (landed.html.length > at) {
        landed.html.splice(at, 0, waiting.map((start) => pageMarker(start, landed)).join(''));
        waiting = [];
      }
    }
  }
  // Pages after the last words (a blank leaf at the end) stand at the end of the last section.
  const lastDraft = drafts[drafts.length - 1];
  if (lastDraft && waiting.length > 0) lastDraft.html.push(waiting.map((start) => pageMarker(start, lastDraft)).join(''));

  const kept = drafts.filter((draft) => draft.html.join('').trim().length > 0);
  const sections: EbookSection[] = [];
  const content: EpubEntry[] = [];

  if (cover) {
    sections.push({ id: 'cover', href: 'text/000-cover.xhtml', title: 'Cover', kind: 'cover' });
    content.push({
      path: 'OEBPS/text/000-cover.xhtml',
      mediaType: 'application/xhtml+xml',
      id: 'cover',
      data: xhtmlDocument({
        lang: metadata.language,
        title: 'Cover',
        css: '../css/book.css',
        bodyClass: 'art',
        // Centred on the screen like any page of art (§13, §14): whole,
        // never cropped, as large as the screen allows.
        body: `<section epub:type="cover" id="cover"><div class="art-page"><img class="cover" src="../${cover.href}" alt="${escapeXml(cover.alt)}"/></div></section>`,
      }),
    });
  }
  const pageList: EbookPageTarget[] = [];
  kept.forEach((draft, index) => {
    const href = `text/${String(index + 1).padStart(3, '0')}-${draft.slug}.xhtml`;
    sections.push({ id: draft.id, href, title: draft.title, kind: draft.kind, ...(draft.unlisted ? { unlisted: true } : {}) });
    for (const page of draft.pages) pageList.push({ href: `${href}#${page.id}`, label: page.label });
    content.push({
      path: `OEBPS/${href}`,
      mediaType: 'application/xhtml+xml',
      id: draft.id,
      data: xhtmlDocument({
        lang: metadata.language,
        title: draft.title,
        css: '../css/book.css',
        bodyClass: draft.art ? 'art' : undefined,
        body:
          `<section epub:type="${draft.epubType}" id="${draft.id}">\n${draft.html.join('\n')}\n</section>` +
          (cites ? notesSection({ cites, keys: draft.notes }) : ''),
      }),
    });
  });

  log.unshift(...ebookTransferLog(file));

  const listed = sections.filter((section) => section.kind !== 'cover' && !section.unlisted);
  return finishPackage({
    metadata,
    rules,
    layout: 'reflowable',
    sections,
    content,
    images: bank.images,
    cover,
    nav: listed.map((section) => ({ href: section.href, title: section.title })),
    firstBody: sections.find((section) => section.kind === 'chapter' || section.kind === 'body') ?? null,
    navInSpine: true,
    // **The book's own stylesheet** (§12): the margins as the proportions
    // they are, the face, the alignment, the indent and the hyphenation the
    // writer set — where this was one fixed sheet of literal numbers that had
    // never heard of the book.
    css: { href: 'css/book.css', text: ebookCss(file) },
    margins: ebookMargins(file),
    log,
    fileName: `${safeName(metadata.title)}.epub`,
    pages: null,
    pageList,
  });
};

/** The package as bytes: the mimetype first and stored, the rest deflated. */
export const epubBytes = async (pkg: EbookPackage): Promise<Uint8Array> => {
  const encoder = new TextEncoder();
  const at = new Date(pkg.metadata.modified);
  return writeZip(
    pkg.entries.map((entry) => ({
      path: entry.path,
      data: typeof entry.data === 'string' ? encoder.encode(entry.data) : entry.data,
      ...(entry.stored ? { stored: true } : {}),
    })),
    Number.isNaN(at.getTime()) ? new Date(0) : at,
  );
};
