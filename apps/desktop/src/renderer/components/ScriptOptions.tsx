import { t, N_ } from '../i18n';
import { useEffect, useRef } from 'react';
import { isProseFormat, nounsFor, type ProjectFormat } from '@vcwriter/domain';
import type { ScriptDisplay, ScriptLayout } from './StoryView';

/**
 * How the page itself looks (addendum 02 §6.3).
 *
 * Paper and ink are the writer's, not the program's. Some people write on
 * white, some on the cream a paperback is printed on, some on black at two
 * in the morning; the face and its size are the same kind of choice. None of
 * it is project data — a colleague opening the file should not inherit
 * somebody's dark mode — so it lives with the other per-machine preferences.
 *
 * The one thing that is *not* free here is the geometry. The column is sixty
 * characters of a monospaced face because that is what makes a page a page,
 * so the faces on offer are the ones a manuscript is actually set in, and
 * the size is a page zoom rather than a font size.
 */
export interface PageStyle {
  paper: string;
  ink: string;
  face: string;
  /** Off: the page takes the workspace's own colours instead. */
  on: boolean;
}

/** The face value that means *as the document was set*. */
export const IMPORTED_FACE = 'imported';

export const PAPER_FACES: ReadonlyArray<{ value: string; label: string }> = [
  { value: "'Courier New', Courier, ui-monospace, monospace", label: 'Courier' },
  { value: "'Courier Prime', 'Courier New', Courier, monospace", label: 'Courier Prime' },
  { value: "'Consolas', 'Menlo', ui-monospace, monospace", label: 'Consolas' },
  { value: "'Georgia', 'Times New Roman', serif", label: 'Georgia' },
  { value: "'Times New Roman', Times, serif", label: 'Times' },
  { value: "'Iowan Old Style', 'Palatino Linotype', Palatino, serif", label: 'Palatino' },
  // Not a face but a rule: each paragraph in the face and size the Word
  // document it came from gave it (addendum 21 §3); the rest as Courier.
  { value: IMPORTED_FACE, label: N_('As imported') },
];

export const PAPERS: ReadonlyArray<{ paper: string; ink: string; label: string }> = [
  { paper: '#ffffff', ink: '#000000', label: N_('White') },
  { paper: '#f6f1e4', ink: '#111111', label: N_('Cream') },
  { paper: '#eaeff2', ink: '#0d1b23', label: N_('Cool grey') },
  { paper: '#1b1b1e', ink: '#e8e4d9', label: N_('Night') },
];

export const DEFAULT_PAGE_STYLE: PageStyle = {
  on: true,
  paper: '#ffffff',
  ink: '#000000',
  face: PAPER_FACES[0]!.value,
};

interface ScriptOptionsProps {
  open: boolean;
  onClose(): void;
  style: PageStyle;
  onStyle(next: PageStyle): void;
  display: ScriptDisplay;
  onDisplay(next: ScriptDisplay): void;
  scriptLayout: ScriptLayout;
  onScriptLayout(next: ScriptLayout): void;
  /**
   * The project's format, and **not a boolean**.
   *
   * It answers two questions rather than one: whether there are sluglines to
   * switch (a novel has none) and what this format calls its parts, so §14's
   * *never forced to work around Scene or Beat* is kept here like everywhere
   * else. A `prose` flag could only answer the first.
   */
  format: ProjectFormat;
}

/**
 * The gear on the Script: everything about how the page looks, in one place
 * rather than strung across the bar above it.
 */
export function ScriptOptions({
  open,
  onClose,
  style,
  onStyle,
  display,
  onDisplay,
  scriptLayout,
  onScriptLayout,
  format,
}: ScriptOptionsProps) {
  const panel = useRef<HTMLDivElement>(null);

  // Clicking anywhere else puts it away, which is what a popover should do.
  useEffect(() => {
    if (!open) return;
    const away = (event: MouseEvent) => {
      if (!panel.current?.contains(event.target as Node)) onClose();
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    // Deferred: the click that opened it must not be the one that shuts it.
    const timer = window.setTimeout(() => document.addEventListener('mousedown', away), 0);
    document.addEventListener('keydown', escape);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('mousedown', away);
      document.removeEventListener('keydown', escape);
    };
  }, [open, onClose]);

  if (!open) return null;
  // The third copy of "Chapter or Scene?" this sweep found, and the last.
  const prose = isProseFormat(format);
  const nouns = nounsFor(format);
  const toggle = (key: keyof ScriptDisplay) => onDisplay({ ...display, [key]: !display[key] });

  return (
    // Named apart from the gear that opens it, so "Page options" means the
    // control and nothing else.
    <div className="script-options-panel" ref={panel} role="dialog" aria-label={t('How the page looks')}>
      <h4>{t('The page')}</h4>
      <div className="paper-swatches" role="group" aria-label={t('Paper')}>
        {PAPERS.map((choice) => (
          <button
            key={choice.label}
            type="button"
            className={style.on && style.paper === choice.paper ? 'paper-swatch on' : 'paper-swatch'}
            aria-label={t(choice.label)}
            aria-pressed={style.on && style.paper === choice.paper}
            title={t(choice.label)}
            style={{ background: choice.paper, color: choice.ink }}
            onClick={() => onStyle({ ...style, on: true, paper: choice.paper, ink: choice.ink })}
          >
            {t('Aa')}
          </button>
        ))}
      </div>

      <div className="option-row">
        <label className="field">
          {t('Paper')}
          <input
            type="color"
            aria-label={t('Paper colour')}
            value={style.paper}
            onChange={(event) => onStyle({ ...style, on: true, paper: event.target.value })}
          />
        </label>
        <label className="field">
          {t('Ink')}
          <input
            type="color"
            aria-label={t('Text colour')}
            value={style.ink}
            onChange={(event) => onStyle({ ...style, on: true, ink: event.target.value })}
          />
        </label>
      </div>

      <label className="field">
        {t('Typeface')}
        <select
          aria-label={t('Typeface')}
          value={style.face}
          onChange={(event) => onStyle({ ...style, face: event.target.value })}
        >
          {PAPER_FACES.map((face) => (
            <option key={face.label} value={face.value}>
              {t(face.label)}
            </option>
          ))}
        </select>
      </label>
      <p className="muted">
        {t('The column stays sixty characters wide whatever the face: that is what makes a page a page. Use the size control beside the layout to make it bigger.')}
      </p>

      <h4>{t('Layout')}</h4>
      <label className="field">
        {t('The page is')}
        <select
          aria-label={t('Script layout')}
          value={scriptLayout}
          onChange={(event) => onScriptLayout(event.target.value as ScriptLayout)}
        >
          <option value="flow">{t('One continuous column')}</option>
          <option value="pages">{t('Sheets of paper')}</option>
        </select>
      </label>

      <h4>{t('What shows')}</h4>
      <div className="option-checks">
        {prose ? null : <Check label={`${nouns.unit} headings`} on={display.headings} onClick={() => toggle('headings')} />}
        <Check label={`${nouns.unit} names`} on={display.sceneNames} onClick={() => toggle('sceneNames')} />
        <Check label={`${nouns.sub} names`} on={display.beatNames} onClick={() => toggle('beatNames')} />
        <Check label={prose ? `${nouns.unit} breaks` : t('Acts')} on={display.acts} onClick={() => toggle('acts')} />
        {scriptLayout === 'flow' ? (
          <Check label={t('Page breaks')} on={display.pages} onClick={() => toggle('pages')} />
        ) : null}
      </div>
    </div>
  );
}

function Check({ label, on, onClick }: { label: string; on: boolean; onClick(): void }) {
  return (
    <label className="check">
      <input type="checkbox" aria-label={label} checked={on} onChange={onClick} />
      <span>{label}</span>
    </label>
  );
}
