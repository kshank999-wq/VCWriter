import { tr } from '../i18n/rich';
import { N_, t } from '../i18n';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Editor } from '@tiptap/core';
import { PAGE_NUMBER_PRESETS, PAPER_SIZES, inchesLabel, pageSize, type DocumentPageSetup, type PageNumberPreset, type StandardPaper } from '@vcwriter/domain';
import { useFontLibrary } from './fonts';
import { NO_FILL, SHAPES, SHAPE_FILLS, insertShape, shapeSvg, type ShapeId } from './shapes';
import type { DocumentSpeech } from './speech';
import { BIG, Chevron, HighlightIcon, ICONS, InkIcon } from './icons';
import { usePreference } from '../use-split';

/**
 * **The ribbon** (addendum 42 §3): Word's tabs of grouped controls, over the
 * page.
 *
 * Every control does something. The spec's rule (§14) is that a feature the
 * editor cannot do is left off rather than shown greyed, so footnotes,
 * comments and tracked changes have no buttons here yet. The addendum lists
 * them as follow-on work.
 *
 * Buttons take the press on mouse-down and refuse focus, which keeps the
 * selection in the page. That is how Word behaves, and it is what lets a
 * writer select a word and press Bold without the word being deselected.
 */

export type RibbonTab = 'file' | 'home' | 'insert' | 'layout' | 'references' | 'review' | 'view';

const TABS: { id: RibbonTab; label: string }[] = [
  { id: 'file', label: N_('File') },
  { id: 'home', label: N_('Home') },
  { id: 'insert', label: N_('Insert') },
  { id: 'layout', label: N_('Layout') },
  { id: 'references', label: N_('References') },
  { id: 'review', label: N_('Review') },
  { id: 'view', label: N_('View') },
];

export const SIZES = [8, 9, 10, 10.5, 11, 12, 14, 16, 18, 20, 22, 24, 26, 28, 36, 48, 72];

/** The font list's last line: list every face this computer has. */
const MORE_FONTS = '__more-fonts';

const INKS = ['#000000', '#404040', '#7f7f7f', '#c00000', '#ff0000', '#ffc000', '#00b050', '#0070c0', '#002060', '#7030a0'];
const HIGHLIGHTS = ['#ffff00', '#00ff00', '#00ffff', '#ff00ff', '#ffc0cb', '#d9d9d9'];

const SYMBOLS = ['©', '®', '™', '§', '¶', '†', '‡', '•', '…', '—', '–', '°', '±', '×', '÷', '≈', '≠', '≤', '≥', '€', '£', '¥', '¢', '½', '¼', '¾', '→', '←', '✓'];

export const STYLES: { id: string; label: string }[] = [
  { id: 'normal', label: N_('Normal') },
  { id: 'title', label: N_('Title') },
  { id: 'subtitle', label: N_('Subtitle') },
  { id: 'h1', label: N_('Heading 1') },
  { id: 'h2', label: N_('Heading 2') },
  { id: 'h3', label: N_('Heading 3') },
  { id: 'h4', label: N_('Heading 4') },
  { id: 'h5', label: N_('Heading 5') },
  { id: 'h6', label: N_('Heading 6') },
  { id: 'quote', label: N_('Quote') },
];

/** Which style the paragraph under the cursor is in, as the gallery names it. */
export const currentStyle = (editor: Editor): string => {
  for (let level = 1; level <= 6; level += 1) {
    if (editor.isActive('heading', { level })) return `h${level}`;
  }
  if (editor.isActive('blockquote')) return 'quote';
  const docStyle = editor.getAttributes('paragraph')['docStyle'];
  return docStyle === 'title' || docStyle === 'subtitle' ? docStyle : 'normal';
};

export const applyStyle = (editor: Editor, style: string): void => {
  const chain = editor.chain().focus();
  // Out of a quote first, so a quote can become a heading and back.
  const base = editor.isActive('blockquote') ? chain.lift('blockquote') : chain;
  if (style.startsWith('h')) {
    base.setHeading({ level: Number(style.slice(1)) as 1 | 2 | 3 | 4 | 5 | 6 }).run();
  } else if (style === 'quote') {
    base.setParagraph().updateAttributes('paragraph', { docStyle: null }).setBlockquote().run();
  } else {
    base.setDocStyle(style === 'title' || style === 'subtitle' ? style : null).run();
  }
};

const MARGIN_PRESETS: { label: string; margins: DocumentPageSetup['margins'] }[] = [
  { label: N_('Normal'), margins: { top: 1, right: 1, bottom: 1, left: 1 } },
  { label: N_('Narrow'), margins: { top: 0.5, right: 0.5, bottom: 0.5, left: 0.5 } },
  { label: N_('Moderate'), margins: { top: 1, right: 0.75, bottom: 1, left: 0.75 } },
  { label: N_('Wide'), margins: { top: 1, right: 2, bottom: 1, left: 2 } },
];

/** The paragraph alignments, as the ribbon names them. */
const ALIGN_NAMES = { left: N_('Align left'), center: N_('Align centre'), right: N_('Align right'), justify: N_('Justify') } as const;

/** What a page setup's paper is called. */
const paperName = (setup: DocumentPageSetup): string =>
  setup.paper === 'custom' ? t('Custom {size}', { size: inchesLabel(setup.customSize.width, setup.customSize.height) }) : `${PAPER_SIZES[setup.paper].name} ${inchesLabel(PAPER_SIZES[setup.paper].width, PAPER_SIZES[setup.paper].height)}`;

/** A Letter page drawn small, with its margins: Word's picture beside each margin choice. */
function MarginThumb({ margins }: { margins: DocumentPageSetup['margins'] }) {
  const scale = 3;
  const w = 8.5 * scale;
  const h = 11 * scale;
  return (
    <svg className="wp-margin-thumb" width={w + 2} height={h + 2} viewBox={`-1 -1 ${w + 2} ${h + 2}`} aria-hidden="true">
      <rect x={0} y={0} width={w} height={h} rx={1} className="wp-thumb-page" />
      <path
        d={`M${margins.left * scale} 0V${h}M${w - margins.right * scale} 0V${h}M0 ${margins.top * scale}H${w}M0 ${h - margins.bottom * scale}H${w}`}
        className="wp-thumb-guide"
      />
      <rect
        x={margins.left * scale}
        y={margins.top * scale}
        width={w - (margins.left + margins.right) * scale}
        height={h - (margins.top + margins.bottom) * scale}
        className="wp-thumb-text"
      />
    </svg>
  );
}

export interface FileActions {
  save(): void;
  saveAs(): void;
  print(): void;
  exportPdf(): void;
  exportDocx(): void;
  exportText(): void;
  insertFile(file: File): void;
}

export interface ViewState {
  layout: 'print' | 'web';
  navigation: boolean;
  marks: boolean;
  spelling: boolean;
  zoom: number;
  /** Zoom that follows the window: the whole page, or its width (addendum 42 §15). */
  fit: 'none' | 'page' | 'width';
}

interface RibbonProps {
  editor: Editor;
  tab: RibbonTab;
  onTab(tab: RibbonTab): void;
  pageSetup: DocumentPageSetup;
  onPageSetup(patch: Partial<Omit<DocumentPageSetup, 'margins'>> & { margins?: Partial<DocumentPageSetup['margins']> }): void;
  file: FileActions;
  view: ViewState;
  onView(patch: Partial<ViewState>): void;
  onFind(mode: 'find' | 'replace'): void;
  painting: boolean;
  onPaint(): void;
  words: number;
  characters: number;
  /** Headers, footers and page numbers (addendum 42 §15). */
  headerFooter: {
    open: boolean;
    onToggle(): void;
    pageNumbers: PageNumberPreset | 'none' | 'custom';
    onPageNumbers(preset: PageNumberPreset | 'none'): void;
  };
  speech: DocumentSpeech;
  /** Citations and the library (addendum 43 §11), as Word's References tab has them. */
  references: {
    /** The style the project cites in, in words. */
    style: string;
    /** How many places this document cites, and how many sources the library has. */
    cited: number;
    library: number;
    onCite(): void;
    onBibliography(): void;
    onLibrary(): void;
    onBringIn(): void;
    /** A table of contents at the cursor (addendum 42 §19). */
    onContents(): void;
    /** The writer's own notes (addendum 42 §18). */
    onFootnote(): void;
    onEndnote(): void;
  };
  /** Tracked changes (addendum 42 §21). */
  changes: {
    tracking: boolean;
    count: number;
    onTrack(): void;
    onAccept(): void;
    onReject(): void;
    onAcceptAll(): void;
    onRejectAll(): void;
    onPrevious(): void;
    onNext(): void;
  };
  /** Comments (addendum 42 §20). */
  comments: {
    /** Open (unresolved) comments. */
    count: number;
    shown: boolean;
    onNew(): void;
    onPrevious(): void;
    onNext(): void;
    onShow(): void;
  };
  /** A line for the writer, where something did not work. */
  onSay(message: string): void;
}

type TabProps = RibbonProps & { fonts: ReturnType<typeof useFontLibrary> };

/** A ribbon button: pressed on mouse-down so the page keeps its selection. */
function Tool({
  label,
  title,
  active,
  disabled,
  onPress,
  children,
  wide,
  big,
}: {
  label: string;
  title?: string;
  active?: boolean;
  disabled?: boolean;
  onPress(): void;
  children?: ReactNode;
  wide?: boolean;
  /** Word's large buttons: the picture over its name. */
  big?: boolean;
}) {
  return (
    <button
      type="button"
      className={`wp-tool${active ? ' active' : ''}${wide ? ' wide' : ''}${big ? ' big' : ''}`}
      aria-label={label}
      aria-pressed={active === undefined ? undefined : active}
      title={title ?? label}
      disabled={disabled}
      tabIndex={-1}
      onMouseDown={(event) => {
        event.preventDefault();
        if (!disabled) onPress();
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          if (!disabled) onPress();
        }
      }}
    >
      {children ?? label}
    </button>
  );
}

function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="wp-group" role="group" aria-label={label}>
      <div className="wp-group-tools">{children}</div>
      <div className="wp-group-label">{label}</div>
    </div>
  );
}

export function Ribbon(ribbon: RibbonProps) {
  const { editor, tab, onTab } = ribbon;
  // Here rather than in the Home tab, so the computer's fonts, once listed, stay listed across tabs.
  const fonts = useFontLibrary();
  const props: TabProps = { ...ribbon, fonts };
  return (
    <div className="wp-ribbon">
      <div className="wp-tabs" role="tablist" aria-label={t('Ribbon')}>
        {TABS.map((one) => (
          <button
            key={one.id}
            type="button"
            role="tab"
            aria-selected={tab === one.id}
            className={`wp-tab${tab === one.id ? ' active' : ''}`}
            onClick={() => onTab(one.id)}
          >
            {t(one.label)}
          </button>
        ))}
      </div>
      <div className="wp-panel" role="tabpanel" aria-label={TABS.find((one) => one.id === tab)?.label}>
        {tab === 'file' ? <FileTab {...props} /> : null}
        {tab === 'home' ? <HomeTab {...props} editor={editor} /> : null}
        {tab === 'insert' ? <InsertTab {...props} /> : null}
        {tab === 'layout' ? <LayoutTab {...props} /> : null}
        {tab === 'references' ? <ReferencesTab {...props} /> : null}
        {tab === 'review' ? <ReviewTab {...props} /> : null}
        {tab === 'view' ? <ViewTab {...props} /> : null}
      </div>
    </div>
  );
}

/** Word's large button: the picture over its name. */
function BigTool({ label, caption, title, icon, active, disabled, onPress }: { label: string; caption?: string; title?: string; icon: ReactNode; active?: boolean; disabled?: boolean; onPress(): void }) {
  return (
    <Tool label={label} {...(title ? { title } : {})} {...(active === undefined ? {} : { active })} {...(disabled === undefined ? {} : { disabled })} onPress={onPress} big>
      {icon}
      <span className="wp-caption">{caption ?? label}</span>
    </Tool>
  );
}

/** Word's small button: a picture beside its name, stacked three to a column. */
function LineTool({ label, text, title, icon, active, disabled, onPress }: { label: string; text?: string; title?: string; icon: ReactNode; active?: boolean; disabled?: boolean; onPress(): void }) {
  return (
    <Tool label={label} {...(title ? { title } : {})} {...(active === undefined ? {} : { active })} {...(disabled === undefined ? {} : { disabled })} onPress={onPress} wide>
      {icon}
      <span>{text ?? label}</span>
    </Tool>
  );
}

/** Word's ticks on the View tab: a box and its name. */
function Tick({ label, title, on, onToggle }: { label: string; title?: string; on: boolean; onToggle(): void }) {
  return (
    <label className="wp-tick" title={title ?? label} onMouseDown={(event) => event.preventDefault()} onClick={(event) => { event.preventDefault(); onToggle(); }}>
      <input type="checkbox" checked={on} readOnly tabIndex={-1} />
      <span>{label}</span>
    </label>
  );
}

function FileTab({ file }: TabProps) {
  const picker = useRef<HTMLInputElement>(null);
  return (
    <>
      <Group label={t('Save')}>
        <BigTool label={t('Save')} title={t('Save (Ctrl+S)')} icon={BIG.save} onPress={file.save} />
        <BigTool label={t('Save as…')} caption={t('Save As')} title={t('Save a copy under another name or place')} icon={BIG.saveAs} onPress={file.saveAs} />
      </Group>
      <Group label={t('Print')}>
        <BigTool label={t('Print…')} caption={t('Print')} title={t('Print (Ctrl+P)')} icon={BIG.print} onPress={file.print} />
      </Group>
      <Group label={t('Export')}>
        <BigTool label={t('Word (.docx)')} caption={t('Word')} title={t('Save as a Word document (.docx)')} icon={BIG.word} onPress={file.exportDocx} />
        <BigTool label={t('PDF')} title={t('Save as a PDF')} icon={BIG.pdf} onPress={file.exportPdf} />
        <BigTool label={t('Plain text')} caption={t('Text')} title={t('Save the words alone, as plain text')} icon={BIG.text} onPress={file.exportText} />
      </Group>
      <Group label={t('Bring in')}>
        <BigTool label={t('Insert a file…')} caption={t('Insert File')} title={t('Insert a Word or text file at the cursor')} icon={BIG.insertFile} onPress={() => picker.current?.click()} />
        <input
          ref={picker}
          type="file"
          accept=".docx,.txt,.md,.text"
          hidden
          aria-label={t('Choose a Word or text file to insert')}
          onChange={(event) => {
            const chosen = event.target.files?.[0];
            event.target.value = '';
            if (chosen) file.insertFile(chosen);
          }}
        />
      </Group>
    </>
  );
}

/** Word's Change Case. */
type Case = 'sentence' | 'lower' | 'upper' | 'title' | 'toggle';
const CASES: { id: Case; label: string }[] = [
  { id: 'sentence', label: N_('Sentence case.') },
  { id: 'lower', label: 'lowercase' },
  { id: 'upper', label: N_('UPPERCASE') },
  { id: 'title', label: N_('Capitalize Each Word') },
  { id: 'toggle', label: 'tOGGLE cASE' },
];

const recase = (text: string, how: Case, startsSentence: boolean): string => {
  switch (how) {
    case 'lower':
      return text.toLowerCase();
    case 'upper':
      return text.toUpperCase();
    case 'title':
      return text.toLowerCase().replace(/(^|[^\p{L}\p{N}'’])(\p{L})/gu, (_, before: string, letter: string) => before + letter.toUpperCase());
    case 'toggle':
      return [...text].map((one) => (one === one.toUpperCase() ? one.toLowerCase() : one.toUpperCase())).join('');
    case 'sentence': {
      let start = startsSentence;
      return [...text.toLowerCase()]
        .map((one) => {
          if (start && /\p{L}/u.test(one)) {
            start = false;
            return one.toUpperCase();
          }
          if (/[.!?]/.test(one)) start = true;
          return one;
        })
        .join('');
    }
  }
};

/**
 * **Change case** over the selection, keeping every word's formatting: each
 * run of text is re-cased where it stands, last first so positions hold.
 */
export const changeCase = (editor: Editor, how: Case): void => {
  const { from, to, empty } = editor.state.selection;
  if (empty) return;
  const runs: { from: number; to: number; text: string; marks: readonly import('@tiptap/pm/model').Mark[] }[] = [];
  editor.state.doc.nodesBetween(from, to, (node, pos) => {
    if (!node.isText || !node.text) return;
    const a = Math.max(from, pos);
    const b = Math.min(to, pos + node.text.length);
    if (a < b) runs.push({ from: a, to: b, text: node.text.slice(a - pos, b - pos), marks: node.marks });
  });
  const before = editor.state.doc.textBetween(Math.max(0, from - 3), from, '\n', ' ');
  const tr = editor.state.tr;
  let startsSentence = from <= 1 || /(^|[.!?]\s*|\n\s*)$/.test(before) || before.trim() === '';
  const recased = runs.map((run) => {
    const text = recase(run.text, how, startsSentence);
    startsSentence = /[.!?]\s*$/.test(run.text) || (startsSentence && !/\p{L}/u.test(run.text));
    return { ...run, text };
  });
  for (const run of [...recased].reverse()) {
    tr.replaceWith(run.from, run.to, editor.schema.text(run.text, run.marks));
  }
  editor.view.dispatch(tr);
  editor.commands.focus();
};

/** Word's Sort: the selected paragraphs, A to Z by their words. Nothing changes for fewer than two. */
export const sortParagraphs = (editor: Editor, descending = false): boolean => {
  const { from, to } = editor.state.selection;
  const doc = editor.state.doc;
  const blocks: { node: import('@tiptap/pm/model').Node; pos: number }[] = [];
  doc.forEach((node, pos) => {
    if (pos + node.nodeSize > from && pos < to && node.type.name === 'paragraph') blocks.push({ node, pos });
  });
  if (blocks.length < 2) return false;
  // Only a run of paragraphs side by side is sorted; anything else in between is left alone.
  const first = blocks[0]!.pos;
  const last = blocks[blocks.length - 1]!;
  let expected = first;
  for (const one of blocks) {
    if (one.pos !== expected) return false;
    expected = one.pos + one.node.nodeSize;
  }
  const sorted = [...blocks]
    .map((one) => one.node)
    .sort((a, b) => a.textContent.localeCompare(b.textContent, undefined, { sensitivity: 'base', numeric: true }) * (descending ? -1 : 1));
  editor.view.dispatch(editor.state.tr.replaceWith(first, last.pos + last.node.nodeSize, sorted));
  editor.commands.focus();
  return true;
};

/**
 * A button with a menu under it — Word's split buttons (the colour under the
 * A, the list kinds beside Numbering). With `onPress` the face does the
 * last-used thing and the arrow opens the menu; without, the whole button
 * opens it. Pressed on mouse-down, like every ribbon tool, so the page keeps
 * its selection.
 */
function Drop({
  label,
  title,
  face,
  onPress,
  active,
  big,
  caption,
  children,
}: {
  label: string;
  title?: string;
  face: ReactNode;
  onPress?(): void;
  active?: boolean;
  big?: boolean;
  caption?: string;
  children(close: () => void): ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState<{ top: number; left: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  // The menu is placed against the window, not the ribbon, so it drops over the page as Word's do instead of being cut off at the ribbon's edge.
  useEffect(() => {
    if (!open || !box.current) return;
    const rect = box.current.getBoundingClientRect();
    setAt({ top: rect.bottom + 4, left: Math.min(rect.left, window.innerWidth - 240) });
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const away = (event: MouseEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => event.key === 'Escape' && setOpen(false);
    const shut = () => setOpen(false);
    window.addEventListener('mousedown', away);
    window.addEventListener('keydown', escape);
    window.addEventListener('resize', shut);
    return () => {
      window.removeEventListener('mousedown', away);
      window.removeEventListener('keydown', escape);
      window.removeEventListener('resize', shut);
    };
  }, [open]);
  const press = (action: () => void) => (event: { preventDefault(): void }) => {
    event.preventDefault();
    action();
  };
  return (
    <div className={`wp-drop${big ? ' big' : ''}${onPress ? ' split' : ''}${open ? ' open' : ''}`} ref={box}>
      {onPress ? (
        <button type="button" className={`wp-tool wp-drop-face${active ? ' active' : ''}`} aria-label={label} title={title ?? label} tabIndex={-1} onMouseDown={press(onPress)}>
          {face}
          {big && caption ? <span className="wp-caption">{caption}</span> : null}
        </button>
      ) : null}
      <button
        type="button"
        className={`wp-tool wp-drop-arrow${!onPress && active ? ' active' : ''}`}
        aria-label={onPress ? t('{label} options', { label }) : label}
        aria-haspopup="menu"
        aria-expanded={open}
        title={onPress ? t('{label}: more', { label }) : (title ?? label)}
        tabIndex={-1}
        onMouseDown={press(() => setOpen((was) => !was))}
      >
        {onPress ? null : face}
        {!onPress && big && caption ? <span className="wp-caption">{caption}</span> : null}
        <Chevron />
      </button>
      {open ? (
        <div
          className="wp-menu"
          role="menu"
          aria-label={label}
          style={at ? { position: 'fixed', top: at.top, left: at.left } : { visibility: 'hidden' }}
          // Keep the page's selection, except where the menu holds a box to type in.
          onMouseDown={(event) => {
            if (!(event.target as HTMLElement).closest('input, select, textarea')) event.preventDefault();
          }}
        >
          {children(() => setOpen(false))}
        </div>
      ) : null}
    </div>
  );
}

function MenuItem({ label, onPick, active, children }: { label: string; onPick(): void; active?: boolean; children?: ReactNode }) {
  return (
    <button
      type="button"
      role="menuitem"
      className={`wp-menu-item${active ? ' active' : ''}`}
      tabIndex={-1}
      onMouseDown={(event) => {
        event.preventDefault();
        onPick();
      }}
    >
      {children ?? label}
    </button>
  );
}

/** A colour grid for a menu, and the way back to none. */
function Palette({ colours, onPick, none, onNone, close }: { colours: string[]; onPick(colour: string): void; none: string; onNone(): void; close(): void }) {
  return (
    <>
      <div className="wp-palette">
        {colours.map((colour) => (
          <button
            key={colour}
            type="button"
            className="wp-swatch"
            style={{ background: colour }}
            aria-label={colour}
            title={colour}
            tabIndex={-1}
            onMouseDown={(event) => {
              event.preventDefault();
              onPick(colour);
              close();
            }}
          />
        ))}
      </div>
      <MenuItem
        label={none}
        onPick={() => {
          onNone();
          close();
        }}
      />
    </>
  );
}

const STYLE_TILES = ['normal', 'title', 'h1', 'h2', 'h3', 'quote'];

/**
 * **Home**, laid out as Word lays it out (from Ken, 21 November: *I want the
 * tool bar to look similar to MS Word so it is familiar with the same
 * functions*): Clipboard, Font, Paragraph, Styles, Editing, Voice — the same
 * groups in the same order, the same pictures, two rows of small tools and a
 * big one where Word has a big one.
 */
function HomeTab({ editor, onFind, painting, onPaint, fonts, onSay, view, onView, speech }: TabProps) {
  const style = editor.getAttributes('textStyle');
  const family = typeof style['fontFamily'] === 'string' ? String(style['fontFamily']).split(',')[0]?.replace(/["']/g, '').trim() : '';
  const size = typeof style['fontSize'] === 'string' ? String(style['fontSize']).replace(/pt$/, '') : '';
  const chain = () => editor.chain().focus();
  const listType = editor.getAttributes('orderedList')['type'];
  const [ink, setInk] = useState('#c00000');
  const [marker, setMarker] = useState('#ffff00');
  const block = editor.isActive('heading') ? 'heading' : 'paragraph';
  const lineHeight = editor.getAttributes(block)['lineHeight'];
  const spaceAfter = editor.getAttributes(block)['spaceAfter'];
  const styleNow = currentStyle(editor);

  const stepSize = (by: 1 | -1) => {
    const now = Number(size || 11);
    const next = by > 0 ? SIZES.find((one) => one > now) : [...SIZES].reverse().find((one) => one < now);
    if (next) chain().setFontSize(`${next}pt`).run();
  };

  const paste = async (plain: boolean) => {
    const asText = (text: string) =>
      chain()
        .insertContent(text.replace(/\r\n?/g, '\n').split('\n').map((line) => ({ type: 'paragraph', content: line ? [{ type: 'text', text: line }] : [] })))
        .run();
    try {
      if (!plain && navigator.clipboard?.read) {
        for (const item of await navigator.clipboard.read()) {
          if (item.types.includes('text/html')) {
            const html = await (await item.getType('text/html')).text();
            // Through the page's own paste handling, so Word's formatting comes in as a paste from Word does.
            editor.view.pasteHTML(html);
            return;
          }
        }
      }
      const text = await navigator.clipboard.readText();
      if (text) asText(text);
    } catch {
      onSay(t('The clipboard could not be read here. Press Ctrl+V to paste.'));
    }
  };

  const clip = (command: 'cut' | 'copy') => {
    editor.commands.focus();
    if (!document.execCommand(command)) onSay(command === 'cut' ? t('Press Ctrl+X to cut.') : t('Press Ctrl+C to copy.'));
  };

  const listKind = (type: 'a' | 'i' | null) =>
    editor.isActive('orderedList')
      ? chain().updateAttributes('orderedList', { type }).run()
      : type
        ? chain().toggleOrderedList().updateAttributes('orderedList', { type }).run()
        : chain().toggleOrderedList().run();

  return (
    <>
      <Group label={t('Clipboard')}>
        <div className="wp-stack-row">
          <Drop label={t('Paste')} title={t('Paste (Ctrl+V)')} face={ICONS.paste} caption={t('Paste')} big onPress={() => void paste(false)}>
            {(close) => (
              <>
                <MenuItem label={t('Keep source formatting')} onPick={() => (close(), void paste(false))} />
                <MenuItem label={t('Keep text only')} onPick={() => (close(), void paste(true))} />
              </>
            )}
          </Drop>
          <div className="wp-stack">
            <Tool label={t('Cut')} title={t('Cut (Ctrl+X)')} onPress={() => clip('cut')}>
              {ICONS.cut}
            </Tool>
            <Tool label={t('Copy')} title={t('Copy (Ctrl+C)')} onPress={() => clip('copy')}>
              {ICONS.copy}
            </Tool>
            <Tool label={t('Format painter')} title={t('Format Painter: copy the formatting here, then select text to paint it on')} active={painting} onPress={onPaint}>
              {ICONS.painter}
            </Tool>
          </div>
        </div>
      </Group>

      <Group label={t('Font')}>
        <div className="wp-rows">
          <div className="wp-row">
            <select
              className="wp-select font"
              aria-label={t('Font')}
              value={family}
              onChange={(event) => {
                const chosen = event.target.value;
                if (chosen === MORE_FONTS) {
                  void fonts.askLocal().then((why) => why && onSay(why));
                  return;
                }
                if (chosen) chain().setFontFamily(chosen).run();
                else chain().unsetFontFamily().run();
              }}
            >
              <option value="">{t('Calibri (Body)')}</option>
              {family && !fonts.groups.some((group) => group.fonts.includes(family)) && !fonts.local?.includes(family) ? (
                <option value={family}>{family}</option>
              ) : null}
              {fonts.groups.map((group) => (
                <optgroup key={t(group.label)} label={t(group.label)}>
                  {group.fonts
                    .filter((font) => font !== 'Calibri')
                    .map((font) => (
                      <option key={font} value={font} style={{ fontFamily: font }}>
                        {font}
                      </option>
                    ))}
                </optgroup>
              ))}
              {fonts.local ? (
                <optgroup label={t('On this computer')}>
                  {fonts.local.map((font) => (
                    <option key={`local-${font}`} value={font} style={{ fontFamily: font }}>
                      {font}
                    </option>
                  ))}
                </optgroup>
              ) : fonts.canAskLocal ? (
                <option value={MORE_FONTS}>{t('All fonts on this computer…')}</option>
              ) : null}
            </select>
            <select
              className="wp-select size"
              aria-label={t('Font size')}
              value={size}
              onChange={(event) => (event.target.value ? chain().setFontSize(`${event.target.value}pt`).run() : chain().unsetFontSize().run())}
            >
              <option value="">11</option>
              {SIZES.filter((one) => one !== 11).map((one) => (
                <option key={one} value={String(one)}>
                  {one}
                </option>
              ))}
            </select>
            <Tool label={t('Increase font size')} title={t('Grow font (Ctrl+])')} onPress={() => stepSize(1)}>
              {ICONS.grow}
            </Tool>
            <Tool label={t('Decrease font size')} title={t('Shrink font (Ctrl+[)')} onPress={() => stepSize(-1)}>
              {ICONS.shrink}
            </Tool>
            <Drop label={t('Change case')} face={<span className="wp-face-text">{t('Aa')}</span>}>
              {(close) =>
                CASES.map((one) => (
                  <MenuItem
                    key={one.id}
                    label={t(one.label)}
                    onPick={() => {
                      close();
                      changeCase(editor, one.id);
                    }}
                  />
                ))
              }
            </Drop>
            <Tool label={t('Clear formatting')} title={t('Clear all formatting from the selection')} onPress={() => chain().unsetAllMarks().run()}>
              {ICONS.clear}
            </Tool>
          </div>
          <div className="wp-row">
            <Tool label={t('Bold')} title={t('Bold (Ctrl+B)')} active={editor.isActive('bold')} onPress={() => chain().toggleBold().run()}>
              <b className="wp-face-text">B</b>
            </Tool>
            <Tool label={t('Italic')} title={t('Italic (Ctrl+I)')} active={editor.isActive('italic')} onPress={() => chain().toggleItalic().run()}>
              <i className="wp-face-text serif">I</i>
            </Tool>
            <Tool label={t('Underline')} title={t('Underline (Ctrl+U)')} active={editor.isActive('underline')} onPress={() => chain().toggleUnderline().run()}>
              <u className="wp-face-text">U</u>
            </Tool>
            <Tool label={t('Strikethrough')} active={editor.isActive('strike')} onPress={() => chain().toggleStrike().run()}>
              <s className="wp-face-text small">{t('ab')}</s>
            </Tool>
            <Tool label={t('Subscript')} title={t('Subscript (Ctrl+=)')} active={editor.isActive('subscript')} onPress={() => chain().unsetSuperscript().toggleSubscript().run()}>
              <span className="wp-face-text small">
                x<sub>2</sub>
              </span>
            </Tool>
            <Tool label={t('Superscript')} title={t('Superscript (Ctrl+Shift+=)')} active={editor.isActive('superscript')} onPress={() => chain().unsetSubscript().toggleSuperscript().run()}>
              <span className="wp-face-text small">
                x<sup>2</sup>
              </span>
            </Tool>
            <span className="wp-divider" />
            <Drop label={t('Text highlight colour')} face={<HighlightIcon colour={marker} />} onPress={() => chain().setHighlight({ color: marker }).run()}>
              {(close) => (
                <Palette
                  colours={HIGHLIGHTS}
                  onPick={(colour) => {
                    setMarker(colour);
                    chain().setHighlight({ color: colour }).run();
                  }}
                  none="No colour"
                  onNone={() => chain().unsetHighlight().run()}
                  close={close}
                />
              )}
            </Drop>
            <Drop label={t('Font colour')} face={<InkIcon colour={ink} />} onPress={() => chain().setColor(ink).run()}>
              {(close) => (
                <Palette
                  colours={INKS}
                  onPick={(colour) => {
                    setInk(colour);
                    chain().setColor(colour).run();
                  }}
                  none="Automatic"
                  onNone={() => chain().unsetColor().run()}
                  close={close}
                />
              )}
            </Drop>
          </div>
        </div>
      </Group>

      <Group label={t('Paragraph')}>
        <div className="wp-rows">
          <div className="wp-row">
            <Tool label={t('Bullets')} active={editor.isActive('bulletList')} onPress={() => chain().toggleBulletList().run()}>
              {ICONS.bullets}
            </Tool>
            <Drop label={t('Numbering')} face={ICONS.numbering} active={editor.isActive('orderedList')} onPress={() => (editor.isActive('orderedList') && !listType ? chain().toggleOrderedList().run() : listKind(null))}>
              {(close) => (
                <>
                  <MenuItem label="1. 2. 3." active={editor.isActive('orderedList') && !listType} onPick={() => (close(), listKind(null))} />
                  <MenuItem label={t('a. b. c.')} active={editor.isActive('orderedList') && listType === 'a'} onPick={() => (close(), listKind('a'))} />
                  <MenuItem label={t('i. ii. iii.')} active={editor.isActive('orderedList') && listType === 'i'} onPick={() => (close(), listKind('i'))} />
                </>
              )}
            </Drop>
            <Tool label={t('Decrease indent')} onPress={() => (editor.isActive('listItem') ? chain().liftListItem('listItem').run() : chain().indentBlocks(-1).run())}>
              {ICONS.outdent}
            </Tool>
            <Tool label={t('Increase indent')} onPress={() => (editor.isActive('listItem') ? chain().sinkListItem('listItem').run() : chain().indentBlocks(1).run())}>
              {ICONS.indent}
            </Tool>
            <span className="wp-divider" />
            <Tool label={t('Sort')} title={t('Sort the selected paragraphs A to Z')} onPress={() => sortParagraphs(editor) || onSay(t('Select two or more paragraphs to sort.'))}>
              {ICONS.sort}
            </Tool>
            <Tool label={t('Show formatting marks')} title={t('Show ¶ and other formatting marks (Ctrl+*)')} active={view.marks} onPress={() => onView({ marks: !view.marks })}>
              {ICONS.pilcrow}
            </Tool>
          </div>
          <div className="wp-row">
            {(['left', 'center', 'right', 'justify'] as const).map((align) => (
              <Tool
                key={align}
                label={t(ALIGN_NAMES[align])}
                title={`${t(ALIGN_NAMES[align])} (Ctrl+${{ left: 'L', center: 'E', right: 'R', justify: 'J' }[align]})`}
                active={editor.isActive({ textAlign: align })}
                onPress={() => chain().setTextAlign(align).run()}
              >
                {ICONS[align === 'left' ? 'alignLeft' : align === 'center' ? 'alignCenter' : align === 'right' ? 'alignRight' : 'justify']}
              </Tool>
            ))}
            <span className="wp-divider" />
            <Drop label={t('Line and paragraph spacing')} face={ICONS.spacing}>
              {(close) => (
                <>
                  <div className="wp-menu-head">{t('Line spacing')}</div>
                  {[1, 1.15, 1.5, 2, 2.5, 3].map((one) => (
                    <MenuItem
                      key={one}
                      label={one.toFixed(one === 1.15 ? 2 : 1)}
                      active={Number(lineHeight) === one}
                      onPick={() => {
                        close();
                        chain().setBlockAttribute('lineHeight', one).run();
                      }}
                    />
                  ))}
                  <div className="wp-menu-head">{t('Space after paragraph')}</div>
                  {[0, 6, 12, 18, 24].map((one) => (
                    <MenuItem
                      key={one}
                      label={`${one} pt`}
                      active={spaceAfter !== null && spaceAfter !== undefined && Number(spaceAfter) === one}
                      onPick={() => {
                        close();
                        chain().setBlockAttribute('spaceAfter', one).run();
                      }}
                    />
                  ))}
                  <MenuItem
                    label={t('Back to the style\'s spacing')}
                    onPick={() => {
                      close();
                      chain().setBlockAttribute('lineHeight', null).setBlockAttribute('spaceAfter', null).run();
                    }}
                  />
                </>
              )}
            </Drop>
          </div>
        </div>
      </Group>

      <Group label={t('Styles')}>
        <div className="wp-gallery" role="listbox" aria-label={t('Styles')}>
          {STYLE_TILES.map((id) => {
            const one = STYLES.find((each) => each.id === id)!;
            return (
              <button
                key={id}
                type="button"
                role="option"
                aria-selected={styleNow === id}
                className={`wp-style-tile${styleNow === id ? ' active' : ''}`}
                title={t(one.label)}
                tabIndex={-1}
                onMouseDown={(event) => {
                  event.preventDefault();
                  applyStyle(editor, id);
                }}
              >
                <span className={`wp-style-sample ${id}`}>{t('AaBbCc')}</span>
                <span className="wp-style-name">{t(one.label)}</span>
              </button>
            );
          })}
          <Drop label={t('All styles')} face={null}>
            {(close) =>
              STYLES.map((one) => (
                <MenuItem
                  key={one.id}
                  label={t(one.label)}
                  active={styleNow === one.id}
                  onPick={() => {
                    close();
                    applyStyle(editor, one.id);
                  }}
                />
              ))
            }
          </Drop>
        </div>
      </Group>

      <Group label={t('Editing')}>
        <div className="wp-stack">
          <Tool label={t('Find')} title={t('Find (Ctrl+F)')} onPress={() => onFind('find')} wide>
            {ICONS.find}
            <span>{t('Find')}</span>
          </Tool>
          <Tool label={t('Replace')} title={t('Find and replace (Ctrl+H)')} onPress={() => onFind('replace')} wide>
            {ICONS.replace}
            <span>{t('Replace')}</span>
          </Tool>
        </div>
      </Group>

      <Group label={t('Voice')}>
        <Tool label={speech.dictating ? t('Stop dictating') : t('Dictate')} title={t('Speak, and the words are typed at the cursor')} active={speech.dictating} onPress={speech.dictate} big>
          {ICONS.dictate}
          <span className="wp-caption">{speech.dictating ? t('Stop') : t('Dictate')}</span>
        </Tool>
      </Group>
    </>
  );
}

function InsertTab({ editor, headerFooter }: TabProps) {
  const picture = useRef<HTMLInputElement>(null);
  const [href, setHref] = useState('');
  const [fill, setFill] = useState<string>(SHAPE_FILLS[0]!);
  const chain = () => editor.chain().focus();
  const inTable = editor.isActive('table');
  const link = () => {
    const target = href.trim();
    if (target) chain().extendMarkRange('link').setLink({ href: /^[a-z]+:/i.test(target) ? target : `https://${target}` }).run();
    setHref('');
  };
  return (
    <>
      <Group label={t('Pages')}>
        <BigTool label={t('Page break')} caption={t('Page Break')} title={t('Page break (Ctrl+Enter)')} icon={BIG.pageBreak} onPress={() => chain().setPageBreak().run()} />
      </Group>
      <Group label={t('Tables')}>
        <Drop label={t('Table')} face={BIG.table} caption={t('Table')} big active={inTable}>
          {(close) => (
            <>
              <MenuItem label={t('Insert a 3 × 3 table')} onPick={() => (close(), chain().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run())} />
              {inTable ? (
                <>
                  <div className="wp-menu-head">{t('This table')}</div>
                  <MenuItem label={t('Row above')} onPick={() => (close(), chain().addRowBefore().run())} />
                  <MenuItem label={t('Row below')} onPick={() => (close(), chain().addRowAfter().run())} />
                  <MenuItem label={t('Column left')} onPick={() => (close(), chain().addColumnBefore().run())} />
                  <MenuItem label={t('Column right')} onPick={() => (close(), chain().addColumnAfter().run())} />
                  {editor.can().mergeCells() ? <MenuItem label={t('Merge cells')} onPick={() => (close(), chain().mergeCells().run())} /> : null}
                  {editor.can().splitCell() ? <MenuItem label={t('Split cell')} onPick={() => (close(), chain().splitCell().run())} /> : null}
                  <MenuItem label={t('Header row on or off')} onPick={() => (close(), chain().toggleHeaderRow().run())} />
                  <MenuItem label={t('Delete row')} onPick={() => (close(), chain().deleteRow().run())} />
                  <MenuItem label={t('Delete column')} onPick={() => (close(), chain().deleteColumn().run())} />
                  <MenuItem label={t('Delete table')} onPick={() => (close(), chain().deleteTable().run())} />
                </>
              ) : null}
            </>
          )}
        </Drop>
      </Group>
      <Group label={t('Illustrations')}>
        <BigTool label={t('Picture…')} caption={t('Pictures')} title={t('Insert a picture from this computer')} icon={BIG.picture} onPress={() => picture.current?.click()} />
        <Drop label={t('Shapes')} title={t('Rectangles, ovals, arrows, stars and more')} face={BIG.shapes} caption={t('Shapes')} big>
          {(close) => (
            <>
              <div className="wp-shapes" role="group" aria-label={t('Shapes')}>
                {SHAPES.map((shape) => (
                  <Tool
                    key={shape.id}
                    label={`Insert ${shape.name.toLowerCase()}`}
                    title={shape.name}
                    onPress={() => {
                      void insertShape(editor, shape.id as ShapeId, fill);
                      close();
                    }}
                  >
                    <span className="wp-shape-icon" aria-hidden dangerouslySetInnerHTML={{ __html: shapeSvg(shape.id, fill) }} />
                  </Tool>
                ))}
              </div>
              <div className="wp-menu-head">{t('Fill')}</div>
              <div className="wp-shape-fills" role="group" aria-label={t('Shape fill')}>
                {[...SHAPE_FILLS, NO_FILL].map((one) => (
                  <button
                    key={one}
                    type="button"
                    className={`wp-swatch${one === NO_FILL ? ' none' : ''}${one === fill ? ' chosen' : ''}`}
                    style={one === NO_FILL ? undefined : { background: one }}
                    aria-label={one === NO_FILL ? t('No fill') : `Fill ${one}`}
                    aria-pressed={one === fill}
                    title={one === NO_FILL ? t('Outline only') : one}
                    tabIndex={-1}
                    onMouseDown={(event) => {
                      event.preventDefault();
                      setFill(one);
                    }}
                  >
                    {one === NO_FILL ? '∅' : null}
                  </button>
                ))}
              </div>
            </>
          )}
        </Drop>
        <input
          ref={picture}
          type="file"
          accept="image/png,image/jpeg,image/gif"
          hidden
          aria-label={t('Choose a picture')}
          onChange={(event) => {
            const chosen = event.target.files?.[0];
            event.target.value = '';
            if (!chosen) return;
            const reader = new FileReader();
            reader.onload = () => {
              if (typeof reader.result === 'string') editor.chain().focus().setImage({ src: reader.result, alt: chosen.name }).run();
            };
            reader.readAsDataURL(chosen);
          }}
        />
      </Group>
      <Group label={t('Header & footer')}>
        <BigTool
          label={t('Header & footer')}
          caption={t('Header & Footer')}
          title={t('Text at the top and foot of every page, with page numbers, the title or the date')}
          icon={BIG.headerFooter}
          active={headerFooter.open}
          onPress={headerFooter.onToggle}
        />
        <Drop label={t('Page numbers')} title={t('Where the page numbers go')} face={BIG.pageNumber} caption={t('Page Number')} big active={headerFooter.pageNumbers !== 'none'}>
          {(close) => (
            <>
              <MenuItem label={t('None')} active={headerFooter.pageNumbers === 'none'} onPick={() => (close(), headerFooter.onPageNumbers('none'))} />
              {PAGE_NUMBER_PRESETS.map((preset) => (
                <MenuItem key={preset.id} label={t(preset.name)} active={headerFooter.pageNumbers === preset.id} onPick={() => (close(), headerFooter.onPageNumbers(preset.id))} />
              ))}
              {headerFooter.pageNumbers === 'custom' ? <div className="wp-menu-head">{t('Your own, in Header & Footer')}</div> : null}
            </>
          )}
        </Drop>
      </Group>
      <Group label={t('Links')}>
        <Drop label={t('Link')} title={t('Make the selection a link')} face={BIG.link} caption={t('Link')} big active={editor.isActive('link')}>
          {(close) => (
            <form
              className="wp-inline-form"
              onSubmit={(event) => {
                event.preventDefault();
                link();
                close();
              }}
            >
              <input
                autoFocus
                aria-label={t('Link address')}
                placeholder={t('https://')}
                defaultValue={String(editor.getAttributes('link')['href'] ?? '')}
                onChange={(event) => setHref(event.target.value)}
              />
              <button type="submit">{t('Link')}</button>
              {editor.isActive('link') ? (
                <button
                  type="button"
                  className="ghost"
                  onClick={() => {
                    chain().extendMarkRange('link').unsetLink().run();
                    close();
                  }}
                >
                  {t('Remove link')}
                </button>
              ) : null}
            </form>
          )}
        </Drop>
      </Group>
      <Group label={t('Text')}>
        <div className="wp-stack">
          <LineTool label={t('Horizontal line')} icon={BIG.rule} onPress={() => chain().setHorizontalRule().run()} />
          <LineTool
            label={t('Date')}
            title={t('Insert today\'s date')}
            icon={BIG.calendar}
            onPress={() => chain().insertContent(new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })).run()}
          />
          <Drop label={t('Symbol')} face={<>{BIG.omega}<span>{t('Symbol')}</span></>}>
            {() => (
              <div className="wp-symbols" role="group" aria-label={t('Symbols')}>
                {SYMBOLS.map((symbol) => (
                  <Tool key={symbol} label={`Insert ${symbol}`} title={symbol} onPress={() => chain().insertContent(symbol).run()}>
                    {symbol}
                  </Tool>
                ))}
              </div>
            )}
          </Drop>
        </div>
      </Group>
    </>
  );
}

function LayoutTab({ pageSetup, onPageSetup, editor }: TabProps) {
  const preset = MARGIN_PRESETS.findIndex(
    (one) =>
      one.margins.top === pageSetup.margins.top &&
      one.margins.right === pageSetup.margins.right &&
      one.margins.bottom === pageSetup.margins.bottom &&
      one.margins.left === pageSetup.margins.left,
  );
  const chain = () => editor.chain().focus();
  const block = editor.isActive('heading') ? 'heading' : 'paragraph';
  const spaceAfter = editor.getAttributes(block)['spaceAfter'];
  return (
    <>
      <Group label={t('Page setup')}>
        <Drop label={t('Margins')} face={BIG.margins} caption={t('Margins')} big>
          {(close) => (
            <>
              {/* As Word shows them (from Ken, 21 November): a picture of the
                  page with its margins, the name, the measurements. */}
              {MARGIN_PRESETS.map((one, index) => (
                <MenuItem key={t(one.label)} label={t(one.label)} active={preset === index} onPick={() => (close(), onPageSetup({ margins: one.margins }))}>
                  <span className="wp-choice">
                    <MarginThumb margins={one.margins} />
                    <span>
                      <span className="wp-choice-name">{t(one.label)}</span>
                      <span className="wp-choice-detail">
                        {tr('Top: {top}", Bottom: {bottom}", Left: {left}", Right: {right}"', { top: one.margins.top, bottom: one.margins.bottom, left: one.margins.left, right: one.margins.right })}
                      </span>
                    </span>
                  </span>
                </MenuItem>
              ))}
              <details className="wp-custom" open={preset < 0}>
                <summary>{t('Custom margins…')}</summary>
                <div className="wp-margin-fields">
                  {(['top', 'bottom', 'left', 'right'] as const).map((side) => (
                    <label key={side} className="wp-field narrow">
                      <span>{tr('{side} (in)', { side: side[0]!.toUpperCase() + side.slice(1) })}</span>
                      <input
                        type="number"
                        min={0}
                        max={4}
                        step={0.05}
                        value={pageSetup.margins[side]}
                        aria-label={t('{side} margin, inches', { side })}
                        onChange={(event) => {
                          const value = Number(event.target.value);
                          if (Number.isFinite(value)) onPageSetup({ margins: { [side]: Math.min(4, Math.max(0, value)) } });
                        }}
                      />
                    </label>
                  ))}
                </div>
              </details>
            </>
          )}
        </Drop>
        <Drop label={t('Orientation')} face={BIG.orientation} caption={t('Orientation')} big>
          {(close) => (
            <>
              <MenuItem label={t('Portrait')} active={pageSetup.orientation === 'portrait'} onPick={() => (close(), onPageSetup({ orientation: 'portrait' }))} />
              <MenuItem label={t('Landscape')} active={pageSetup.orientation === 'landscape'} onPick={() => (close(), onPageSetup({ orientation: 'landscape' }))} />
            </>
          )}
        </Drop>
        <Drop label={t('Size')} title={t('Paper: {name}', { name: paperName(pageSetup) })} face={BIG.size} caption={t('Size')} big>
          {(close) => (
            <>
              <div className="wp-menu-scroll">
                {(Object.keys(PAPER_SIZES) as StandardPaper[]).map((paper) => (
                  <MenuItem key={paper} label={PAPER_SIZES[paper].name} active={pageSetup.paper === paper} onPick={() => (close(), onPageSetup({ paper }))}>
                    <span className="wp-choice-name">{PAPER_SIZES[paper].name}</span>
                    <span className="wp-choice-detail">{inchesLabel(PAPER_SIZES[paper].width, PAPER_SIZES[paper].height)}</span>
                  </MenuItem>
                ))}
              </div>
              {/* The writer's own (from Ken, 21 November: *also custom size feature*). */}
              <details className="wp-custom" open={pageSetup.paper === 'custom'}>
                <summary>{t('Custom size…')}</summary>
                <div className="wp-margin-fields">
                  {(['width', 'height'] as const).map((side) => (
                    <label key={side} className="wp-field narrow">
                      <span>{side === 'width' ? t('Width (in)') : t('Height (in)')}</span>
                      <input
                        type="number"
                        min={1}
                        max={22}
                        step={0.05}
                        value={pageSetup.paper === 'custom' ? pageSetup.customSize[side] : pageSize({ ...pageSetup, orientation: 'portrait' })[side]}
                        aria-label={t('Page {side}, inches', { side })}
                        onChange={(event) => {
                          const value = Number(event.target.value);
                          if (!Number.isFinite(value)) return;
                          const from = pageSetup.paper === 'custom' ? pageSetup.customSize : pageSize({ ...pageSetup, orientation: 'portrait' });
                          onPageSetup({ paper: 'custom', customSize: { ...from, [side]: Math.min(22, Math.max(1, value)) } });
                        }}
                      />
                    </label>
                  ))}
                </div>
              </details>
            </>
          )}
        </Drop>
        <Drop label={t('Breaks')} face={BIG.breaks} caption={t('Breaks')} big>
          {(close) => <MenuItem label={t('Page break — start the next page here')} onPick={() => (close(), chain().setPageBreak().run())} />}
        </Drop>
      </Group>
      <Group label={t('Paragraph')}>
        <div className="wp-stack">
          <LineTool label={t('Indent less')} title={t('Move the paragraph left')} icon={ICONS.outdent} onPress={() => (editor.isActive('listItem') ? chain().liftListItem('listItem').run() : chain().indentBlocks(-1).run())} />
          <LineTool label={t('Indent more')} title={t('Move the paragraph right')} icon={ICONS.indent} onPress={() => (editor.isActive('listItem') ? chain().sinkListItem('listItem').run() : chain().indentBlocks(1).run())} />
          <Drop label={t('Space after')} title={t('Space after the paragraph')} face={<>{ICONS.spacing}<span>{spaceAfter === null || spaceAfter === undefined ? t('Space after: style') : t('Space after: {points} pt', { points: spaceAfter })}</span></>}>
            {(close) => (
              <>
                {[0, 6, 12, 18, 24].map((one) => (
                  <MenuItem key={one} label={`${one} pt`} active={spaceAfter !== null && spaceAfter !== undefined && Number(spaceAfter) === one} onPick={() => (close(), chain().setBlockAttribute('spaceAfter', one).run())} />
                ))}
                <MenuItem label={t('The style\'s own')} onPick={() => (close(), chain().setBlockAttribute('spaceAfter', null).run())} />
              </>
            )}
          </Drop>
        </div>
      </Group>
    </>
  );
}

/**
 * **References** (addendum 43 §11): Word's tab of the same name, on the
 * project's own Reference Library — insert a citation, put a bibliography
 * where the cursor is, open the library and the style, or bring in another
 * project's sources.
 */
function ReferencesTab({ references }: TabProps) {
  return (
    <>
      {/* Word's References tab begins with its table of contents (addendum 42 §19). */}
      <Group label={t('Table of contents')}>
        <BigTool label={t('Table of contents')} caption={t('Contents')} title={t('A table of contents here, from the document\'s headings, with the page each is on; it keeps itself current')} icon={BIG.contents} onPress={references.onContents} />
      </Group>
      {/* Word keeps its notes first on this tab (addendum 42 §18). */}
      <Group label={t('Footnotes')}>
        <BigTool label={t('Insert footnote')} caption={t('Footnote')} title={t('A footnote at the cursor, set at the foot of its page (Ctrl+Alt+F)')} icon={BIG.footnote} onPress={references.onFootnote} />
        <BigTool label={t('Insert endnote')} caption={t('Endnote')} title={t('An endnote at the cursor, set at the end of the document (Ctrl+Alt+D)')} icon={BIG.endnote} onPress={references.onEndnote} />
      </Group>
      <Group label={t('Citations')}>
        <BigTool label={t('Insert citation')} caption={t('Citation')} title={t('Cite a source from the library at the cursor (Ctrl+Shift+C)')} icon={BIG.citation} onPress={references.onCite} />
        <BigTool label={t('Bibliography')} title={t('A bibliography here, listing the sources this document cites; it keeps itself current')} icon={BIG.bibliography} onPress={references.onBibliography} />
      </Group>
      <Group label={t('Library')}>
        <BigTool label={t('Sources & style')} caption={t('Sources & Style')} title={t('The Reference Library, and how this project cites')} icon={BIG.library} onPress={references.onLibrary} />
        <div className="wp-stack">
          <LineTool label={t('Bring in sources')} text={t('Bring in sources…')} title={t('Copy sources from another project\'s library into this one')} icon={BIG.bringIn} onPress={references.onBringIn} />
          <span className="wp-ribbon-note">{references.style}</span>
          <span className="wp-ribbon-note">
            {references.cited === 1 ? t('1 citation') : t('{count} citations', { count: references.cited })} · {references.library === 1 ? t('1 source') : t('{count} sources', { count: references.library })}
          </span>
        </div>
      </Group>
    </>
  );
}

function ReviewTab({ view, onView, words, characters, speech, comments, changes }: TabProps) {
  const none = changes.count === 0;
  const [autocorrect, setAutocorrect] = usePreference('autocorrect', true);
  return (
    <>
      {/* Word's Review tab: comments first (addendum 42 §20). */}
      <Group label={t('Comments')}>
        <BigTool label={t('New comment')} caption={t('New Comment')} title={t('A comment on the selected words (Ctrl+Alt+M)')} icon={BIG.comment} onPress={comments.onNew} />
        <div className="wp-stack">
          <LineTool label={t('Previous comment')} text={t('Previous')} title={t('The comment before this one')} icon={BIG.previous} onPress={comments.onPrevious} disabled={comments.count === 0} />
          <LineTool label={t('Next comment')} text={t('Next')} title={t('The comment after this one')} icon={BIG.next} onPress={comments.onNext} disabled={comments.count === 0} />
          <LineTool label={t('Show comments')} title={t('Show or hide the comments beside the page')} icon={BIG.eye} active={comments.shown} onPress={comments.onShow} />
        </div>
      </Group>
      <Group label={t('Tracking')}>
        <BigTool
          label={t('Track changes')}
          caption={t('Track Changes')}
          title={t('While on, what is typed is underlined and what is deleted is struck through, until accepted or rejected (Ctrl+Shift+E)')}
          icon={BIG.track}
          active={changes.tracking}
          onPress={changes.onTrack}
        />
      </Group>
      <Group label={changes.count === 1 ? t('Changes · 1') : t('Changes · {count}', { count: changes.count })}>
        <Drop label={t('Accept')} title={t('Keep this change and go to the next')} face={BIG.accept} caption={t('Accept')} big onPress={none ? () => undefined : changes.onAccept}>
          {(close) => (
            <>
              <MenuItem label={t('Accept and move to next')} onPick={() => (close(), changes.onAccept())} />
              <MenuItem label={t('Accept all changes')} onPick={() => (close(), changes.onAcceptAll())} />
            </>
          )}
        </Drop>
        <Drop label={t('Reject')} title={t('Undo this change and go to the next')} face={BIG.reject} caption={t('Reject')} big onPress={none ? () => undefined : changes.onReject}>
          {(close) => (
            <>
              <MenuItem label={t('Reject and move to next')} onPick={() => (close(), changes.onReject())} />
              <MenuItem label={t('Reject all changes')} onPick={() => (close(), changes.onRejectAll())} />
            </>
          )}
        </Drop>
        <div className="wp-stack">
          <LineTool label={t('Previous change')} text={t('Previous')} title={t('The change before the cursor')} icon={BIG.previous} onPress={changes.onPrevious} disabled={none} />
          <LineTool label={t('Next change')} text={t('Next')} title={t('The change after the cursor')} icon={BIG.next} onPress={changes.onNext} disabled={none} />
        </div>
      </Group>
      <Group label={t('Speech')}>
        <BigTool label={speech.dictating ? t('Stop dictating') : t('Dictate')} caption={speech.dictating ? t('Stop') : t('Dictate')} title={t('Speak, and the words are typed at the cursor')} icon={ICONS.dictate} active={speech.dictating} onPress={speech.dictate} />
        {speech.canRead && !speech.voicesInstalled ? (
          <BigTool
            label={speech.voicesProgress !== null ? t('Downloading {percent}%', { percent: Math.round(speech.voicesProgress * 100) }) : t('Get voices')}
            title={t('Read aloud uses VC Writer\'s natural voices: download them once (about 100 MB, free, works offline)')}
            icon={BIG.read}
            disabled={speech.voicesProgress !== null}
            onPress={() => void speech.getVoices()}
          />
        ) : (
          <BigTool
            label={speech.reading ? t('Stop reading') : t('Read aloud')}
            caption={speech.reading ? t('Stop') : t('Read Aloud')}
            title={speech.canRead ? t('Hear the selection, or from the cursor to the end') : t('Reading aloud runs in the desktop app')}
            icon={BIG.read}
            active={speech.reading}
            disabled={!speech.canRead}
            onPress={() => void speech.read()}
          />
        )}
        <div className="wp-stack">
          <select className="wp-select" aria-label={t('Reading speed')} value={String(speech.rate)} onChange={(event) => speech.setRate(Number(event.target.value))}>
            {[0.75, 1, 1.25, 1.5, 2].map((rate) => (
              <option key={rate} value={String(rate)}>
                {rate === 1 ? t('Normal speed') : `${rate}×`}
              </option>
            ))}
          </select>
          {speech.voices.length > 0 ? (
            <select className="wp-select voice" aria-label={t('Reading voice')} value={speech.voiceId} onChange={(event) => speech.setVoiceId(event.target.value)}>
              {speech.voices.map((voice) => (
                <option key={voice.id} value={voice.id}>
                  {voice.name}
                </option>
              ))}
            </select>
          ) : null}
        </div>
      </Group>
      <Group label={t('Proofing')}>
        <BigTool label={t('Spelling')} title={t('Underline misspelled words as you type')} icon={BIG.spelling} active={view.spelling} onPress={() => onView({ spelling: !view.spelling })} />
        <BigTool
          label={t('AutoCorrect')}
          title={t('Put common misspellings right as you type (teh → the). Backspace straight after undoes one. Also in Preferences.')}
          icon={BIG.accept}
          active={autocorrect}
          onPress={() => setAutocorrect(!autocorrect)}
        />
        <div className="wp-stack">
          <span className="wp-count">{tr('{words} words', { words: words.toLocaleString() })}</span>
          <span className="wp-count muted">{tr('{characters} characters', { characters: characters.toLocaleString() })}</span>
        </div>
      </Group>
    </>
  );
}

function ViewTab({ view, onView }: TabProps) {
  return (
    <>
      <Group label={t('Views')}>
        <BigTool label={t('Print layout')} caption={t('Print Layout')} title={t('The pages as they print')} icon={BIG.printLayout} active={view.layout === 'print'} onPress={() => onView({ layout: 'print' })} />
        <BigTool label={t('Web layout')} caption={t('Web Layout')} title={t('One continuous column, no pages')} icon={BIG.webLayout} active={view.layout === 'web'} onPress={() => onView({ layout: 'web' })} />
      </Group>
      <Group label={t('Show')}>
        <div className="wp-stack">
          <Tick label={t('Navigation pane')} title={t('The document\'s headings down the side')} on={view.navigation} onToggle={() => onView({ navigation: !view.navigation })} />
          <Tick label={t('Formatting marks')} title={t('Show ¶ at each paragraph\'s end')} on={view.marks} onToggle={() => onView({ marks: !view.marks })} />
          <Tick label={t('Spelling underlines')} title={t('Underline misspelled words as you type')} on={view.spelling} onToggle={() => onView({ spelling: !view.spelling })} />
        </div>
      </Group>
      <Group label={t('Zoom')}>
        <Drop label={t('Zoom')} face={BIG.zoom} caption={t('Zoom')} big>
          {(close) =>
            [0.5, 0.75, 1, 1.25, 1.5, 2].map((zoom) => (
              <MenuItem key={zoom} label={`${Math.round(zoom * 100)}%`} active={view.fit === 'none' && view.zoom === zoom} onPick={() => (close(), onView({ zoom, fit: 'none' }))} />
            ))
          }
        </Drop>
        <BigTool label="100%" title={t('Actual size')} icon={<span className="wp-hundred">100</span>} active={view.fit === 'none' && view.zoom === 1} onPress={() => onView({ zoom: 1, fit: 'none' })} />
        <div className="wp-stack">
          <LineTool label={t('One page')} title={t('The whole page in the window')} icon={BIG.onePage} active={view.fit === 'page'} onPress={() => onView({ fit: 'page', layout: 'print' })} />
          <LineTool label={t('Page width')} title={t('The page as wide as the window')} icon={BIG.pageWidth} active={view.fit === 'width'} onPress={() => onView({ fit: 'width', layout: 'print' })} />
        </div>
      </Group>
    </>
  );
}
