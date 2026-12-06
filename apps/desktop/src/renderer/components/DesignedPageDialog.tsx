import { tr } from '../i18n/rich';
import { N_, t } from '../i18n';
import { useEffect, useMemo, useRef, useState } from 'react';
import { SheetInk } from './SheetInk';
import {
  bookFontsOf,
  SHEET,
  FACE_NAMES,
  FACE_NOTES,
  PART_FACES,
  PART_INFO,
  PART_TEMPLATES,
  PART_TEMPLATE_WORDS,
  TITLE_PAGE_OPTIONAL,
  TITLE_TEMPLATES,
  TITLE_TEMPLATE_WORDS,
  bookMetrics,
  bookNames,
  bookPageRows,
  blankPagesAt,
  partBlankOffer,
  setBlankPages,
  bookSettingsOf,
  bookVars,
  chapterPageStyleSchema,
  partArea,
  partChanges,
  partLogo,
  partModeOf,
  partStyleOf,
  partTemplateOf,
  partTemplatePatch,
  partsOf,
  proseStyleBase,
  publisherOf,
  publisherTyped,
  setCopyright,
  setTitlePage,
  titlePageContent,
  titlePageFieldsOf,
  titlePageOf,
  titlePageTyped,
  titlePageShown,
  titleTemplateOf,
  titleTemplatePatch,
  partCarriesOwnWords,
  partTakesBlankBack,
  updatePart,
  type BookPart,
  type PartMode,
  type PartStyle,
  type PartTemplate,
  type ProjectFile,
  type TitlePageElement,
} from '@vcwriter/domain';
import { CitableText } from './citations/CitableText';
import { LineFields } from './LineFields';
import { useModal } from '../use-modal';

import type { Laying } from '../book-typeset';

/**
 * A designed page of the front matter, set on one screen (addendum 20 §9n,
 * from Ken's handoff).
 *
 * It replaces the part dialog's stack of fields for the four pages that are
 * **a block of words on a page of their own** — the half title, the title
 * page, a dedication, an epigraph — which `partPlacement` has called `block`
 * since §7a. Every other kind keeps the old fields, because the three
 * sections here are about placing a block and a page that flows has no block
 * to place.
 *
 * Three decisions carry it.
 *
 * **The mode is a reading.** What the page carries in place of its title —
 * the words, a logotype, a page of art — is `partModeOf`, read off the
 * record, so the tiles cannot disagree with what the page prints. Choosing a
 * tile is putting the picture in or taking it out, never setting a flag
 * beside one.
 *
 * **A template is a height, and the alignment is beside it.** The old five
 * conflated the two, so ranging a page left made it *Custom* though it sat
 * where *Classic* put it. Four heights, one alignment control, and the
 * template still read back rather than stored.
 *
 * **Cancel means cancel.** The room saves as you type and this dialog goes
 * on doing that, because a look is tuned against the sheet beside it (§12a)
 * — so the part as it stood when the screen opened is held, and Cancel puts
 * it back. Done keeps what is there, having already been kept.
 */

type Guides = boolean;

const MODES: ReadonlyArray<{ id: PartMode; label: string; hint: string }> = [
  { id: 'text', label: N_('Title text'), hint: N_('Set in type from the book’s title') },
  { id: 'logo', label: N_('Logotype'), hint: N_('An image in place of the title') },
  { id: 'art', label: N_('Full-page art'), hint: N_('An image fills the whole page') },
];

const ALIGNS: ReadonlyArray<{ id: PartStyle['align']; label: string }> = [
  { id: 'left', label: N_('Left') },
  { id: 'center', label: N_('Centred') },
  { id: 'right', label: N_('Right') },
];

const CASES: ReadonlyArray<{ id: PartStyle['title']['case']; label: string }> = [
  { id: 'as_typed', label: N_('As typed') },
  { id: 'capitals', label: N_('CAPITALS') },
  { id: 'small_caps', label: N_('Small caps') },
];

/**
 * The title page's seven (§16), each saying **where its words come from** —
 * which is the section's whole argument: four are read from somewhere that
 * already held them, two more from the copyright page, and only the
 * contributor is typed here.
 */
const TITLE_ELEMENTS: ReadonlyArray<{
  id: TitlePageElement | 'title' | 'author';
  label: string;
  note: string;
  /** Where a writer changes it, when it is not here. */
  from?: 'book' | 'copyright';
}> = [
  { id: 'title', label: t('Book title'), note: 'from Book settings', from: 'book' },
  { id: 'subtitle', label: t('Subtitle'), note: 'directly below the title' },
  { id: 'author', label: t('Author’s name'), note: 'from Book settings', from: 'book' },
  { id: 'contributor', label: t('Translator or editor'), note: 'another contributor' },
  { id: 'edition', label: t('Edition'), note: 'only if not the first', from: 'copyright' },
  { id: 'publisher', label: t('Publisher name or mark'), note: 'at the foot of the page', from: 'copyright' },
  { id: 'location', label: t('Publisher location'), note: 'city, state or country', from: 'copyright' },
];

export function DesignedPageDialog({
  file,
  part,
  laying,
  onUpdate,
  onClose,
  onPickLogo,
  onPickArt,
  onPickImprint,
  onOpenBookSettings,
  onOpenCopyright,
  onTurn,
}: {
  file: ProjectFile;
  part: BookPart | null;
  laying: Laying | null;
  onUpdate(mutate: (current: ProjectFile) => ProjectFile): void;
  onClose(): void;
  /** Choose a logotype from a file; it joins the library like every picture. */
  onPickLogo(partId: string): void;
  /** Choose the page's art; the same picker, a different home on the part. */
  onPickArt(partId: string): void;
  /** The publisher's mark, on the title page: the same picker, a third home. */
  onPickImprint(partId: string): void;
  onOpenBookSettings(): void;
  /**
   * Open the copyright page's own screen. The publisher, its place and the
   * edition are typed there (§16), so this is a **route rather than a second
   * copy** — §15c's rule, which is what stops two pages naming two
   * publishers.
   */
  onOpenCopyright(): void;
  /** Turn to another page of the book, by its sheet. */
  onTurn(sheet: number): void;
}) {
  const dialog = useModal(part !== null);
  const [guides, setGuides] = useState<Guides>(false);
  /**
   * The part as it stood when the screen opened, so Cancel can put it back.
   * Held in a ref rather than in state: it is not something the screen
   * draws, and re-rendering on every keystroke would keep re-taking it.
   */
  const held = useRef<BookPart | null>(null);
  const openOn = part?.id ?? null;
  useEffect(() => {
    held.current = openOn ? (partsOf(file).find((one) => one.id === openOn) ?? null) : null;
    // Only when the screen opens on a different page: the point is the state
    // it was in **then**, which every later edit must not disturb.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openOn]);

  return (
    <dialog ref={dialog} className="designed-page-dialog" aria-label={part ? t(PART_INFO[part.kind].name) : t('Page')} onClose={onClose}>
      {part ? (
        <Body
          file={file}
          part={part}
          laying={laying}
          guides={guides}
          onGuides={setGuides}
          onUpdate={onUpdate}
          onPickLogo={onPickLogo}
          onPickArt={onPickArt}
          onPickImprint={onPickImprint}
          onOpenBookSettings={onOpenBookSettings}
          onOpenCopyright={onOpenCopyright}
          onTurn={onTurn}
          onCancel={() => {
            const was = held.current;
            if (was) onUpdate((current) => updatePart(current, was.id, was));
            onClose();
          }}
          onClose={onClose}
        />
      ) : null}
    </dialog>
  );
}

function Body({
  file,
  part,
  laying,
  guides,
  onGuides,
  onUpdate,
  onPickLogo,
  onPickArt,
  onPickImprint,
  onOpenBookSettings,
  onOpenCopyright,
  onTurn,
  onCancel,
  onClose,
}: {
  file: ProjectFile;
  part: BookPart;
  laying: Laying | null;
  guides: Guides;
  onGuides(on: Guides): void;
  onUpdate(mutate: (current: ProjectFile) => ProjectFile): void;
  onPickLogo(partId: string): void;
  onPickArt(partId: string): void;
  onPickImprint(partId: string): void;
  onOpenBookSettings(): void;
  onOpenCopyright(): void;
  onTurn(sheet: number): void;
  onCancel(): void;
  onClose(): void;
}) {
  const settings = bookSettingsOf(file);
  const base = proseStyleBase(chapterPageStyleSchema.parse(file.settings.chapterPageStyle ?? {}), settings.size);
  const style = partStyleOf(part, base);
  const template = partTemplateOf(style);
  const titlePage = titlePageOf(file.project, file.settings);
  const mode = partModeOf(part, titlePage.titleImage);
  const changes = partChanges(part, base);
  const names = bookNames(file);
  const partId = part.id;
  /**
   * The title page's own half (§16). Every other designed page ignores it,
   * which is why it is a branch rather than a second dialog: the chrome, the
   * navigator, the guides, the footer and Cancel are the same screen's, and a
   * copy of them would be a second answer to all five.
   */
  const isTitle = part.kind === 'title_page';
  const fonts = bookFontsOf(file);
  /** Whether this page prints words of the writer's own (§17e): a dedication, an epigraph. */
  const ownWords = partCarriesOwnWords(part.kind);
  /**
   * **What those words are called, in one place** (§17e). The field's own
   * label and the tile over it name the same thing, and a tile reading *set in
   * type from the book’s title* over a box holding a dedication is the half
   * title's vocabulary reaching a page it does not describe — the fault §6c
   * removed from seventeen components, in copy rather than in a noun.
   */
  /**
   * **What the words on this page are called**, which must be the same name
   * the field below it carries — §17e's own finding, where a dedication's box
   * was headed in the half title's vocabulary. A page of the writer's own has
   * no name but its own (§19).
   */
  const wordsName =
    part.kind === 'epigraph' ? t('The quotation') : part.kind === 'leaf' ? t('The words') : t('The dedication');
  const modes = useMemo(
    () =>
      MODES.map((one) => {
        if (one.id === 'text' && ownWords) {
          return { ...one, label: t('The words'), hint: t('{wordsName}, set in the book’s own type', { wordsName }) };
        }
        /**
         * **A picture with the words, rather than in place of a title**
         * (§19). On the half title and the title page a logotype stands
         * *instead* of the title, which is what *Logotype* names; on a page
         * of the writer's own there is no title, so the same picture is one
         * that stands with the words — above them or below them, which is
         * Ken's *a graphic at the top… a graphic at the bottom*.
         */
        if (one.id === 'logo' && part.kind === 'leaf') {
          return { ...one, label: t('A picture'), hint: t('A picture above the words, or below them') };
        }
        return one;
      }),
    [ownWords, wordsName, part.kind],
  );
  const plan = useMemo(() => partsOf(file), [file]);
  const fields = titlePageFieldsOf(part);
  const said = titlePageContent(file, part, plan);
  const house = publisherOf(file, plan);
  /**
   * **What a box is bound to.** `titlePageOf` and `publisherOf` are readings
   * *for the page* — they trim and they fall back to the book's own name —
   * so an input bound to one cannot take a trailing space (the space bar
   * does nothing) and shows the fallback as though it were typed. The
   * readings stay: they are what the sheet beside these controls draws.
   */
  const typed = titlePageTyped(file);
  const typedHouse = publisherTyped(plan);
  const arrangement = titleTemplateOf(style);

  /** Switch one of the five optional elements, keeping its words (§15's rule). */
  const show = (element: TitlePageElement, on: boolean) =>
    onUpdate((current) => {
      const now = partsOf(current).find((one) => one.id === partId) ?? part;
      const was = titlePageFieldsOf(now);
      return updatePart(current, partId, { titlePage: { ...was, shows: { ...was.shows, [element]: on } } });
    });

  const writeFields = (patch: Partial<ReturnType<typeof titlePageFieldsOf>>) =>
    onUpdate((current) => {
      const now = partsOf(current).find((one) => one.id === partId) ?? part;
      return updatePart(current, partId, { titlePage: { ...titlePageFieldsOf(now), ...patch } });
    });

  const write = (patch: Partial<PartStyle>) =>
    onUpdate((current) => {
      const now = partsOf(current).find((one) => one.id === partId) ?? part;
      return updatePart(current, partId, { style: { ...partStyleOf(now, base), ...patch } });
    });

  /**
   * What the copyright page holds, written from here (§16d).
   *
   * The publisher, its place and the edition live on **that** record, and
   * this writes it. §16 offered a button through to it instead, on the
   * ground that a value should be named once — but a box here writes the
   * same field, so it *is* named once: one value, two doors, which is what
   * the handoff's *two-way synced* means and what a route cannot give.
   */
  const writeHouse = (patch: { publisher?: string; publisherPlace?: string; edition?: string }) =>
    onUpdate((current) => {
      const page = partsOf(current).find((two) => two.kind === 'copyright');
      if (!page) return current;
      return updatePart(current, page.id, { copyright: setCopyright(page, current, patch as never).copyright });
    });

  /**
   * The control on an element's row. Every one is a **real input**, writing
   * to wherever that value lives — the book's names, this page's own fields,
   * or the copyright page's record.
   *
   * **It is a function that returns markup, never a component** — and that is
   * the whole of a bug Ken hit on the subtitle (*it just kicks me out of the
   * box*). Declared inside `Body`, a component is a **new function identity
   * on every render**, which React reads as a different *type*: it unmounts
   * the old subtree and mounts a fresh one, so the `<input>` a writer is
   * typing into is thrown away and rebuilt at each keystroke and the focus
   * goes with it. Called rather than mounted, the markup is part of `Body`'s
   * own tree, the element is reconciled in place, and the caret stays.
   */
  const elementInput = (id: (typeof TITLE_ELEMENTS)[number]['id']) => {
    if (id === 'title') {
      // A logotype stands in place of the words, so the row says so rather
      // than offering a box the page will not print (§16c).
      if (mode === 'logo') {
        return (
          <div className="dp-element-pair">
            <p className="dp-reads">{t('A logotype stands here. The words are not set.')}</p>
            <button type="button" className="ghost small" onClick={() => onPickLogo(partId)}>
              {t('Another logotype…')}
            </button>
            <button
              type="button"
              className="ghost small"
              onClick={() => onUpdate((current) => updatePart(current, partId, { logoAssetId: null }))}
            >
              {t('Set the title instead')}
            </button>
          </div>
        );
      }
      return (
        <input
          className="dp-serif-input"
          aria-label={t('Book title')}
          placeholder={file.project.title}
          value={typed.title}
          onChange={(event) => onUpdate((current) => setTitlePage(current, { title: event.target.value }))}
        />
      );
    }
    if (id === 'subtitle') {
      return (
        <input
          aria-label={t('Subtitle')}
          placeholder={t('A novel, Stories — or nothing')}
          value={typed.subtitle}
          onChange={(event) => onUpdate((current) => setTitlePage(current, { episode: event.target.value }))}
        />
      );
    }
    if (id === 'author') {
      return (
        <input
          aria-label={t('Author’s name')}
          placeholder={file.project.author}
          value={typed.author}
          onChange={(event) => onUpdate((current) => setTitlePage(current, { author: event.target.value }))}
        />
      );
    }
    if (id === 'contributor') {
      return (
        <div className="dp-element-pair">
          <div className="dp-seg" role="group" aria-label={t('Which contributor')}>
            {(['translator', 'editor'] as const).map((role) => (
              <button
                key={role}
                type="button"
                className={fields.contributorRole === role ? 'on' : ''}
                aria-pressed={fields.contributorRole === role}
                onClick={() => writeFields({ contributorRole: role })}
              >
                {role === 'translator' ? t('Translator') : t('Editor')}
              </button>
            ))}
          </div>
          <input
            aria-label={t('Translator or editor')}
            placeholder={t('Name')}
            value={fields.contributor}
            onChange={(event) => writeFields({ contributor: event.target.value })}
          />
        </div>
      );
    }
    if (id === 'edition') {
      return (
        <input
          aria-label={t('Edition')}
          placeholder={t('Second Edition')}
          value={typedHouse.edition}
          onChange={(event) => writeHouse({ edition: event.target.value })}
        />
      );
    }
    if (id === 'publisher') {
      const asMark = fields.imprintAssetId !== null;
      return (
        <div className="dp-element-pair">
          <div className="dp-seg" role="group" aria-label={t('The publisher as a name or a mark')}>
            <button
              type="button"
              className={asMark ? '' : 'on'}
              aria-pressed={!asMark}
              onClick={() => writeFields({ imprintAssetId: null })}
            >
              {t('Name')}
            </button>
            <button type="button" className={asMark ? 'on' : ''} aria-pressed={asMark} onClick={() => onPickImprint(partId)}>
              {t('Logo')}
            </button>
          </div>
          {asMark ? (
            <button type="button" className="ghost small dp-grow" onClick={() => onPickImprint(partId)}>
              {tr('Another mark… <0>SVG, PNG or PDF</0>', { 0: (s) => <span className="muted">{s}</span> })}
            </button>
          ) : (
            <input
              aria-label={t('Publisher or imprint name')}
              placeholder={bookSettingsOf(file).imprint || t('Imprint name')}
              value={typedHouse.name}
              onChange={(event) => writeHouse({ publisher: event.target.value })}
            />
          )}
        </div>
      );
    }
    return (
      <input
        aria-label={t('Publisher location')}
        placeholder={t('City, State')}
        value={typedHouse.place}
        onChange={(event) => writeHouse({ publisherPlace: event.target.value })}
      />
    );
  };

  /**
   * Where this page falls in the book, for the navigator — a **reading** of
   * the laid pages rather than a number kept anywhere, so adding a page in
   * front of it moves it with nothing run.
   */
  const rows = useMemo(() => (laying ? bookPageRows(laying.laid.pages, laying.blocks) : []), [laying]);
  const at = rows.findIndex((row) => row.partId === partId);
  /** Whether a leaf may be asked for in front of this page, and what it says (§9r). */
  const blankLeaf = partBlankOffer(rows, part);
  const here = at >= 0 ? rows[at] : undefined;
  /**
   * **Where in the book this page stands.** `halfOf` has answered three since
   * plates faced chapters, and this read two — so a page of the writer's own
   * standing between chapter one and chapter two was headed *back matter*,
   * which is a fact about the book and it was wrong (§19).
   */
  // The parts, so a page anchored in front of another reads as being in that
  // page's half of the book rather than in the story (§9aq).
  const where = partArea(part, partsOf(file));
  const half = where === 'front' ? t('front matter') : where === 'story' ? t('the story') : t('back matter');

  /**
   * What goes on the page. A tile is **the act**, not a flag: choosing art
   * or a logotype opens the room's own picker, and choosing the words takes
   * the picture off — the mode is read back from what is there.
   */
  const pick = (want: PartMode) => {
    if (want === mode) return;
    if (want === 'art') {
      onPickArt(partId);
      return;
    }
    if (want === 'logo') {
      // A page of art stands in the way of a logotype, so it goes first.
      if (part.assetId) onUpdate((current) => updatePart(current, partId, { assetId: null }));
      onPickLogo(partId);
      return;
    }
    onUpdate((current) => updatePart(current, partId, { assetId: null, logoAssetId: null }));
  };

  const logo = partLogo(part, titlePage.titleImage);
  const showPlacement = mode !== 'art';
  /**
   * **A logotype replaces the title, not the page** (§16c, from Ken: *the new
   * title page box is not coming through*).
   *
   * On the half title a logotype *is* the whole content, so there is nothing
   * left to set and §9n hid the type with it. On the **title page** it stands
   * where the title would and the subtitle, the author, the contributor and
   * the whole publisher block go on printing — six of the seven — so hiding
   * them made the print draw things the screen would not let anybody reach.
   * Only a page of **art** really has nothing to set: it bleeds to the trim
   * and the words are in the picture.
   */
  const showType = isTitle ? mode !== 'art' : mode === 'text';
  /** The elements, for the same reason: they print under a logotype. */
  const showElements = isTitle && mode !== 'art';
  /**
   * **The step numbers are counted rather than typed** (§9as).
   *
   * Driving a dedication caught two sections both numbered **3** — *3
   * Typography* and *3 The leaves around this page* — because each card wrote
   * its own number while two of the four are conditional, so every
   * combination of `showPlacement` and `showType` had to be got right by hand
   * in four places and one of them was wrong. `step` counts what is actually
   * drawn, in the order it is drawn, so a card added or hidden later cannot
   * make the list disagree with itself.
   */
  const steps = ['what', ...(showPlacement ? ['placement'] : []), ...(showType ? ['type'] : []), 'leaves'];
  const step = (id: string): number => steps.indexOf(id) + 1;

  return (
    <>
      <header className="dp-head">
        <div className="dp-title">
          <strong>{t(PART_INFO[part.kind].name)}</strong>
          <span className="muted small">
            {half} · {here ? t('page {number}', { number: here.counted }) : t('not laid yet')} · {here && here.sheet % 2 === 1 ? t('right-hand page') : t('left-hand page')}
          </span>
        </div>
        <div className="dp-nav">
          <button
            type="button"
            className="ghost"
            aria-label={t('The page before')}
            disabled={!here || here.sheet <= 1}
            onClick={() => here && onTurn(here.sheet - 1)}
          >
            ‹
          </button>
          {/* The **sheet** rather than the printed number: the front matter
              counts in roman and the story in arabic, so *page i of 9* puts
              two numbering systems in one sentence. What it prints is on the
              chip beside the page and in the line under the name. */}
          <span className="muted small">
            {here ? t('Page {sheet} of {rows}', { sheet: here.sheet, rows: rows.length }) : t('Page —')} · {half}
          </span>
          <button
            type="button"
            className="ghost"
            aria-label={t('The page after')}
            disabled={!here || here.sheet >= rows.length}
            onClick={() => here && onTurn(here.sheet + 1)}
          >
            ›
          </button>
        </div>
        <button type="button" className="ghost dp-x" aria-label={t('Close')} onClick={onClose}>
          ×
        </button>
      </header>

      <div className="dp-body">
        <div className="dp-fields">
          <section className="dp-card">
            <h3>
              <span className="dp-num">{step('what')}</span> {isTitle ? t('What’s on the page') : t('What goes on the page')}
              {/* Its own class: `dp-says` names **what is in force** — the
                  arrangement, the template — and a tally is not that. Two
                  things under one name is a second answer waiting to be
                  read. */}
              {showElements ? <span className="muted small dp-tally">{tr('{titlePageShown} of 7 shown', { titlePageShown: titlePageShown(part) })}</span> : null}
            </h3>
            <div className="dp-tiles">
              {modes.map((one) => (
                <button
                  key={one.id}
                  type="button"
                  className={mode === one.id ? 'dp-tile on' : 'dp-tile'}
                  aria-pressed={mode === one.id}
                  onClick={() => pick(one.id)}
                >
                  <strong>{t(one.label)}</strong>
                  <span className="muted small">{t(one.hint)}</span>
                </button>
              ))}
            </div>
            {showElements ? (
              <>
                {/* The handoff's own line. It is the argument for the two
                    boxes below being real: the title and the author are one
                    value with two doors, not two answers. */}
                <p className="muted small dp-sync">{t('Title and author stay in sync with Book settings.')}</p>
                <ul className="dp-elements">
                  {TITLE_ELEMENTS.map((one) => {
                    const required = one.id === 'title' || one.id === 'author';
                    const on = required || fields.shows[one.id as TitlePageElement];
                    return (
                      <li key={one.id} className={on ? 'dp-element' : 'dp-element off'}>
                        <div className="dp-element-head">
                          {required ? (
                            <span className="dp-required">{t('REQUIRED')}</span>
                          ) : (
                            <button
                              type="button"
                              className="dp-switch"
                              role="switch"
                              aria-checked={on}
                              aria-label={t('Show the {label}', { label: t(one.label).toLowerCase() })}
                              onClick={() => show(one.id as TitlePageElement, !on)}
                            >
                              <span className={on ? 'dp-switch-track on' : 'dp-switch-track'} aria-hidden="true">
                                <span />
                              </span>
                            </button>
                          )}
                          <strong>{t(one.label)}</strong>
                          <span className="muted small">{t(one.note)}</span>
                        </div>
                        {on ? elementInput(one.id) : null}
                      </li>
                    );
                  })}
                </ul>
              </>
            ) : (mode === 'text' || (mode === 'logo' && part.kind === 'leaf')) && ownWords ? (
              /**
               * **The words on this page are the writer's** (§17e, from Ken:
               * *when I add a dedication page, it doesn't allow me to actually
               * add any text to it*).
               *
               * It did not, and this is §15c's rule failing in the direction
               * it warns about: the screen that replaced the part dialog
               * carried the half title's and the title page's controls and not
               * this one, so a dedication opened on *Title from the book* — a
               * page offering a writer the book's title and no way to type a
               * dedication, over a page that prints only what they type.
               */
              <label className="field dp-words">
                <span>{wordsName}</span>
                <CitableText
                  file={file}
                  onUpdate={onUpdate}
                  aria-label={t('The words on this page')}
                  rows={4}
                  /* **A placeholder names its own page's question** (§9ar).
                     This was a pair written when two kinds reached it, and a
                     page of your own then arrived prompting *For whom, and
                     why.* — the **dedication's** question, asked of a page
                     that is not one. §17e's own finding in a placeholder
                     rather than a tile. */
                  placeholder={
                    part.kind === 'epigraph'
                      ? t('A line, and who said it.')
                      : part.kind === 'dedication'
                        ? t('For whom, and why.')
                        : t('Whatever this page says.')
                  }
                  value={part.text}
                  onChange={(text) => onUpdate((current) => updatePart(current, part.id, { text }))}
                />
                {/* **A picture stands with the words rather than instead of
                    them** (§19, from Ken: *you can add a graphic at the top,
                    you can add text in it, you can add a graphic at the
                    bottom*). On every other designed page a logotype replaces
                    the title, which is why those three tiles are exclusive;
                    here there is no title to replace, so the picture and the
                    words are one page and the only question is which is on
                    top. Absent until there is a picture, there being nothing
                    to place. */}
                {part.kind === 'leaf' && logo ? (
                  <div className="dp-element-pair">
                    <div className="chips" role="group" aria-label={t('Where the picture stands')}>
                      {[
                        { below: false, label: t('Above the words') },
                        { below: true, label: t('Below the words') },
                      ].map((one) => (
                        <button
                          key={t(one.label)}
                          type="button"
                          className={part.pictureBelow === one.below ? 'chip on' : 'chip'}
                          aria-pressed={part.pictureBelow === one.below}
                          onClick={() => onUpdate((current) => updatePart(current, part.id, { pictureBelow: one.below }))}
                        >
                          {t(one.label)}
                        </button>
                      ))}
                    </div>
                    <button type="button" className="ghost small" onClick={() => onPickLogo(partId)}>
                      {t('Another picture…')}
                    </button>
                    <button
                      type="button"
                      className="ghost small"
                      onClick={() => onUpdate((current) => updatePart(current, partId, { logoAssetId: null }))}
                    >
                      {t('Take the picture off')}
                    </button>
                  </div>
                ) : null}
              </label>
            ) : mode === 'text' ? (
              <div className="dp-slot">
                <div>
                  <span className="dp-label">{t('Title from the book')}</span>
                  <p className="dp-serif">{titlePage.title || names.title}</p>
                </div>
                {/* The title is read-only here because it is the **book's**
                    (§3a): one reading names the book and everything that
                    prints it asks that, so a second box would be a second
                    answer. */}
                <button type="button" className="raised small" onClick={onOpenBookSettings}>
                  {t('Edit in Book settings')}
                </button>
              </div>
            ) : (
              <div className="dp-slot dp-slot-empty">
                {/* **Absent with the reason said** (§16c). A page of art is
                    the one mode where none of the seven print, and a screen
                    that simply drops them leaves a writer looking for a
                    panel they were told they had. */}
                <p className="muted small">
                  {mode === 'logo'
                    ? logo
                      ? t('A logotype stands in place of the title. The words are not set.')
                      : t('No logotype yet.')
                    : isTitle
                      ? t('The picture is the page, edge to edge. None of the seven elements print — the title, the author and the publisher are all in the artwork — so there is nothing here to set. Choose Title text or Logotype to set them.')
                      : t('The picture is the page, edge to edge. Nothing is set over it.')}
                </p>
                <button type="button" className="raised small" onClick={() => (mode === 'logo' ? onPickLogo(partId) : onPickArt(partId))}>
                  {mode === 'logo' ? (logo ? t('Another logotype…') : t('Choose a logotype…')) : part.assetId ? t('Another picture…') : t('Choose a picture…')}
                </button>
              </div>
            )}
          </section>

          {/* Absent rather than greyed on a page of art (§9n): the art bleeds
              to the trim, so there is no block to place and no type to set. */}
          {showPlacement ? (
            <section className="dp-card">
              <h3>
                <span className="dp-num">{step('placement')}</span> Placement
                <span className="muted small dp-says">
                  {isTitle
                    ? arrangement
                      ? t(TITLE_TEMPLATE_WORDS[arrangement].name)
                      : 'Custom · placed by hand'
                    : template
                      ? t(PART_TEMPLATE_WORDS[template].name)
                      : t('Custom · placed by hand')}
                </span>
              </h3>
              {/* The title page's arrangements are a **pair** of heights
                  (§16): a title at a third of the way down says nothing about
                  whether the author is under it or half a page below, so one
                  height cannot name the arrangement. */}
              {isTitle ? (
                <div className="dp-templates">
                  {TITLE_TEMPLATES.map((one) => (
                    <button
                      key={one}
                      type="button"
                      className={arrangement === one ? 'dp-template on' : 'dp-template'}
                      aria-pressed={arrangement === one}
                      title={t(TITLE_TEMPLATE_WORDS[one].says)}
                      onClick={() => write(titleTemplatePatch(one))}
                    >
                      <span className="dp-sheet" aria-hidden="true">
                        <span style={{ top: `${TITLE_TEMPLATE_WORDS[one].drop}%` }} />
                        <span
                          className="dp-sheet-author"
                          style={{ top: `${TITLE_TEMPLATE_WORDS[one].authorDrop ?? TITLE_TEMPLATE_WORDS[one].drop + 12}%` }}
                        />
                      </span>
                      {t(TITLE_TEMPLATE_WORDS[one].name)}
                    </button>
                  ))}
                </div>
              ) : (
              <div className="dp-templates">
                {PART_TEMPLATES.map((one) => (
                  <button
                    key={one}
                    type="button"
                    className={template === one ? 'dp-template on' : 'dp-template'}
                    aria-pressed={template === one}
                    title={t(PART_TEMPLATE_WORDS[one].says)}
                    onClick={() => write(partTemplatePatch(one))}
                  >
                    <span className="dp-sheet" aria-hidden="true">
                      <span style={{ top: `${PART_TEMPLATE_WORDS[one].drop}%` }} />
                    </span>
                    {t(PART_TEMPLATE_WORDS[one].name)}
                  </button>
                ))}
              </div>
              )}
              <label className="field dp-slider">
                <span>
                  {isTitle ? t('Title height') : t('Height on the page')} <strong>{tr('{drop}% down', { drop: style.drop })}</strong>
                </span>
                <input
                  type="range"
                  min={10}
                  max={80}
                  step={1}
                  aria-label={t('Height on the page')}
                  value={style.drop}
                  onChange={(event) => write({ drop: Number(event.target.value) })}
                />
              </label>
              <div className="dp-marks" aria-hidden="true">
                <span>{t('Top')}</span>
                <span>{t('Middle')}</span>
                <span>{t('Bottom')}</span>
              </div>
              {/* **One field, both answers** (§16): a height means the author
                  stands there, and nothing means directly under the title, so
                  there is no mode flag beside the number that could disagree
                  with it. */}
              {isTitle ? (
                <>
                  <div className="dp-row">
                    <span className="dp-row-label">{t('Author')}</span>
                    <div className="dp-seg" role="group" aria-label={t('Where the author stands')}>
                      <button
                        type="button"
                        className={style.authorDrop !== null ? 'on' : ''}
                        aria-pressed={style.authorDrop !== null}
                        onClick={() => write({ authorDrop: style.authorDrop ?? 52 })}
                      >
                        {t('Placed separately')}
                      </button>
                      <button
                        type="button"
                        className={style.authorDrop === null ? 'on' : ''}
                        aria-pressed={style.authorDrop === null}
                        onClick={() => write({ authorDrop: null })}
                      >
                        {t('Right under the title')}
                      </button>
                    </div>
                  </div>
                  {/* Absent rather than greyed where the author has no height
                      of its own: there is nothing for the slider to move. */}
                  {style.authorDrop !== null ? (
                    <label className="field dp-slider">
                      <span>
                        Author height <strong>{tr('{authorDrop}% down', { authorDrop: style.authorDrop })}</strong>
                      </span>
                      <input
                        type="range"
                        min={10}
                        max={85}
                        step={1}
                        aria-label={t('Author height')}
                        value={style.authorDrop}
                        onChange={(event) => write({ authorDrop: Number(event.target.value) })}
                      />
                    </label>
                  ) : null}
                </>
              ) : null}
              <div className="dp-row">
                <span className="dp-row-label">{t('Alignment')}</span>
                <div className="dp-seg" role="group" aria-label={t('Alignment')}>
                  {ALIGNS.map((one) => (
                    <button
                      key={one.id}
                      type="button"
                      className={style.align === one.id ? 'on' : ''}
                      aria-pressed={style.align === one.id}
                      onClick={() => write({ align: one.id })}
                    >
                      {t(one.label)}
                    </button>
                  ))}
                </div>
              </div>
            </section>
          ) : null}

          {showType ? (
            <section className="dp-card">
              <h3>
                <span className="dp-num">{step('type')}</span> Typography
              </h3>
              {/* **The page's own face, above both groups** (§9as). It is the
                  page's rather than either line's — a line that says nothing
                  takes it — so it stood inside the first group only because
                  that group was written first. */}
              <div className="dp-pair">
                <label className="field">
                  <span>{t('Typeface')}</span>
                  <select aria-label={t('Typeface')} value={style.face} onChange={(event) => write({ face: event.target.value as PartStyle['face'] })}>
                    {PART_FACES.map((one) => (
                      <option key={one} value={one}>
                        {one === 'book' ? t('The book’s own face') : `${t(FACE_NAMES[one])} — ${t(FACE_NOTES[one])}`}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              {/**
                * **Two lines of type, in one shape and one glance** (§9as,
                * from Ken: *you should be able to size the text independently.
                * So you can highlight it and make like something big and then
                * have the rest small*).
                *
                * Both halves were built — the first line takes `title` and
                * every line under it takes `line`, and §18 gave the second its
                * controls — and **measured in the real room the two sizes
                * stood 341 pixels apart**, at y=945 and y=1286 in a 900-pixel
                * window, with a case, a style, a tracking, a rule and a switch
                * between them. Neither was on the screen at once, so the pair
                * read as one size for the whole page, which is the report.
                *
                * The first group was **hand-rolled while the second used
                * `LineFields`** — two answers to *what is a line of type* on
                * one card, and the reason they could drift apart. A page that
                * carries its own words now draws both the same way, named,
                * one after the other.
                *
                * The **title page keeps its own group**, and that is a real
                * difference rather than a second answer: there the two lines
                * are the *title* and the *author*, with a subtitle set from
                * the first, so the controls name elements rather than lines
                * (§16d).
                */}
              {ownWords ? (
                <>
                  <LineFields
                    label={t('The first line')}
                    style={style.title}
                    align
                    fonts={fonts}
                    onPatch={(patch) => write({ title: { ...style.title, ...patch } })}
                  />
                  <LineFields
                    label={t('The lines under them')}
                    style={style.line}
                    align
                    fonts={fonts}
                    onPatch={(patch) => write({ line: { ...style.line, ...patch } })}
                  />
                  {/* **Said once, where the pair is** (§9as). A page of your
                      own sets two lines of type and nothing on the screen said
                      so — which is how both of them being settable reads as
                      neither. */}
                  <p className="field-note">
                    {t('The first line and the lines under it are set separately — a heading and the words under it, as big or as small as you like.')}
                  </p>
                </>
              ) : null}
              {ownWords ? null : (
                <>
              <p className="dp-line-head">{t('The title')}</p>
              <div className="dp-pair">
                {/* **The first group is named too** (§18). Looking at the real
                    card caught this room's own finding one room over
                    (addendum 28 §4c): with *the lines under them* labelled
                    below and the title's controls above carrying no heading at
                    all, the first group read as the section's preamble rather
                    than as a line of type anybody could set. Every group of
                    line controls now says which line it is, which is what the
                    chapter page's three have always done. */}
                {/* **It says what it sizes** (from Ken: *there needs to be a
                    font size for the title text*). The control was here and
                    read *Size*, on a panel listing seven elements, beside an
                    *Author size* that named itself — so on a title page the
                    one control a writer goes looking for was the one that
                    would not say what it was for. The case control one row
                    down had been reading `isTitle ? t('Title case') : 'Case'`
                    all along; this is the same rule on the row above it. */}
                <div className="field">
                  <span>{isTitle ? t('Title size') : t('Size')}</span>
                  <div className="dp-step">
                    <button
                      type="button"
                      className="raised small"
                      aria-label={isTitle ? t('Smaller title') : t('Smaller')}
                      onClick={() => write({ title: { ...style.title, size: Math.max(10, style.title.size - 1) } })}
                    >
                      −
                    </button>
                    <input
                      type="number"
                      aria-label={isTitle ? t('Title size in points') : t('Size in points')}
                      min={10}
                      max={72}
                      value={style.title.size}
                      onChange={(event) =>
                        write({ title: { ...style.title, size: Math.min(72, Math.max(10, Number(event.target.value) || style.title.size)) } })
                      }
                    />
                    <button
                      type="button"
                      className="raised small"
                      aria-label={isTitle ? t('Larger title') : t('Larger')}
                      onClick={() => write({ title: { ...style.title, size: Math.min(72, style.title.size + 1) } })}
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>
              {isTitle ? <p className="muted small">{t('The subtitle is set from the title’s size, so it grows with it.')}</p> : null}
              {/* The **author's** own size (§16). It was `line`, shared with
                  the subtitle and the publisher, so setting the author set
                  all three — §7a's running heads on the page in front of
                  them. The subtitle's size is the title's and there is
                  nowhere to type one. */}
              {isTitle ? (
                <div className="dp-pair">
                  <div className="field">
                    <span>{t('Author size')}</span>
                    <div className="dp-step">
                      <button
                        type="button"
                        className="raised small"
                        aria-label={t('Smaller author')}
                        onClick={() => write({ line: { ...style.line, size: Math.max(8, style.line.size - 1) } })}
                      >
                        −
                      </button>
                      <input
                        type="number"
                        aria-label={t('Author size in points')}
                        min={8}
                        max={36}
                        value={style.line.size}
                        onChange={(event) =>
                          write({ line: { ...style.line, size: Math.min(36, Math.max(8, Number(event.target.value) || style.line.size)) } })
                        }
                      />
                      <button
                        type="button"
                        className="raised small"
                        aria-label={t('Larger author')}
                        onClick={() => write({ line: { ...style.line, size: Math.min(36, style.line.size + 1) } })}
                      >
                        +
                      </button>
                    </div>
                  </div>
                </div>
              ) : null}
              <div className="dp-row">
                <span className="dp-row-label">{isTitle ? t('Title case') : t('Case')}</span>
                <div className="dp-seg" role="group" aria-label={isTitle ? t('Title case') : t('Case')}>
                  {CASES.map((one) => (
                    <button
                      key={one.id}
                      type="button"
                      className={style.title.case === one.id ? 'on' : ''}
                      aria-pressed={style.title.case === one.id}
                      onClick={() => write({ title: { ...style.title, case: one.id } })}
                    >
                      {t(one.label)}
                    </button>
                  ))}
                </div>
              </div>
              {isTitle ? (
                <div className="dp-row">
                  <span className="dp-row-label">{t('Author case')}</span>
                  <div className="dp-seg" role="group" aria-label={t('Author case')}>
                    {CASES.map((one) => (
                      <button
                        key={one.id}
                        type="button"
                        className={style.line.case === one.id ? 'on' : ''}
                        aria-pressed={style.line.case === one.id}
                        onClick={() => write({ line: { ...style.line, case: one.id } })}
                      >
                        {t(one.label)}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
              <div className="dp-row">
                <span className="dp-row-label">{t('Style')}</span>
                <button
                  type="button"
                  className={style.title.bold ? 'dp-mark on' : 'dp-mark'}
                  aria-label={t('Bold')}
                  aria-pressed={style.title.bold}
                  onClick={() => write({ title: { ...style.title, bold: !style.title.bold } })}
                >
                  B
                </button>
                <button
                  type="button"
                  className={style.title.italic ? 'dp-mark dp-italic on' : 'dp-mark dp-italic'}
                  aria-label={t('Italic')}
                  aria-pressed={style.title.italic}
                  onClick={() => write({ title: { ...style.title, italic: !style.title.italic } })}
                >
                  I
                </button>
              </div>
              <label className="field dp-slider">
                <span>
                  Letter spacing <strong>{tr('{tracking} em', { tracking: (style.title.tracking / 100).toFixed(2) })}</strong>
                </span>
                <input
                  type="range"
                  min={0}
                  max={40}
                  step={1}
                  aria-label={t('Letter spacing')}
                  value={style.title.tracking}
                  onChange={(event) => write({ title: { ...style.title, tracking: Number(event.target.value) } })}
                />
              </label>
              {isTitle ? (
                <button
                  type="button"
                  className="dp-switch"
                  role="switch"
                  aria-checked={style.subtitleItalic}
                  aria-label={t('Italic subtitle')}
                  onClick={() => write({ subtitleItalic: !style.subtitleItalic })}
                >
                  <span className={style.subtitleItalic ? 'dp-switch-track on' : 'dp-switch-track'} aria-hidden="true">
                    <span />
                  </span>
                  {t('Italic subtitle')}
                </button>
              ) : null}
                </>
              )}
              <button
                type="button"
                className="dp-switch"
                role="switch"
                aria-checked={style.rule}
                aria-label={t('Rule under the title')}
                onClick={() => write({ rule: !style.rule })}
              >
                <span className={style.rule ? 'dp-switch-track on' : 'dp-switch-track'} aria-hidden="true">
                  <span />
                </span>
                {t('Rule under the title')}
              </button>
            </section>
          ) : null}

          {/* **The leaves around this page** — one section rather than two,
              because *what is in front of it* and *what is behind it* are one
              question about one page, and two cards asking it would read as
              two answers.

              In front (§9r, from Ken: *you should be able to enter a blank
              page wherever you want*) is offered on every page here, a page
              that flows included: putting a leaf in front of one is always a
              thing a book may want. Behind (§17d, *there needs to be an option
              to leave the back of the page blank, because it could be a
              printed page on different paper*) is §9i's mechanism asked of a
              part, and is a real choice rather than a convention — which is
              why the sentence under it had to stop stating the old answer as a
              fixed one. It is absent on a page that flows, there being no
              single back to leave. */}
          <section className="dp-card">
            <h3>
              <span className="dp-num">{step('leaves')}</span> The leaves around this page
            </h3>
            {/* **A count rather than a switch** (§9ac, from Ken: *you should
                be able to just put as many pages in between as you want*).
                It was a switch, so there was one leaf per place and no
                second — and a switch over a count can only lie about what is
                there. It reads the **offer**, which says how many stand there
                now and what one more really costs. */}
            {blankLeaf.before.act ? (
              <button
                type="button"
                className="small"
                onClick={() => onUpdate((current) => updatePart(current, part.id, { blankBefore: blankLeaf.pages + 1 }))}
              >
                {blankLeaf.before.act}
              </button>
            ) : null}
            {/* **And one after it where this page ends the book** (§9ao): the
                part has no page after it to hang a leaf on except that one,
                where the record is the book itself — so the act is the general
                one rather than a write to this part's own field. */}
            {blankLeaf.after.act && blankLeaf.after.spot ? (
              <button
                type="button"
                className="small"
                onClick={() => {
                  const spot = blankLeaf.after.spot as string;
                  onUpdate((current) => setBlankPages(current, spot, blankPagesAt(current, spot) + 1));
                }}
              >
                {blankLeaf.after.act}
              </button>
            ) : null}
            {blankLeaf.fewer ? (
              <button
                type="button"
                className="small"
                onClick={() => onUpdate((current) => updatePart(current, part.id, { blankBefore: blankLeaf.pages - 1 }))}
              >
                {blankLeaf.fewer}
              </button>
            ) : null}
            <p className="muted small">
              {blankLeaf.pages === 0
                ? t('No blank page stands in front of this one.')
                : blankLeaf.pages === 1
                  ? t('One blank page stands in front of this one.')
                  : t('{pages} blank pages stand in front of this one.', { pages: blankLeaf.pages })}
            </p>
            {blankLeaf.before.note ? <p className="muted small">{blankLeaf.before.note}</p> : null}
            {blankLeaf.after.note && blankLeaf.after.note !== blankLeaf.before.note ? (
              <p className="muted small">{blankLeaf.after.note}</p>
            ) : null}
            {/* **A part has a front and no back** (§9an): the three surfaces
                that reach this field say the same words, and *after this
                page* is the page's own screen's to answer — **unless this page
                ends the book** (§9ao), where there is no page after it to go
                to and the act stands here. */}
            {!blankLeaf.before.act && blankLeaf.before.refusal ? (
              <p className="muted small">{blankLeaf.before.refusal}</p>
            ) : null}
            {blankLeaf.after.refusal ? <p className="muted small">{blankLeaf.after.refusal}</p> : null}
            {partTakesBlankBack(part.kind) ? (
              <>
                <button
                  type="button"
                  className="dp-switch"
                  role="switch"
                  aria-checked={part.backBlank}
                  aria-label={t('Leave the back of this page blank')}
                  onClick={() => onUpdate((current) => updatePart(current, part.id, { backBlank: !part.backBlank }))}
                >
                  <span className={part.backBlank ? 'dp-switch-track on' : 'dp-switch-track'} aria-hidden="true">
                    <span />
                  </span>
                  {t('Leave the back blank')}
                </button>
                <p className="muted small">
                  {part.backBlank
                    ? // **Said before the press** (§17e, from Ken: *it left
                      // an additional page blank*). Everything after this
                      // page moves on by one, and a page that opens on a
                      // right-hand page may then leave a blank in front of
                      // itself — so the book usually gains two leaves rather
                      // than one. That is the pagination doing what it
                      // should, and a writer who reads it here rather than
                      // counting afterwards is not surprised by it; the rail
                      // lists every leaf, blank or not, with its reason.
                      isTitle
                      ? t('This page takes a right-hand leaf and nothing prints on its reverse, so the copyright page moves to the leaf after it. What follows moves on a page, and a page that opens on a right-hand page may leave another blank in front of it, so the book often gains two leaves. The blanks are counted with the rest, carry no page numbers, and are listed in the rail — which is what a page printed on different paper needs.')
                      : t('This page takes a right-hand leaf and nothing prints on its reverse. What follows moves on a page, and a page that opens on a right-hand page may leave another blank in front of it, so the book often gains two leaves. The blanks are counted with the rest, carry no page numbers, and are listed in the rail — which is what a page printed on different paper needs.')
                    : isTitle
                      ? t('The page after this one prints on its reverse, which by convention is the copyright page.')
                      : t('The page after this one prints on its reverse.')}
                </p>
              </>
            ) : null}
          </section>

          {/* Said rather than hidden (§16): these are not settings, and a
              writer who cannot find a control for them should be told why
              rather than left hunting. The renderer enforces them — the
              recto and the folio are the plan's, not this screen's. */}
          {isTitle ? (
            <p className="dp-locked muted small">
              {t('Set by publishing convention: always a right-hand page, counted in the page total but printed with no page number or running head.')}
            </p>
          ) : null}
        </div>

        <div className="dp-preview">
          <div className="dp-preview-head">
            <span className="dp-label">{t('Preview')}</span>
            <span className="dp-chip">{here && here.folio ? t('Page {folio}', { folio: here.folio }) : t('Unnumbered')}</span>
            <span className="dp-chip">{here && here.sheet % 2 === 1 ? t('Recto') : t('Verso')}</span>
            <button
              type="button"
              className={guides ? 'dp-chip dp-chip-on' : 'dp-chip'}
              aria-pressed={guides}
              onClick={() => onGuides(!guides)}
            >
              {t('Guides')}
            </button>
          </div>
          <Sheet laying={laying} partId={partId} guides={guides} drop={style.drop} />
        </div>
      </div>

      <footer className="dp-foot">
        {/* What the page owes the style it would otherwise take. It counts
            the **resolved** settings rather than the keys in the record, so a
            field set back to its default by hand is not a change. */}
        {/* A missing publisher is **said, never refused** (§16): plenty of
            books are published by nobody in particular, so it is a note about
            what most title pages carry rather than something to fix. */}
        {isTitle && said.publisher.trim().length === 0 && fields.imprintAssetId === null ? (
          <span className="dp-status dp-status-warn">
            {t('No publisher name or mark — fine for self-publishing, but most title pages carry one')}
          </span>
        ) : (
          <span className="dp-status dp-status-on">
            {/* The handoff's own wording on the title page: what the page
                *has* first, and how far it has been taken as a clause after
                it — a page that is complete should say so, not lead with an
                arithmetic nobody asked about. */}
            {isTitle
              ? t('All required elements present')
              : changes > 0
                ? ''
                : where === 'front'
                  ? t('Matches the front-matter style')
                  : where === 'story'
                    ? t('Matches the book’s own style')
                    : t('Matches the back-matter style')}
            {changes > 0
              ? `${isTitle ? ' · ' : ''}${
                  where === 'front'
                    ? changes === 1
                      ? t('1 change from the front-matter style')
                      : t('{count} changes from the front-matter style', { count: changes })
                    : where === 'story'
                      ? changes === 1
                        ? t('1 change from the book’s own style')
                        : t('{count} changes from the book’s own style', { count: changes })
                      : changes === 1
                        ? t('1 change from the back-matter style')
                        : t('{count} changes from the back-matter style', { count: changes })
                }`
              : ''}
          </span>
        )}
        <span className="dp-spacer" />
        <button type="button" className="ghost" onClick={() => onUpdate((current) => updatePart(current, partId, { style: {} }))}>
          {t('Reset to page style')}
        </button>
        <button type="button" className="raised" onClick={onCancel}>
          {t('Cancel')}
        </button>
        <button type="button" className="raised dp-done" onClick={onClose}>
          {t('Done')}
        </button>
      </footer>
    </>
  );
}

/**
 * The page itself, drawn by the **same renderer the book prints with**, so
 * what is on the screen is what is on the paper — the room's rule since the
 * spread was first drawn.
 *
 * The guides are the room's own and nothing about them is stored: the text
 * block from the geometry, and a line at the chosen height, which is the one
 * thing a writer cannot otherwise see themselves setting.
 */
function Sheet({ laying, partId, guides, drop }: { laying: Laying | null; partId: string; guides: boolean; drop: number }) {
  const blocks = useMemo(() => new Map((laying?.blocks ?? []).map((block) => [block.id, block])), [laying]);
  const page = (laying?.laid.pages ?? []).find((one) =>
    one.pieces.some((piece) => {
      const block = blocks.get(piece.blockId);
      return block !== undefined && (block.id === partId || block.partId === partId);
    }),
  );
  if (!laying || !page) return <div className="dp-sheet-box muted small">{t('Setting the page…')}</div>;
  const { pageWidthPx, pageHeightPx } = bookMetrics(laying.geometry);
  const scale = Math.min(1, 570 / pageHeightPx, 420 / pageWidthPx);
  const vars = {
    ...bookVars(laying.context),
    '--bk-page-width': `${pageWidthPx}px`,
    '--bk-page-height': `${pageHeightPx}px`,
  } as React.CSSProperties;
  return (
    <div className="dp-sheet-box" style={{ width: pageWidthPx * scale, height: pageHeightPx * scale }}>
      <div className="layout-spread" style={{ ...vars, transform: `scale(${scale})` }}>
        {/* The page's own markup, every string in it escaped by the builder. */}
        <SheetInk page={page} blocks={blocks} context={laying.context} className="layout-sheet" />
        {guides ? (
          <div className="dp-guides" aria-hidden="true">
            <span
              className="dp-guide-block"
              style={{
                top: `${laying.geometry.margins.top}in`,
                bottom: `${laying.geometry.margins.bottom}in`,
                left: `${page.side === 'recto' ? laying.geometry.margins.inside : laying.geometry.margins.outside}in`,
                right: `${page.side === 'recto' ? laying.geometry.margins.outside : laying.geometry.margins.inside}in`,
              }}
            />
            <span className="dp-guide-line" style={{ top: `${drop}%` }} />
          </div>
        ) : null}
      </div>
    </div>
  );
}
