import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { updateResearchItem, type ProjectFile, type ResearchItem } from '@vcwriter/domain';
import { t, useLanguage } from '../i18n';

/**
 * **A note, open beside the writing** (from Ken, 4 December: *if you select the
 * note, you should be able to see a pop-up window with that note in it … so
 * you can edit or take out of that note and add it, or use it as reference
 * while you're writing*).
 *
 * A small window over the page, not instead of it: the writing stays where it
 * was, and the note can be read, changed, copied from, or put in the page at
 * the cursor. Dragged by its bar to wherever it is out of the way; more than
 * one can be open, each its own.
 */
export function NoteBeside({
  file,
  note,
  index,
  onUpdate,
  onPlace,
  onRewrite,
  onClose,
}: {
  file: ProjectFile;
  note: ResearchItem;
  /** Which of those open this is: each opens a little lower than the last. */
  index: number;
  onUpdate(mutate: (current: ProjectFile) => ProjectFile): void;
  /** Its text into the page where the cursor is; the reason, where it cannot. */
  onPlace(note: ResearchItem): string | null;
  onRewrite(note: ResearchItem): void;
  onClose(): void;
}) {
  useLanguage();
  const [at, setAt] = useState({ right: 24 + index * 18, top: 120 + index * 28 });
  const from = useRef<{ x: number; y: number; right: number; top: number } | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const live = file.researchItems.find((one) => one.id === note.id) ?? note;

  const grab = (event: ReactPointerEvent<HTMLElement>) => {
    if ((event.target as HTMLElement).closest('input, button, textarea')) return;
    event.preventDefault();
    from.current = { x: event.clientX, y: event.clientY, ...at };
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  };
  const drag = (event: ReactPointerEvent<HTMLElement>) => {
    const start = from.current;
    if (!start) return;
    setAt({
      right: Math.max(0, Math.min(window.innerWidth - 120, start.right - (event.clientX - start.x))),
      top: Math.max(0, Math.min(window.innerHeight - 60, start.top + (event.clientY - start.y))),
    });
  };

  return (
    <section className="note-beside" role="dialog" aria-label={t('Note: {title}', { title: live.title || t('Untitled note') })} style={{ right: at.right, top: at.top }}>
      <header
        className="note-beside-bar"
        title={t('Drag to move this note out of the way')}
        onPointerDown={grab}
        onPointerMove={drag}
        onPointerUp={() => (from.current = null)}
      >
        <input
          className="note-beside-title"
          aria-label={t('Note title')}
          value={live.title}
          placeholder={t('Untitled note')}
          onChange={(event) => onUpdate((current) => updateResearchItem(current, live.id, { title: event.target.value }))}
        />
        <button type="button" className="note-beside-close" onClick={onClose}>
          {t('Close')}
        </button>
      </header>
      <textarea
        className="note-beside-body"
        aria-label={t('Note')}
        value={live.body}
        onChange={(event) => onUpdate((current) => updateResearchItem(current, live.id, { body: event.target.value }))}
      />
      <footer className="note-beside-actions">
        <button
          type="button"
          className="primary small"
          title={t('Put this note’s text in the page where your cursor is')}
          onClick={() => setSaid(onPlace(live))}
        >
          {t('Place at my cursor')}
        </button>
        <button type="button" className="ghost small" onClick={() => onRewrite(live)}>
          {t('Rewrite and place…')}
        </button>
        <span className="muted small">{said ?? t('Select any part of it to copy.')}</span>
      </footer>
    </section>
  );
}
