import { N_, t, useLanguage } from '../i18n';
import { useEffect, useMemo, useState, type DragEvent } from 'react';
import { NoteMark } from './NoteMark';
import { folderFolded, nounsFor, noteUsed, outlineFolders, type NotePlace, type OutlineFolder, type ProjectFile, type ResearchItem, type ResearchItemId } from '@vcwriter/domain';

/**
 * The outline beside the notes (addendum 28 §7).
 *
 * From Ken: *bundle ideas in folders by dragging from the notes screen into
 * the right side bar which will have the sections or categories from the
 * outline — chapter and subsections… you can see your chapters, sections,
 * subsections, ideas in the right side bar and you can quickly drag into the
 * folders.*
 *
 * Every folder is a part of the outline, read off it (`outlineFolders`), so
 * there is nothing to make here: a chapter added in the Outliner is a folder
 * here. A note dropped on one is filed there — one field on the note — and its
 * shelf folder is untouched. Under each folder are the notes filed in it; a
 * red ✕ in the corner says one is on the track. Click a note to see it,
 * double-click to rewrite it.
 */
export interface OutlineSidebarProps {
  file: ProjectFile;
  /** What is being dragged in the room, so a folder can take it. */
  dragging: { kind: 'item' | 'folder' | 'capture'; id: string } | null;
  selectedId: ResearchItemId | null;
  onFile(dragging: { kind: 'item' | 'capture'; id: string }, place: NotePlace): void;
  onDragNote(id: ResearchItemId | null): void;
  onSelect(item: ResearchItem): void;
  onRewrite(item: ResearchItem): void;
  onHide(): void;
  /** The folder whose notes are open in the pane beside, if any. */
  openKey?: string | null;
  /**
   * Open a folder's notes in the pane beside the outline (from Ken: *you open
   * that chapter, section, scene, and it has another right-hand list of those
   * notes that were dropped in*). The arrow still folds; the name opens.
   */
  onOpenFolder?(folder: OutlineFolder): void;
  /**
   * Fold or unfold folders that are rows of the outline, on the outline itself,
   * so the Outliner folds with them and the fold is kept with the project
   * (from Ken, 11 November: *same functionality as in the outline page*).
   * Absent, every fold is this column's own, for the session.
   */
  onFold?(folders: OutlineFolder[], collapsed: boolean): void;
  /** Take a filed note back out of the outline, to the notes (from Ken, 11 November). */
  onBackToNotes?(note: ResearchItem): void;
  /**
   * **Find it in the outline** (from Ken, 6 December: *right-click on a sorted
   * note and find it in the outline quickly*): the note to show, with a count
   * that changes each time it is asked for, so asking twice shows it twice.
   * Its folder and every folder above it open, and it is scrolled to and lit.
   */
  reveal?: { id: ResearchItemId; nonce: number } | null;
  /**
   * **Character work being sorted into a scene** (from Ken): a trait, a
   * moment, an arc point or a theme dragged from Research. A row takes it as
   * it takes a note, and `onPlace` puts it in that row's scene.
   */
  placing?: boolean;
  onPlace?(place: NotePlace): void;
  /** How much has been placed in a row's scene, shown on the row. */
  placedCount?(place: NotePlace): number;
}

const KIND_LABEL: Record<OutlineFolder['kind'], string> = {
  chapter: N_('Chapter'),
  section: N_('Section'),
  subsection: N_('Subsection'),
  idea: N_('Idea'),
  heading: N_('Heading'),
};

const KIND_MARK: Record<OutlineFolder['kind'], string> = {
  chapter: '▤',
  section: '▣',
  subsection: '◈',
  idea: '✦',
  heading: '▤',
};

/**
 * A folder's kind in the project's own words: a script's section is a Scene
 * and its subsection a Beat, a novel's a Chapter's sections and Passages (the
 * noun table), never a textbook's Section and Subsection in a screenplay.
 */
const kindLabel = (file: ProjectFile, kind: OutlineFolder['kind']): string => {
  const nouns = nounsFor(file.project.format);
  if (kind === 'section') return t(nouns.unit);
  if (kind === 'subsection') return t(nouns.sub);
  return t(KIND_LABEL[kind]);
};

export function OutlineSidebar({ file, dragging, selectedId, onFile, onDragNote, onSelect, onRewrite, onHide, openKey = null, onOpenFolder, onFold, onBackToNotes, reveal = null, placing = false, onPlace, placedCount }: OutlineSidebarProps) {
  useLanguage();
  const folders = useMemo(() => outlineFolders(file), [file]);
  /** Folds of folders with no outline row to keep them on (or all, without `onFold`). */
  const [localClosed, setClosed] = useState<ReadonlySet<string>>(() => new Set());
  const sharedFold = (folder: OutlineFolder): boolean | null => (onFold ? folderFolded(file, folder) : null);
  const closed = useMemo(
    () => new Set(folders.filter((folder) => sharedFold(folder) ?? localClosed.has(folder.key)).map((folder) => folder.key)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [folders, localClosed, file, onFold],
  );
  const foldable = (folder: OutlineFolder, index: number) =>
    folder.notes.length > 0 || (folders[index + 1]?.depth ?? -1) > folder.depth;
  const fold = (targets: OutlineFolder[], collapsed: boolean) => {
    const shared = targets.filter((folder) => sharedFold(folder) !== null);
    if (shared.length > 0) onFold?.(shared, collapsed);
    const own = targets.filter((folder) => sharedFold(folder) === null).map((folder) => folder.key);
    setClosed((current) => {
      const next = new Set(current);
      for (const key of own) {
        if (collapsed) next.add(key);
        else next.delete(key);
      }
      return next;
    });
  };
  /** How many folders a folded one hides: everything deeper, up to the next at its level. */
  const hiddenUnder = (index: number): number => {
    let count = 0;
    for (let at = index + 1; at < folders.length && folders[at]!.depth > folders[index]!.depth; at += 1) count += 1;
    return count;
  };
  const [found, setFound] = useState<string | null>(null);
  useEffect(() => {
    if (!reveal) return;
    const index = folders.findIndex((folder) => folder.notes.some((note) => note.id === reveal.id));
    if (index === -1) return;
    // The folder, and each one above it: the nearest shallower folder, up to the top.
    const opening: OutlineFolder[] = [folders[index]!];
    let depth = folders[index]!.depth;
    for (let at = index - 1; at >= 0 && depth > 0; at -= 1) {
      if (folders[at]!.depth < depth) {
        opening.push(folders[at]!);
        depth = folders[at]!.depth;
      }
    }
    const shut = opening.filter((folder) => closed.has(folder.key));
    if (shut.length > 0) fold(shut, false);
    setFound(reveal.id as string);
    const timer = window.setTimeout(() => {
      document
        .querySelector(`.research-outline-notes li[data-note-id="${reveal.id as string}"]`)
        ?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }, 60);
    const clear = window.setTimeout(() => setFound(null), 1800);
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(clear);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reveal?.nonce]);
  const [over, setOver] = useState<string | null>(null);
  const droppable = (dragging !== null && dragging.kind !== 'folder') || placing;
  const fromBook = folders.some((folder) => !folder.fromOutline) && folders.some((folder) => folder.fromOutline);

  const drop = (folder: OutlineFolder) => (event: DragEvent) => {
    event.preventDefault();
    setOver(null);
    if (placing) {
      onPlace?.(folder.place);
      return;
    }
    if (!dragging || dragging.kind === 'folder') return;
    onFile({ kind: dragging.kind, id: dragging.id }, folder.place);
  };

  return (
    <aside className="research-outline" aria-label={t('Outline folders')}>
      <header className="research-outline-head">
        <h3>{t('Outline')}</h3>
        {/* Fold the lot to the chapters, or open everything (from Ken: *I want
            to be able to collapse the sections and subsections and chapters*). */}
        {folders.length > 0 ? (
          <span className="research-outline-folding">
            <button
              type="button"
              className="ghost small"
              title={t('Fold every chapter, section and subsection')}
              onClick={() => fold(folders.filter((one, index) => foldable(one, index)), true)}
            >
              {t('Collapse all')}
            </button>
            <button type="button" className="ghost small" title={t('Open every chapter, section and subsection')} onClick={() => fold(folders, false)}>
              {t('Expand all')}
            </button>
          </span>
        ) : null}
        <button type="button" className="ghost small" aria-label={t('Hide the outline')} title={t('Hide the outline')} onClick={onHide}>
          ›
        </button>
      </header>
      {folders.length === 0 ? (
        <p className="muted small research-outline-empty">
          {t('No chapters yet. Add chapters, sections, subsections and ideas in the Outliner and they show here as folders to drag notes into.')}
        </p>
      ) : (
        <>
          <p className="muted small research-outline-hint">{t('Drag a note onto a folder. Double-click a note to rewrite it. ↩, or dragging it back to the notes, takes it out again.')}</p>
          <ul className="research-outline-list">
            {folders.map((folder, index) => {
              // A folded chapter hides its sections and subsections too: the
              // folders after it that sit deeper, up to the next at its level.
              const hiddenBy = folders
                .slice(0, index)
                .reverse()
                .reduce<{ depth: number; hidden: boolean }>(
                  (walk, above) => {
                    if (walk.hidden || above.depth >= walk.depth) return walk;
                    return { depth: above.depth, hidden: closed.has(above.key) };
                  },
                  { depth: folder.depth, hidden: false },
                );
              if (hiddenBy.hidden) return null;
              const open = !closed.has(folder.key);
              const hasInside = folder.notes.length > 0 || (folders[index + 1]?.depth ?? -1) > folder.depth;
              const label = `${folder.number ? `${folder.number} ` : ''}${folder.title || kindLabel(file, folder.kind)}`;
              return (
                <li key={folder.key} className={`research-outline-folder kind-${folder.kind}`}>
                  {fromBook && !folder.fromOutline && folders[index - 1]?.fromOutline ? (
                    <p className="research-outline-group muted small">{t('In the book, not in the outline')}</p>
                  ) : null}
                  <div
                    className={`research-outline-row${over === folder.key ? ' over' : ''}${droppable ? ' droppable' : ''}`}
                    style={{ paddingLeft: 8 + folder.depth * 14 }}
                    onDragOver={(event) => {
                      if (!droppable) return;
                      event.preventDefault();
                      if (over !== folder.key) setOver(folder.key);
                    }}
                    onDragLeave={() => setOver((current) => (current === folder.key ? null : current))}
                    onDrop={drop(folder)}
                  >
                    <button
                      type="button"
                      className="research-outline-toggle research-outline-fold"
                      aria-expanded={open}
                      aria-label={open ? t('Fold {label}', { label }) : t('Unfold {label}', { label })}
                      disabled={!hasInside}
                      onClick={() => fold([folder], open)}
                    >
                      <span className="research-outline-chevron" aria-hidden="true">
                        {hasInside ? (open ? '▾' : '▸') : ''}
                      </span>
                    </button>
                    <button
                      type="button"
                      className={`research-outline-toggle research-outline-open${openKey === folder.key ? ' open' : ''}`}
                      aria-label={t('Open {label}', { label })}
                      title={folder.notes.length > 0 ? (folder.notes.length === 1 ? t('See the note filed here') : t('See the {count} notes filed here', { count: folder.notes.length })) : t('Nothing filed here yet — drag a note onto it')}
                      onClick={() => onOpenFolder?.(folder)}
                    >
                      <span className="research-outline-mark" title={kindLabel(file, folder.kind)}>
                        {KIND_MARK[folder.kind]}
                      </span>
                      <span className="research-outline-title">{label}</span>
                      {placedCount && placedCount(folder.place) > 0 ? (
                        <span className="research-outline-placed" title={t('{count} pieces of character work and theme placed in this scene', { count: placedCount(folder.place) })}>
                          ◆ {placedCount(folder.place)}
                        </span>
                      ) : null}
                      {!open && hiddenUnder(index) > 0 ? (
                        <span className="research-outline-hidden" title={`${hiddenUnder(index)} folded away inside`}>
                          {hiddenUnder(index)}
                        </span>
                      ) : null}
                      {folder.notes.length > 0 ? (
                        <span className="count muted" title={`${folder.used} of ${folder.notes.length} on the track`}>
                          {folder.used > 0 ? `${folder.used}/` : ''}
                          {folder.notes.length}
                        </span>
                      ) : null}
                    </button>
                  </div>
                  {open && folder.notes.length > 0 ? (
                    <ul className="research-outline-notes" style={{ paddingLeft: 22 + folder.depth * 14 }}>
                      {folder.notes.map((note) => {
                        const used = noteUsed(file, note);
                        return (
                          <li key={note.id} data-note-id={note.id} className={found === note.id ? 'found' : undefined}>
                            <button
                              type="button"
                              className={`research-outline-note${used ? ' used' : ' waiting'}${selectedId === note.id ? ' selected' : ''}`}
                              draggable
                              onDragStart={(event) => {
                                event.dataTransfer.effectAllowed = 'move';
                                event.dataTransfer.setData('text/plain', note.title);
                                onDragNote(note.id);
                              }}
                              onDragEnd={() => onDragNote(null)}
                              onClick={() => onSelect(note)}
                              onDoubleClick={() => onRewrite(note)}
                              title={used ? t('A note, used in the book (green N). Double-click to rewrite.') : t('A note (N), sorted here and not in the manuscript yet: yellow until it is used. Double-click to rewrite and place it.')}
                            >
                              <NoteMark used={used} />
                              <span className="research-outline-note-title">{note.title}</span>
                            </button>
                            {onBackToNotes ? (
                              <button
                                type="button"
                                className="research-outline-back"
                                aria-label={t('Back to notes: {title}', { title: note.title })}
                                title={t('Back to the notes, to drag onto another part')}
                                onClick={() => onBackToNotes(note)}
                              >
                                ↩
                              </button>
                            ) : null}
                          </li>
                        );
                      })}
                    </ul>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </aside>
  );
}
