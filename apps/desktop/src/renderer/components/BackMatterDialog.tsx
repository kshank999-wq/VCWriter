import { tr } from '../i18n/rich';
import { N_, t } from '../i18n';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { SheetInk } from './SheetInk';
import {
  bookFontsOf,
  APPENDIX_LABELS,
  APPENDIX_LABEL_WORDS,
  AUTHOR_LINKS,
  CITATION_STYLES,
  CITATION_STYLE_WORDS,
  EXTRA_KINDS,
  EXTRA_WORDS,
  TERM_STYLES,
  TERM_STYLE_WORDS,
  addGraphic,
  appendixLabel,
  appendixOf,
  bibliographyOf,
  describeWorklist,
  dropImportedEntry,
  importPagesInto,
  importTextInto,
  indexWorklist,
  pageImportOffer,
  readBackMatterText,
  textImportOffer,
  type ReadBackMatter,
  type ReadPage,
  extraHeading,
  extraWarning,
  glossaryOf,
  pullFromText,
  pullOffer,
  readerExtraOf,
  styleReaches,
  type Source,
  AUTHOR_LINK_WORDS,
  AUTHOR_PHOTO_PLACES,
  AUTHOR_PHOTO_SHAPES,
  BACK_SINKS,
  FACE_NAMES,
  FACE_NOTES,
  PART_FACES,
  PART_INFO,
  aboutAuthorOf,
  acknowledgementsOf,
  authorNameOf,
  backMatterStatus,
  backSinkOf,
  bookMetrics,
  bookSettingsOf,
  bookVars,
  chapterPageStyleSchema,
  isBackMatterPage,
  partChanges,
  partStyleOf,
  partPlacement,
  partsOf,
  proseStyleBase,
  sinkPatch,
  updatePart,
  wordsIn,
  type BookPart,
  type PartStyle,
  type ProjectFile,
  REFERENCE_STYLE_NAMES,
  citationSettingsOf,
  referenceBibliography,
  partHeading,
} from '@vcwriter/domain';
import { CitableText } from './citations/CitableText';
import { readPdfPages } from '../read-vector';
import { LineFields } from './LineFields';
import { useModal } from '../use-modal';

import type { Laying } from '../book-typeset';

/**
 * **A back-matter page, on one screen** (addendum 20 §17, from Ken's handoff
 * for seven of them).
 *
 * The handoff asks for one shell with a page-specific first section, and says
 * why: *identical in structure to the Half title and Title page panels*. So
 * sections **2 and 3 are written once here** and every page gets them — the
 * heading and the page style are the same questions whatever the page is
 * about, and a copy per page would be seven answers to *how deep is
 * Standard*.
 *
 * What each page owns is section 1, which is `Card` below plus a branch. The
 * two built here are the two that were already prose parts: the
 * acknowledgements and *About the author*.
 *
 * Everything sections 2 and 3 set is `partStyleOf` — the heading's line, the
 * alignment, the rule and the body's size since §7a, and the sink, the
 * the folio and the recto added for this. **Reset to page style
 * clears the override and never the content**, which falls out of the style
 * and the words being two different fields.
 */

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

export function BackMatterDialog({
  file,
  part,
  laying,
  onUpdate,
  onClose,
  onPickPhoto,
  pictures,
  onTurn,
}: {
  file: ProjectFile;
  part: BookPart | null;
  laying: Laying | null;
  onUpdate(mutate: (current: ProjectFile) => ProjectFile): void;
  onClose(): void;
  /** The author's photograph, through the room's own picker. */
  onPickPhoto(partId: string): void;
  /** Step to another back-matter page, by its part id. */
  onTurn(partId: string): void;
  /**
   * The room's own picture panel for this page (§19a, from Ken: *on the
   * reader's extra page there needs to be the ability to add a picture*) — a
   * slot, so there is one implementation of *cut a picture into these words*
   * rather than a second one written here.
   */
  pictures?: ReactNode;
}) {
  const dialog = useModal(part !== null);
  const [guides, setGuides] = useState(false);
  /** The page as it stood when the screen opened, so Cancel can put it back. */
  const held = useRef<BookPart | null>(null);
  const openOn = part?.id ?? null;
  useEffect(() => {
    held.current = openOn ? (partsOf(file).find((one) => one.id === openOn) ?? null) : null;
    // Only when the screen opens on a different page (§9n).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openOn]);

  return (
    <dialog ref={dialog} className="designed-page-dialog" aria-label={part ? t(PART_INFO[part.kind].name) : t('Back matter')} onClose={onClose}>
      {part ? (
        <Body
          file={file}
          part={part}
          laying={laying}
          guides={guides}
          onGuides={setGuides}
          onUpdate={onUpdate}
          onPickPhoto={onPickPhoto}
          pictures={pictures}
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
  onPickPhoto,
  pictures,
  onTurn,
  onCancel,
  onClose,
}: {
  file: ProjectFile;
  part: BookPart;
  laying: Laying | null;
  guides: boolean;
  onGuides(on: boolean): void;
  onUpdate(mutate: (current: ProjectFile) => ProjectFile): void;
  onPickPhoto(partId: string): void;
  onTurn(partId: string): void;
  onCancel(): void;
  onClose(): void;
  pictures?: ReactNode;
}) {
  const settings = bookSettingsOf(file);
  const fonts = bookFontsOf(file);
  const base = proseStyleBase(chapterPageStyleSchema.parse(file.settings.chapterPageStyle ?? {}), settings.size);
  const style = partStyleOf(part, base);
  const sink = backSinkOf(style);
  const changes = partChanges(part, base);
  const partId = part.id;
  const info = PART_INFO[part.kind];
  const status = backMatterStatus(part);

  const write = (patch: Partial<PartStyle>) =>
    onUpdate((current) => {
      const now = partsOf(current).find((one) => one.id === partId) ?? part;
      return updatePart(current, partId, { style: { ...partStyleOf(now, base), ...patch } });
    });

  const writeAbout = (patch: Record<string, unknown>) =>
    onUpdate((current) => {
      const now = partsOf(current).find((one) => one.id === partId) ?? part;
      const was = (now.about ?? {}) as Record<string, unknown>;
      return updatePart(current, partId, { about: { ...was, ...patch } });
    });

  /**
   * The back-matter pages this book **has**, so ‹ › steps through them rather
   * than through the seven the handoff names — a navigator that offered a
   * page the book does not carry would be one that lies.
   */
  const pages = useMemo(() => partsOf(file).filter((one) => isBackMatterPage(one.kind)), [file]);
  const at = pages.findIndex((one) => one.id === partId);

  /**
   * **A page turned to opens at its top.** Driving the room found the
   * navigator keeping the column's scroll, so pressing › off the foot of the
   * acknowledgements landed on the author's page halfway down its first
   * section — which on the screen is indistinguishable from the turn not
   * having worked.
   */
  const fields = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // `scrollTop` rather than `scrollTo`: a test's document has no layout
    // and no method, and this is a property every element has.
    if (fields.current) fields.current.scrollTop = 0;
  }, [partId]);

  return (
    <>
      <header className="dp-head">
        <div className="dp-title">
          <strong>{info.name}</strong>
          <span className="muted small">{tr('Back matter · {note}', { note: info.note })}</span>
        </div>
        <div className="dp-nav">
          <button type="button" className="ghost" aria-label={t('The page before')} disabled={at <= 0} onClick={() => onTurn(pages[at - 1]!.id)}>
            ‹
          </button>
          <span className="muted small">
            {tr('Back matter · {at} of {length}', { at: at + 1, length: pages.length })}
          </span>
          <button
            type="button"
            className="ghost"
            aria-label={t('The page after')}
            disabled={at < 0 || at >= pages.length - 1}
            onClick={() => onTurn(pages[at + 1]!.id)}
          >
            ›
          </button>
        </div>
        <button type="button" className="ghost dp-x" aria-label={t('Close')} onClick={onClose}>
          ×
        </button>
      </header>

      <div className="dp-body">
        <div className="dp-fields" ref={fields}>
          <Card
            file={file}
            part={part}
            onUpdate={onUpdate}
            onWriteAbout={writeAbout}
            onPickPhoto={() => onPickPhoto(partId)}
          />

          {/* **A picture on this page** (addendum 20 §19a, from Ken: *on the
              reader's extra page there needs to be the ability to add a
              picture*).

              It was built and unreachable: `partTakesInsets` has said yes to
              every prose part since §8, `addPartInset` cuts the picture into
              the words, and `PartPictures` is the panel that does it — rendered
              only in the part dialog, which a back-matter page has not opened
              since §17 gave it a screen of its own. §15c's own rule failing in
              the direction it warns about: *routing past a screen without
              carrying its controls is how a fix loses a feature*.

              It is a **slot** rather than a second panel, for `writer-tools`'
              reason — one implementation, rendered where the page is set. */}
          {pictures}

          <section className="dp-card">
            <h3>
              {tr('<0>2</0> Heading', { 0: (s) => <span className="dp-num">{s}</span> })}
            </h3>
            <label className="field">
              <span>{t('Heading text')}</span>
              <input
                aria-label={t('Heading text')}
                // What prints with nothing typed: a reader extra's purpose, a bibliography's style.
                placeholder={partHeading({ ...part, title: '' }, file)}
                value={part.title}
                onChange={(event) => onUpdate((current) => updatePart(current, partId, { title: event.target.value }))}
              />
            </label>
            {/* **Absent on a page that flows** (§7a's own predicate): the
                contents and the index run to as many pages as they need, so
                there is no single block on a page to place — the same reason
                the template and the drop are absent there. */}
            {partPlacement(part.kind) === 'flows' ? (
              <p className="muted small">{t('This page runs to as many pages as it needs, so there is no depth to set it at.')}</p>
            ) : (
              <div className="dp-row">
                <span className="dp-row-label">{t('Sink')}</span>
                <div className="dp-seg" role="group" aria-label={t('Sink')}>
                  {BACK_SINKS.map((one) => (
                    <button
                      key={one.id}
                      type="button"
                      className={sink === one.id ? 'on' : ''}
                      aria-pressed={sink === one.id}
                      onClick={() => write(sinkPatch(one.id))}
                    >
                      {t(one.label)}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="dp-row">
              <span className="dp-row-label">{t('Alignment')}</span>
              <div className="dp-seg" role="group" aria-label={t('Alignment')}>
                {ALIGNS.map((one) => (
                  <button key={one.id} type="button" className={style.align === one.id ? 'on' : ''} aria-pressed={style.align === one.id} onClick={() => write({ align: one.id })}>
                    {t(one.label)}
                  </button>
                ))}
              </div>
            </div>
            <div className="dp-row">
              <span className="dp-row-label">{t('Case')}</span>
              <div className="dp-seg" role="group" aria-label={t('Case')}>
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
            <button
              type="button"
              className="dp-switch"
              role="switch"
              aria-checked={style.rule}
              aria-label={t('Rule under the heading')}
              onClick={() => write({ rule: !style.rule })}
            >
              <span className={style.rule ? 'dp-switch-track on' : 'dp-switch-track'} aria-hidden="true">
                <span />
              </span>
              {t('Rule under the heading')}
            </button>
          </section>

          <section className="dp-card">
            <h3>
              {tr('<0>3</0> Page style', { 0: (s) => <span className="dp-num">{s}</span> })}
            </h3>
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
            {/* **The words of the page, set like the heading above them**
                (§18, from Ken: *only the headings can be stylized, but the
                body text needs to be able to be stylized, centered, justified
                right, left, change the font, change the size*).
                Measured before it was written: the body of a back-matter page
                had a size and nothing else — no case, no weight, no slope, no
                tracking, and nowhere at all to say how it was ranged, the
                Left/Centred/Right above belonging to the heading. It is the
                one `LineFields` the heading uses, so the two rows cannot
                drift. */}
            <LineFields
              label={t('The words')}
              style={style.line}
              align
              fonts={fonts}
              onPatch={(patch) => write({ line: { ...style.line, ...patch } })}
            />
            <p className="field-note">
              {t('Left alone, the words take the page’s own face and the way the book ranges its text.')}
            </p>

            <button type="button" className="dp-switch" role="switch" aria-checked={style.folio} aria-label={t('Page numbers')} onClick={() => write({ folio: !style.folio })}>
              <span className={style.folio ? 'dp-switch-track on' : 'dp-switch-track'} aria-hidden="true">
                <span />
              </span>
              {t('Page numbers')}
            </button>
            <button
              type="button"
              className="dp-switch"
              role="switch"
              aria-checked={style.recto}
              aria-label={t('Start on a right-hand page')}
              onClick={() => write({ recto: !style.recto })}
            >
              <span className={style.recto ? 'dp-switch-track on' : 'dp-switch-track'} aria-hidden="true">
                <span />
              </span>
              {t('Start on a right-hand page')}
            </button>
          </section>
        </div>

        <div className="dp-preview">
          <div className="dp-preview-head">
            <span className="dp-label">{t('Preview')}</span>
            {/* What the page **is**, read off its own style rather than said
                twice: the chip is the switch's answer, not a second one. */}
            <span className="dp-chip">{style.recto ? t('Right-hand page') : t('Either side')}</span>
            <button type="button" className={guides ? 'dp-chip dp-chip-on' : 'dp-chip'} aria-pressed={guides} onClick={() => onGuides(!guides)}>
              {t('Guides')}
            </button>
          </div>
          <Sheet laying={laying} partId={partId} guides={guides} drop={style.drop} />
        </div>
      </div>

      <footer className="dp-foot">
        <span className={status.warn ? 'dp-status dp-status-warn' : 'dp-status dp-status-on'}>
          {status.text}
          {changes > 0
            ? `${status.text ? ' · ' : ''}${changes === 1 ? t('1 change from the back-matter style') : t('{count} changes from the back-matter style', { count: changes })}`
            : ''}
        </span>
        <span className="dp-spacer" />
        {/* It clears the **style** and never the words, which falls out of
            the two being different fields rather than out of a rule. */}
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

/** Section 1: the only part of the screen that is this page's own. */
function Card({
  file,
  part,
  onUpdate,
  onWriteAbout,
  onPickPhoto,
}: {
  file: ProjectFile;
  part: BookPart;
  onUpdate(mutate: (current: ProjectFile) => ProjectFile): void;
  onWriteAbout(patch: Record<string, unknown>): void;
  onPickPhoto(): void;
}) {
  const partId = part.id;

  if (part.kind === 'acknowledgements') {
    const own = acknowledgementsOf(part);
    return (
      <section className="dp-card">
        <h3>
          <span className="dp-num">1</span> Your thanks
          <span className="muted small dp-tally">{tr('{wordsIn} words', { wordsIn: wordsIn(part.text) })}</span>
        </h3>
        <p className="muted small">{t('Write it here or paste it in. A blank line starts a new paragraph.')}</p>
        <textarea
          className="dp-serif-input"
          aria-label={t('Acknowledgements text')}
          rows={10}
          value={part.text}
          onChange={(event) => onUpdate((current) => updatePart(current, partId, { text: event.target.value }))}
        />
        {/* **A field of its own rather than a last paragraph** (§17): the
            page sets it apart — ranged right and in italic — and a writer who
            typed it as a paragraph would have no way to say so. */}
        <button
          type="button"
          className="dp-switch"
          role="switch"
          aria-checked={own.signOff}
          aria-label={t('Sign-off line')}
          onClick={() => onWriteAbout({ signOff: !own.signOff })}
        >
          <span className={own.signOff ? 'dp-switch-track on' : 'dp-switch-track'} aria-hidden="true">
            <span />
          </span>
          {t('Sign-off line')}
        </button>
        {own.signOff ? (
          <input aria-label={t('Sign-off line text')} placeholder={t('— Initials')} value={own.signOffText} onChange={(event) => onWriteAbout({ signOffText: event.target.value })} />
        ) : null}
      </section>
    );
  }

  if (part.kind === 'about_the_author') {
    const own = aboutAuthorOf(part);
    const links = AUTHOR_LINKS.map((kind) => own.links.find((one) => one.kind === kind) ?? { kind, shows: false, text: '' });
    const writeLink = (kind: (typeof AUTHOR_LINKS)[number], patch: { shows?: boolean; text?: string }) =>
      onWriteAbout({ links: links.map((one) => (one.kind === kind ? { ...one, ...patch } : one)) });
    return (
      <section className="dp-card">
        <h3>
          <span className="dp-num">1</span> About you
          <span className="muted small dp-tally">{tr('{wordsIn} words', { wordsIn: wordsIn(part.text) })}</span>
        </h3>
        <div className="dp-slot">
          <div>
            <span className="dp-label">{t('Author photo')}</span>
            <p className="muted small">{t('JPG, PNG or PDF, at least 1200 px on the short side for print.')}</p>
          </div>
          <button type="button" className="raised small" onClick={onPickPhoto}>
            {own.photoAssetId ? t('Another…') : t('Choose…')}
          </button>
        </div>
        {/* **Absent rather than greyed until there is a photograph**: where
            it goes and what shape it is are questions about a picture, and
            with none chosen they are questions about nothing. */}
        {own.photoAssetId ? (
          <>
            <div className="dp-row">
              <span className="dp-row-label">{t('Photo')}</span>
              <div className="dp-seg" role="group" aria-label={t('Where the photo goes')}>
                {AUTHOR_PHOTO_PLACES.map((one) => (
                  <button key={one} type="button" className={own.place === one ? 'on' : ''} aria-pressed={own.place === one} onClick={() => onWriteAbout({ place: one })}>
                    {one === 'above' ? t('Above') : one === 'beside' ? t('Beside the text') : t('None')}
                  </button>
                ))}
              </div>
            </div>
            {own.place === 'none' ? null : (
              <div className="dp-row">
                <span className="dp-row-label">{t('Shape')}</span>
                <div className="dp-seg" role="group" aria-label={t('The photo’s shape')}>
                  {AUTHOR_PHOTO_SHAPES.map((one) => (
                    <button key={one} type="button" className={own.shape === one ? 'on' : ''} aria-pressed={own.shape === one} onClick={() => onWriteAbout({ shape: one })}>
                      {one === 'square' ? t('Square') : one === 'rounded' ? t('Rounded') : t('Circle')}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        ) : null}
        {/* The name is the **book's** where the page does not say otherwise
            (§16d's one value, two doors), so the placeholder is who the book
            says wrote it. */}
        <label className="field">
          <span>{t('Name')}</span>
          <input aria-label={t('Name')} placeholder={authorNameOf(file, part)} value={own.name} onChange={(event) => onWriteAbout({ name: event.target.value })} />
        </label>
        {/* **The biography is the page's words** — `part.text`, which every
            prose part carries and the printer already sets — rather than a
            field beside them: a second place for what this page says would
            strand whatever an author had already typed here. */}
        <label className="field">
          <span>{t('Biography')}</span>
          <textarea
            className="dp-serif-input"
            aria-label={t('Biography')}
            rows={5}
            value={part.text}
            onChange={(event) => onUpdate((current) => updatePart(current, partId, { text: event.target.value }))}
          />
        </label>
        <span className="dp-label">{t('Links')}</span>
        {links.map((one) => (
          <div className="dp-element-pair" key={one.kind}>
            <button
              type="button"
              className="dp-switch dp-link-switch"
              role="switch"
              aria-checked={one.shows}
              aria-label={t('Show the {kind}', { kind: t(AUTHOR_LINK_WORDS[one.kind]).toLowerCase() })}
              onClick={() => writeLink(one.kind, { shows: !one.shows })}
            >
              <span className={one.shows ? 'dp-switch-track on' : 'dp-switch-track'} aria-hidden="true">
                <span />
              </span>
              {t(AUTHOR_LINK_WORDS[one.kind])}
            </button>
            <input aria-label={t(AUTHOR_LINK_WORDS[one.kind])} value={one.text} onChange={(event) => writeLink(one.kind, { text: event.target.value })} />
          </div>
        ))}
      </section>
    );
  }

  if (part.kind === 'appendix') {
    const own = appendixOf(part);
    // **The label is a reading**: it is worked out from where this appendix
    // falls among its fellows, so moving one relabels the rest with nothing
    // run and there is nowhere to type *Appendix C* by hand — the chapter
    // number's rule for the seventh time.
    const mine = partsOf(file).filter((one) => one.kind === 'appendix');
    const at = mine.findIndex((one) => one.id === partId);
    return (
      <section className="dp-card">
        <h3>
          <span className="dp-num">1</span> This appendix
          <span className="muted small dp-tally">{tr('Appendix {appendixLabel}', { appendixLabel: appendixLabel(Math.max(0, at), own.labels) })}</span>
        </h3>
        <label className="field">
          <span>{t('Title')}</span>
          <input
            aria-label={t('Appendix title')}
            placeholder={t('What this appendix is')}
            value={part.title}
            onChange={(event) => onUpdate((current) => updatePart(current, partId, { title: event.target.value }))}
          />
        </label>
        <Seg
          label={t('Labels')}
          options={APPENDIX_LABELS.map((one) => ({ id: one, label: APPENDIX_LABEL_WORDS[one] }))}
          value={own.labels}
          onPick={(labels) => onWriteAbout({ labels })}
        />
        <p className="muted small">
          {mine.length === 1
            ? t('The only appendix, so it is A. Adding another makes this one A and that one B.')
            : t('{mine} appendices. The letters follow the order they stand in, so moving one relabels the rest.', { mine: mine.length })}
        </p>
        <Switch on={own.ownPage} label={t('Each appendix starts a new page')} onToggle={() => onWriteAbout({ ownPage: !own.ownPage })} />
        <label className="field">
          <span>{t('Words')}</span>
          <CitableText
            file={file}
            onUpdate={onUpdate}
            className="dp-serif-input"
            aria-label={t('Appendix text')}
            rows={7}
            value={part.text}
            onChange={(text) => onUpdate((current) => updatePart(current, partId, { text }))}
          />
        </label>
        <Import file={file} part={part} onUpdate={onUpdate} />
      </section>
    );
  }

  if (part.kind === 'glossary') {
    const own = glossaryOf(part);
    const write = (patch: Partial<typeof own>) => onWriteAbout({ ...own, ...patch });
    const setTerm = (id: string, patch: { term?: string; definition?: string }) =>
      write({ terms: own.terms.map((one) => (one.id === id ? { ...one, ...patch } : one)) });
    return (
      <section className="dp-card">
        <h3>
          <span className="dp-num">1</span> Terms
          <span className="muted small dp-tally">{tr('{length} on the page', { length: own.terms.length })}</span>
        </h3>
        <Pull file={file} part={part} onUpdate={onUpdate} />
        <Import file={file} part={part} onUpdate={onUpdate} />
        <div className="dp-terms">
          {own.terms.map((one) => (
            <div className="dp-term" key={one.id}>
              <input aria-label={t('Term')} placeholder={t('Term')} value={one.term} onChange={(event) => setTerm(one.id, { term: event.target.value })} />
              {/* A definition may cite its source (addendum 43 §14). */}
              <CitableText
                file={file}
                onUpdate={onUpdate}
                className="dp-serif-input"
                aria-label={`What ${one.term || 'it'} means`}
                placeholder={t('What it means')}
                rows={2}
                value={one.definition}
                onChange={(definition) => setTerm(one.id, { definition })}
              />
              <button type="button" className="ghost item-x" aria-label={`Remove ${one.term || 'this term'}`} onClick={() => write({ terms: own.terms.filter((two) => two.id !== one.id) })}>
                ×
              </button>
            </div>
          ))}
        </div>
        <button type="button" className="raised small" onClick={() => write({ terms: [...own.terms, { id: `t${Date.now()}`, term: '', definition: '' }] })}>
          {t('+ Add a term')}
        </button>
        <Switch on={own.sorted} label={t('Sort A–Z')} onToggle={() => write({ sorted: !own.sorted, letterHeadings: own.sorted ? false : own.letterHeadings })} />
        {/* Letters over an unsorted list would head groups of one, so the
            switch is absent rather than greyed until the list is sorted. */}
        {own.sorted ? (
          <Switch on={own.letterHeadings} label={t('A letter over each group')} onToggle={() => write({ letterHeadings: !own.letterHeadings })} />
        ) : null}
        <Seg
          label={t('Term style')}
          options={TERM_STYLES.map((one) => ({ id: one, label: t(TERM_STYLE_WORDS[one]) }))}
          value={own.termStyle}
          onPick={(termStyle) => write({ termStyle })}
        />
        <Seg
          label={t('Layout')}
          options={[
            { id: 'run_in' as const, label: t('Term — definition') },
            { id: 'stacked' as const, label: t('Definition under it') },
          ]}
          value={own.layout}
          onPick={(layout) => write({ layout })}
        />
      </section>
    );
  }

  if (part.kind === 'bibliography') {
    const own = bibliographyOf(part);
    const library = referenceBibliography(file);
    const write = (patch: Partial<typeof own>) => onWriteAbout({ ...own, ...patch });
    const setSource = (id: string, patch: Partial<Source>) =>
      write({ sources: own.sources.map((one) => (one.id === id ? { ...one, ...patch } : one)) });
    return (
      <section className="dp-card">
        <h3>
          <span className="dp-num">1</span> {t('Sources')}
          <span className="muted small dp-tally">{library.length > 0 && own.fromLibrary ? t('{count} from the library', { count: library.length }) : t('{count} on the page', { count: own.sources.length })}</span>
        </h3>
        {library.length > 0 ? (
          <div className="dp-library" aria-label={t('From the References library')}>
            <Switch on={own.fromLibrary} label={t('From the References library')} onToggle={() => write({ fromLibrary: !own.fromLibrary })} />
            <p className="muted small">
              {own.fromLibrary
                ? `${
                    library.length === 1
                      ? t('The page prints the library’s one source in {style}, kept current as you cite. Style, order and heading are set in Research → References.', { style: t(REFERENCE_STYLE_NAMES[citationSettingsOf(file).style]) })
                      : t('The page prints the library’s {count} sources in {style}, kept current as you cite. Style, order and heading are set in Research → References.', { count: library.length, style: t(REFERENCE_STYLE_NAMES[citationSettingsOf(file).style]) })
                  }${own.sources.length > 0 ? ` ${t('The sources typed below wait unprinted.')}` : ''}`
                : t('Off: the page prints the sources typed below, and the library is left out.')}
            </p>
          </div>
        ) : null}
        <Pull file={file} part={part} onUpdate={onUpdate} />
        <div className="dp-terms">
          {own.sources.map((one) => (
            <div className="dp-source" key={one.id}>
              {styleReaches(one) ? (
                <>
                  <input aria-label={t('Author')} placeholder={t('Last, First')} value={one.author} onChange={(event) => setSource(one.id, { author: event.target.value })} />
                  <input aria-label={t('Title')} placeholder={t('Title')} value={t(one.title)} onChange={(event) => setSource(one.id, { title: event.target.value })} />
                  <input aria-label={t('City')} placeholder={t('City')} value={one.city} onChange={(event) => setSource(one.id, { city: event.target.value })} />
                  <input aria-label={t('Publisher')} placeholder={t('Publisher')} value={one.publisher} onChange={(event) => setSource(one.id, { publisher: event.target.value })} />
                  <input aria-label={t('Year')} placeholder={t('Year')} value={one.year} onChange={(event) => setSource(one.id, { year: event.target.value })} />
                </>
              ) : (
                /* An entry with no fields: a style is a rule about fields, so
                   it is kept exactly as written and the row says so. */
                <input
                  className="dp-serif-input dp-grow"
                  aria-label={t('The entry as written')}
                  value={one.raw}
                  onChange={(event) => setSource(one.id, { raw: event.target.value })}
                />
              )}
              <button type="button" className="ghost item-x" aria-label={t('Remove this source')} onClick={() => write({ sources: own.sources.filter((two) => two.id !== one.id) })}>
                ×
              </button>
            </div>
          ))}
        </div>
        <p className="muted small">{own.sources.some((one) => !styleReaches(one)) ? t('An entry written out in full is kept as written — a style sets fields, and those have none.') : ''}</p>
        <button
          type="button"
          className="raised small"
          onClick={() => write({ sources: [...own.sources, { id: `s${Date.now()}`, author: '', title: '', city: '', publisher: '', year: '', raw: '' }] })}
        >
          {t('+ Add a source')}
        </button>
        <Seg
          label={t('Citation style')}
          options={CITATION_STYLES.map((one) => ({ id: one, label: CITATION_STYLE_WORDS[one] }))}
          value={own.style}
          onPick={(style) => write({ style })}
        />
        <Switch on={own.sortByAuthor} label={t('Sort by author')} onToggle={() => write({ sortByAuthor: !own.sortByAuthor })} />
        <Switch on={own.hangingIndent} label={t('Hanging indent')} onToggle={() => write({ hangingIndent: !own.hangingIndent })} />
      </section>
    );
  }

  if (part.kind === 'index') {
    // **This page is addendum 10, whole** — marks placed in the manuscript,
    // page numbers read off the pagination every time. So the handoff's
    // *Build from the manuscript* tile is not a thing to build, it is what
    // the page already is, and saying so is the section.
    const marks = (file.indexMarks ?? []).length;
    const offer = pullOffer(file, part);
    const work = indexWorklist(file, part);
    return (
      <section className="dp-card">
        <h3>
          <span className="dp-num">1</span> Entries
          <span className="muted small dp-tally">{tr('{marks} marked in the book', { marks: marks })}</span>
        </h3>
        <p className="muted small">{offer.refusal}</p>
        <p className="muted small">
          {tr('Mark a passage from the manuscript’s right-click, or open <0>Editor ▸ Index…</0> to see every mark under its heading, rename one everywhere at once, and find the ones whose passage was cut.', { 0: (s) => <strong>{s}</strong> })}
        </p>
        <Import file={file} part={part} onUpdate={onUpdate} />
        {work.length > 0 ? (
          <>
            <h3>
              <span className="dp-num">2</span> From the index you brought in
              <span className="muted small dp-tally">{describeWorklist(work)}</span>
            </h3>
            {/* **The numbers are gone and the headings are work.** A row is
                struck through once its heading carries a mark, which is read
                from the marks rather than ticked off — so marking a passage
                in the manuscript strikes it here with nothing run. */}
            <ul className="dp-worklist">
              {work.map((one, at) => (
                <li key={`${one.term}|${one.subTerm}`} className={one.done ? 'done' : ''}>
                  <span className="dp-work-term">
                    {one.term}
                    {one.subTerm ? <span className="muted"> · {one.subTerm}</span> : null}
                  </span>
                  <span className="muted small">
                    {one.done
                      ? t('marked')
                      : one.hits === 0
                        ? t('not mentioned in this book')
                        : one.hits === 1
                          ? t('1 place says it')
                          : t('{count} places say it', { count: one.hits })}
                  </span>
                  <button
                    type="button"
                    className="ghost small"
                    aria-label={t('Take {term} off the list', { term: one.term })}
                    onClick={() => onUpdate((current) => dropImportedEntry(current, partId, at))}
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : null}
      </section>
    );
  }

  if (part.kind === 'reader_extra') {
    const own = readerExtraOf(part);
    const write = (patch: Partial<typeof own>) => onWriteAbout({ ...own, ...patch });
    const warning = extraWarning(part);
    return (
      <section className="dp-card">
        <h3>
          {tr('<0>1</0> What this page does', { 0: (s) => <span className="dp-num">{s}</span> })}
        </h3>
        <div className="dp-modes" role="group" aria-label={t('What this page does')}>
          {EXTRA_KINDS.map((one) => (
            <button
              key={one}
              type="button"
              className={own.kind === one ? 'dp-tile on' : 'dp-tile'}
              aria-pressed={own.kind === one}
              onClick={() => write({ kind: one })}
            >
              <strong>{t(EXTRA_WORDS[one].label)}</strong>
              <span className="muted small">{t(EXTRA_WORDS[one].note)}</span>
            </button>
          ))}
        </div>
        {/* Choosing a kind names the page, so the heading follows unless the
            writer has given it words of their own. */}
        <p className="muted small">{tr('It will be headed “{extraHeading}” unless you type something else below.', { extraHeading: extraHeading(file, own.kind) })}</p>

        {own.kind === 'newsletter' ? (
          <>
            <label className="field">
              <span>{t('Message')}</span>
              {/* The message may cite (addendum 43 §17). */}
              <CitableText file={file} onUpdate={onUpdate} className="dp-serif-input" aria-label={t('Message')} rows={4} value={own.message} onChange={(message) => write({ message })} />
            </label>
            <label className="field">
              <span>{t('Sign-up link')}</span>
              <input aria-label={t('Sign-up link')} placeholder={t('example.com/letters')} value={own.link} onChange={(event) => write({ link: event.target.value })} />
            </label>
            {warning ? <p className="dp-status dp-status-warn">{warning}</p> : null}
            <Switch on={own.qr} label={t('Print a code to scan')} onToggle={() => write({ qr: !own.qr })} />
            <Switch on={own.liveLink} label={t('A live link in the eBook')} onToggle={() => write({ liveLink: !own.liveLink })} />
          </>
        ) : null}

        {own.kind === 'questions' ? (
          <>
            <div className="dp-terms">
              {own.questions.map((one, at) => (
                <div className="dp-term" key={one.id}>
                  <span className="dp-row-label">{own.numbering === 'numbers' ? `${at + 1}.` : '•'}</span>
                  {/* A question may cite what it asks about (addendum 43 §15). */}
                  <CitableText
                    file={file}
                    onUpdate={onUpdate}
                    className="dp-serif-input"
                    aria-label={`Question ${at + 1}`}
                    rows={2}
                    value={one.text}
                    onChange={(text) => write({ questions: own.questions.map((two) => (two.id === one.id ? { ...two, text } : two)) })}
                  />
                  <button type="button" className="ghost item-x" aria-label={`Remove question ${at + 1}`} onClick={() => write({ questions: own.questions.filter((two) => two.id !== one.id) })}>
                    ×
                  </button>
                </div>
              ))}
            </div>
            <button type="button" className="raised small" onClick={() => write({ questions: [...own.questions, { id: `q${Date.now()}`, text: '' }] })}>
              {t('+ Add a question')}
            </button>
            <Seg
              label={t('Numbering')}
              options={[
                { id: 'numbers' as const, label: '1, 2, 3' },
                { id: 'bullets' as const, label: t('Bullets') },
              ]}
              value={own.numbering}
              onPick={(numbering) => write({ numbering })}
            />
          </>
        ) : null}

        {own.kind === 'also_by' ? (
          <>
            <div className="dp-terms">
              {own.titles.map((one) => (
                <div className="dp-term" key={one.id}>
                  <input
                    aria-label={t('Title')}
                    placeholder={t('Title')}
                    value={t(one.title)}
                    onChange={(event) => write({ titles: own.titles.map((two) => (two.id === one.id ? { ...two, title: event.target.value } : two)) })}
                  />
                  {/* The note beside a title may cite (addendum 43 §17); the title itself is a book's name. */}
                  <CitableText
                    file={file}
                    onUpdate={onUpdate}
                    aria-label={t('Series note')}
                    placeholder={t('Book Two of the Lamp')}
                    rows={1}
                    value={one.series}
                    onChange={(series) => write({ titles: own.titles.map((two) => (two.id === one.id ? { ...two, series } : two)) })}
                  />
                  <button type="button" className="ghost item-x" aria-label={t('Remove this title')} onClick={() => write({ titles: own.titles.filter((two) => two.id !== one.id) })}>
                    ×
                  </button>
                </div>
              ))}
            </div>
            <button type="button" className="raised small" onClick={() => write({ titles: [...own.titles, { id: `b${Date.now()}`, title: '', series: '' }] })}>
              {t('+ Add a title')}
            </button>
          </>
        ) : null}

        {own.kind === 'preview' ? (
          <>
            <label className="field">
              <span>{t('Lead-in line')}</span>
              {/* The lead-in and the extract may cite (addendum 43 §18). */}
              <CitableText
                file={file}
                onUpdate={onUpdate}
                className="dp-serif-input"
                aria-label={t('Lead-in line')}
                placeholder={t('Turn the page for the opening of…')}
                rows={1}
                value={own.leadIn}
                onChange={(leadIn) => write({ leadIn })}
              />
            </label>
            <p className="muted small">
              {t('The extract itself is set here for now — bringing a chapter in from another project is its own stage.')}
            </p>
            <CitableText
              file={file}
              onUpdate={onUpdate}
              className="dp-serif-input"
              aria-label={t('The extract')}
              rows={6}
              value={part.text}
              onChange={(text) => onUpdate((current) => updatePart(current, partId, { text }))}
            />
          </>
        ) : null}
      </section>
    );
  }

  // Every other prose page after the story — an afterword, an also-by — is
  // its words, which is what it has always been.
  return (
    <section className="dp-card">
      <h3>
        <span className="dp-num">1</span> {t(PART_INFO[part.kind].name)}
      </h3>
      <CitableText
        file={file}
        onUpdate={onUpdate}
        className="dp-serif-input"
        aria-label={t('The page’s words')}
        rows={10}
        value={part.text}
        onChange={(text) => onUpdate((current) => updatePart(current, partId, { text }))}
      />
    </section>
  );
}

/**
 * **Pull from the text** (§17a, from Ken). Absent where the page has nothing
 * a book could give it, with the reason said in its place — a button that
 * can only refuse is one that lies.
 */
function Pull({ file, part, onUpdate }: { file: ProjectFile; part: BookPart; onUpdate(mutate: (current: ProjectFile) => ProjectFile): void }) {
  const offer = pullOffer(file, part);
  if (!offer.can) return <p className="muted small">{offer.refusal}</p>;
  return (
    <div className="dp-pull">
      <p className="muted small">{offer.says}</p>
      <button
        type="button"
        className="raised"
        onClick={() =>
          onUpdate((current) => {
            const now = partsOf(current).find((one) => one.id === part.id);
            if (!now) return current;
            const patch = pullFromText(current, now);
            return patch ? updatePart(current, now.id, patch) : current;
          })
        }
      >
        {t('Pull from the text')}
      </button>
    </div>
  );
}

/**
 * **Importing a page** (addendum 20 §17c, from Ken: *for the appendix and the
 * glossary and the index, you need an option to import that as text or import
 * that as a PDF and it'll just maintain the formatting*).
 *
 * Two buttons because they are **two promises**: text becomes the page's own
 * records and the book sets them in the book's type; a PDF keeps somebody
 * else's typesetting by keeping their pages. Both are **two steps** — the file
 * is read, what it would do is said, and only then is there something to
 * press — because what an import would do to a page that already has words on
 * it is exactly what a writer wants to know before it happens.
 */
function Import({
  file,
  part,
  onUpdate,
}: {
  file: ProjectFile;
  part: BookPart;
  onUpdate(mutate: (current: ProjectFile) => ProjectFile): void;
}) {
  const textPicker = useRef<HTMLInputElement>(null);
  const pdfPicker = useRef<HTMLInputElement>(null);
  const [read, setRead] = useState<ReadBackMatter | null>(null);
  const [pages, setPages] = useState<ReadPage[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  const clear = () => {
    setRead(null);
    setPages(null);
    setFailed(null);
  };

  const takeText = async (picked: File | undefined) => {
    if (!picked) return;
    clear();
    setBusy('Reading…');
    try {
      setRead(readBackMatterText(part.kind, await picked.text()));
    } catch {
      setFailed(t('That file could not be read.'));
    } finally {
      setBusy(null);
    }
  };

  const takePdf = async (picked: File | undefined) => {
    if (!picked) return;
    clear();
    setBusy('Drawing page 1…');
    try {
      setPages(await readPdfPages(picked, (done, of) => setBusy(t('Drawing page {done} of {of}…', { done, of }))));
    } catch {
      setFailed(t('That PDF could not be read.'));
    } finally {
      setBusy(null);
    }
  };

  const offer = read
    ? textImportOffer(file, part, read)
    : pages
      ? pageImportOffer(part.kind, pages)
      : null;

  return (
    <div className="dp-import">
      <input
        ref={textPicker}
        type="file"
        accept=".txt,.text,.md,.markdown,text/plain,text/markdown"
        aria-label={t('Text file to import')}
        hidden
        onChange={(event) => {
          void takeText(event.target.files?.[0]);
          event.target.value = '';
        }}
      />
      <input
        ref={pdfPicker}
        type="file"
        accept="application/pdf,.pdf"
        aria-label={t('PDF to import')}
        hidden
        onChange={(event) => {
          void takePdf(event.target.files?.[0]);
          event.target.value = '';
        }}
      />

      <div className="dp-import-ways">
        <button type="button" className="raised" disabled={busy !== null} onClick={() => textPicker.current?.click()}>
          {t('Import as text…')}
        </button>
        <button type="button" className="raised" disabled={busy !== null} onClick={() => pdfPicker.current?.click()}>
          {t('Import a PDF…')}
        </button>
      </div>

      {busy ? <p className="muted small">{busy}</p> : null}
      {failed ? <p className="muted small dp-import-bad">{failed}</p> : null}

      {offer ? (
        <div className="dp-import-said">
          <p className="muted small">{offer.refusal ?? offer.says}</p>
          {/* **Every line read is accounted for** — §4's rule: a file that
              half arrived without saying so is the one outcome an importer
              may not have. */}
          {read && read.skipped.length > 0 ? (
            <p className="muted small">
              {read.skipped.length === 1 ? t('1 line was read and left out:') : t('{skipped} lines were read and left out:', { skipped: read.skipped.length })}{' '}
              {read.skipped
                .slice(0, 3)
                .map((one) => `“${one.line}” (${one.why})`)
                .join('; ')}
              {read.skipped.length > 3 ? t(', and {skipped} more', { skipped: read.skipped.length - 3 }) : ''}.
            </p>
          ) : null}
          <div className="dp-import-ways">
            {/* **Not *Cancel***: the screen's footer already owns that word,
                and there it means put the whole page back as it was. This
                drops the file that was just read and nothing else, so it
                says which of the two it is. */}
            <button type="button" className="ghost small" onClick={clear}>
              {t('Forget that file')}
            </button>
            {offer.can ? (
              <button
                type="button"
                className="raised"
                onClick={() => {
                  if (read) onUpdate((current) => importTextInto(current, part.id, read));
                  else if (pages) onUpdate((current) => importPagesInto(current, pages, addGraphicPage));
                  clear();
                }}
              >
                {read ? t('Bring the words in') : (pages?.length === 1 ? t('Put the page in') : t('Put the pages in'))}
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** The library's own add, in the shape `importPagesInto` asks for. */
const addGraphicPage = (current: ProjectFile, input: ReadPage) => {
  const added = addGraphic(current, { name: input.name, data: input.data, width: input.width, height: input.height });
  return { file: added.file, assetId: added.asset.id as string };
};

/** A segmented row, written once: five panels were about to hold five copies. */
function Seg<T extends string>({
  label,
  options,
  value,
  onPick,
}: {
  label: string;
  options: ReadonlyArray<{ id: T; label: string }>;
  value: T;
  onPick(id: T): void;
}) {
  return (
    <div className="dp-row">
      <span className="dp-row-label">{label}</span>
      <div className="dp-seg" role="group" aria-label={label}>
        {options.map((one) => (
          <button key={one.id} type="button" className={value === one.id ? 'on' : ''} aria-pressed={value === one.id} onClick={() => onPick(one.id)}>
            {t(one.label)}
          </button>
        ))}
      </div>
    </div>
  );
}

function Switch({ on, label, onToggle }: { on: boolean; label: string; onToggle(): void }) {
  return (
    <button type="button" className="dp-switch" role="switch" aria-checked={on} aria-label={label} onClick={onToggle}>
      <span className={on ? 'dp-switch-track on' : 'dp-switch-track'} aria-hidden="true">
        <span />
      </span>
      {label}
    </button>
  );
}


/**
 * The page itself, drawn by the **same renderer the book prints with** — the
 * designed-page screen's own `Sheet`, rendered here rather than written
 * again, two copies being two answers to what the page looks like. The sink
 * is what the guide line marks, being the one thing a writer cannot
 * otherwise see themselves setting.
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
