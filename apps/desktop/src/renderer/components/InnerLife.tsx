import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  INNER_LIFE_PROMPTS,
  addMustShowItem,
  forgetLostTags,
  isUnused,
  leaveOutNote,
  lostTags,
  mustShowStatus,
  neighbouringOpenNotes,
  notePlace,
  notesInOrder,
  noteStatus,
  plannedFor,
  removeMustShowItem,
  reopenNote,
  setNoteAnswers,
  solveNote,
  starAnswer,
  starredIdea,
  tagMustShow,
  untagMustShow,
  unitsInStoryOrder,
  beatsForUnit,
  unusedByCharacter,
  unusedCount,
  updateMustShowItem,
  newId,
  type InnerLifeAnswer,
  type InnerLifeNote,
  type InnerLifePrompt,
  type MustShowItem,
  type MustShowStatus,
  type NoteStatus,
  type ProjectFile,
} from '@vcwriter/domain';
import { N_, t, useLanguage } from '../i18n';
import { ScriptAsidesContext, type ScriptAsides } from './script-asides';

/**
 * **Inner life on screen and the Must show list** (the adaptation spec,
 * Phase 2), for a screenplay: in the Adaptation page's screenplay pane and in
 * Screenwriting with the novel closed alike.
 *
 * - Each Thought's note sits in the script where it belongs, drawn beside the
 *   lines (never one of them, so never printed or exported).
 * - The Inner life panel down the right lists the notes (by character, scene
 *   and status) and each character's Must show items.
 * - Opening a note brings up the dialog: the passage, the fixed questions, a
 *   box for each, a star for the idea to use. **The app asks; it never
 *   proposes an idea.** Closing saves.
 * - *Write in scene* puts the cursor at the note, inserting nothing, with the
 *   starred idea beside it, until the writer marks the line that shows it.
 */

export const PROMPTS: Record<InnerLifePrompt, { approach: string; question: string }> = {
  behaviour: { approach: N_('Behaviour'), question: N_('What does the character do, or avoid doing, because of this thought?') },
  object: { approach: N_('Object'), question: N_('Is there something they could hold, hide, keep or destroy that carries it?') },
  dialogue: { approach: N_('Dialogue'), question: N_('Could they say something that means this without saying it, or lie about it?') },
  another_character: { approach: N_('Another character'), question: N_('Who could notice it, provoke it or misread it?') },
  setting: { approach: N_('Setting'), question: N_('What in the place, light, weather or sound could echo it?') },
  contrast: { approach: N_('Contrast'), question: N_('What if they act the opposite of what they feel, and we can tell?') },
  earlier_scene: { approach: N_('Earlier scene'), question: N_('Could we show the event behind the thought instead?') },
  voice_over: { approach: N_('Voice-over'), question: N_('Does it need to be heard in their own words?') },
  cut: { approach: N_('Cut'), question: N_('Does the scene already make this clear without it?') },
};

export const NOTE_WORDS: Record<NoteStatus, string> = { open: N_('Open'), solved: N_('Solved'), left_out: N_('Left out') };
export const ITEM_WORDS: Record<MustShowStatus, string> = {
  not_used: N_('Not used'),
  planned: N_('Planned'),
  used: N_('Used'),
  check: N_('Check'),
  left_out: N_('Left out'),
};

const nameOf = (file: ProjectFile, characterId: string | null) =>
  characterId ? (file.characters.find((one) => (one.id as string) === characterId)?.name ?? '') : '';
const sceneTitle = (file: ProjectFile, unitId: string | null) => {
  if (!unitId) return '';
  const units = unitsInStoryOrder(file);
  const at = units.findIndex((unit) => (unit.id as string) === unitId);
  return at < 0 ? '' : units[at]!.title.trim() || t('Scene {number}', { number: at + 1 });
};

/** Whether a screenplay uses any of this: the Inner life button shows for these. */
export const usesInnerLife = (file: ProjectFile) =>
  Boolean(file.adaptedFrom) || (file.innerLifeNotes ?? []).length > 0 || (file.mustShowItems ?? []).length > 0;

/** The count on the Inner life button: open notes and unused items. */
export const innerLifeCount = (file: ProjectFile) =>
  (file.innerLifeNotes ?? []).filter((note) => noteStatus(file, note) === 'open').length +
  (file.mustShowItems ?? []).filter((item) => isUnused(mustShowStatus(file, item)) && !item.noteId).length;

interface Writing {
  noteId: string;
  idea: string;
}

/**
 * Wraps a screenplay editor: draws the notes in it, and holds the panel, the
 * dialog and the Write-in-scene strip. `open` is the panel.
 */
export function InnerLifeProvider({
  file,
  onUpdate,
  open,
  onClose,
  children,
}: {
  file: ProjectFile;
  onUpdate(mutate: (current: ProjectFile) => ProjectFile): void;
  open: boolean;
  onClose(): void;
  children: ReactNode;
}) {
  useLanguage();
  const [noteOpen, setNoteOpen] = useState<string | null>(null);
  const [writing, setWriting] = useState<Writing | null>(null);
  const root = useRef<HTMLDivElement>(null);
  // The last script line the writer was in, and what they had selected in it: for tagging and solving.
  const lastLine = useRef<{ elementId: string; start: number; end: number } | null>(null);

  useEffect(() => {
    const note = () => {
      const active = document.activeElement as HTMLTextAreaElement | null;
      if (!active || !root.current?.contains(active) || !active.closest('.script-view')) return;
      const elementId = active.closest('[data-element-id]')?.getAttribute('data-element-id');
      if (elementId) lastLine.current = { elementId, start: active.selectionStart ?? 0, end: active.selectionEnd ?? 0 };
    };
    document.addEventListener('selectionchange', note);
    document.addEventListener('focusin', note);
    return () => {
      document.removeEventListener('selectionchange', note);
      document.removeEventListener('focusin', note);
    };
  }, []);

  const notes = file.innerLifeNotes ?? [];
  const items = file.mustShowItems ?? [];

  const asides = useMemo<ScriptAsides | null>(() => {
    if (notes.length === 0 && items.length === 0) return null;
    const map = new Map<string, { before: ReactNode[]; after: ReactNode[] }>();
    const at = (id: string) => {
      if (!map.has(id)) map.set(id, { before: [], after: [] });
      return map.get(id)!;
    };
    for (const note of notes) {
      const place = notePlace(file, note);
      if (!place) continue;
      const status = noteStatus(file, note);
      const marker = (
        <button
          key={note.id}
          type="button"
          className={`il-marker il-${status}`}
          contentEditable={false}
          onClick={() => setNoteOpen(note.id)}
          title={t('Inner life: how do we see this on screen?')}
        >
          <span className="il-marker-kind">
            {t('Inner life')} · {t(NOTE_WORDS[status])}
            {note.characterId ? ` · ${nameOf(file, note.characterId).toUpperCase()}` : ''}
          </span>
          <span className="il-marker-text">{note.passage}</span>
        </button>
      );
      at(place.elementId)[place.where === 'after' ? 'after' : 'before'].push(marker);
    }
    // A scene's planned items, shown at its top.
    for (const unit of unitsInStoryOrder(file)) {
      const planned = plannedFor(file, unit.id as string).filter((item) => !item.noteId);
      if (planned.length === 0) continue;
      const first = beatsForUnit(file, unit.id).flatMap((beat) => beat.manuscript.elements)[0];
      if (!first) continue;
      at(first.id as string).before.unshift(
        <div key={`planned-${unit.id}`} className="il-planned" contentEditable={false}>
          <strong>{t('Must show here')}</strong>
          {planned.map((item) => (
            <span key={item.id}>
              {item.characterId ? `${nameOf(file, item.characterId).toUpperCase()}: ` : ''}
              {item.text}
            </span>
          ))}
        </div>,
      );
    }
    return (elementId) => {
      const one = map.get(elementId);
      return one ? { before: one.before.length ? one.before : undefined, after: one.after.length ? one.after : undefined } : null;
    };
  }, [file, notes, items]);

  /** Write in scene: the cursor at the note, nothing typed. */
  const writeInScene = (note: InnerLifeNote, idea: string) => {
    setNoteOpen(null);
    onClose();
    setWriting({ noteId: note.id, idea });
    window.setTimeout(() => {
      const place = notePlace(file, note);
      if (!place) return;
      const box = root.current?.querySelector<HTMLTextAreaElement>(`.script-view [data-element-id="${place.elementId}"] textarea`);
      if (!box) return;
      box.scrollIntoView({ block: 'center' });
      box.focus();
      const end = place.where === 'after' ? box.value.length : 0;
      box.setSelectionRange(end, end);
    }, 60);
  };

  const lost = lostTags(file);
  const note = noteOpen ? notes.find((one) => one.id === noteOpen) ?? null : null;

  return (
    <div className="il-root" ref={root}>
      <ScriptAsidesContext.Provider value={asides}>{children}</ScriptAsidesContext.Provider>
      {lost.length > 0 ? (
        <div className="il-notice" role="status">
          {t('The script text that showed {items} was deleted, so it is Not used again.', {
            items: [...new Set(lost.map((one) => `“${one.item.text.length > 40 ? `${one.item.text.slice(0, 40)}…` : one.item.text}”`))].join(', '),
          })}
          <button type="button" className="ghost small" onClick={() => onUpdate(forgetLostTags)}>
            {t('OK')}
          </button>
        </div>
      ) : null}
      {writing ? (
        <div className="il-strip" role="status">
          <span className="muted small">{t('Write the line that shows it. Your idea:')}</span>
          <span className="il-strip-idea">{writing.idea || t('(no idea starred)')}</span>
          <button
            type="button"
            className="primary small"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              const line = lastLine.current;
              if (!line) return;
              onUpdate((current) => solveNote(current, writing.noteId, line.elementId));
              setWriting(null);
            }}
          >
            {t('Mark solved by the line I am on')}
          </button>
          <button type="button" className="ghost small" onClick={() => { setNoteOpen(writing.noteId); setWriting(null); }}>
            {t('Back to the note')}
          </button>
          <button type="button" className="ghost small" onClick={() => setWriting(null)}>
            {t('Close')}
          </button>
        </div>
      ) : null}
      {open ? (
        <InnerLifePanel
          file={file}
          onUpdate={onUpdate}
          onClose={onClose}
          onOpenNote={setNoteOpen}
          lastLine={() => lastLine.current}
        />
      ) : null}
      {note ? (
        <InnerLifeDialog
          key={note.id}
          file={file}
          note={note}
          onUpdate={onUpdate}
          onClose={() => setNoteOpen(null)}
          onGo={setNoteOpen}
          onWriteInScene={writeInScene}
        />
      ) : null}
    </div>
  );
}

/** The Inner life panel: the notes, and the Must show list by character. */
function InnerLifePanel({
  file,
  onUpdate,
  onClose,
  onOpenNote,
  lastLine,
}: {
  file: ProjectFile;
  onUpdate(mutate: (current: ProjectFile) => ProjectFile): void;
  onClose(): void;
  onOpenNote(noteId: string): void;
  lastLine(): { elementId: string; start: number; end: number } | null;
}) {
  const [tab, setTab] = useState<'notes' | 'must'>('notes');
  const [who, setWho] = useState<string>('');
  const [scene, setScene] = useState<string>('');
  const [status, setStatus] = useState<string>('open');
  const notes = notesInOrder(file).filter(
    (note) =>
      (!who || note.characterId === who) && (!scene || note.unitId === scene) && (!status || noteStatus(file, note) === status),
  );
  const people = file.characters.filter((one) => !one.deletedAt);
  const units = unitsInStoryOrder(file);
  return (
    <aside className="il-panel" aria-label={t('Inner life')}>
      <header className="il-head">
        <h3>{t('Inner life')}</h3>
        <span className="chip-group" role="tablist">
          <button type="button" role="tab" aria-selected={tab === 'notes'} className={tab === 'notes' ? 'chip on' : 'chip'} onClick={() => setTab('notes')}>
            {t('Notes')}
          </button>
          <button type="button" role="tab" aria-selected={tab === 'must'} className={tab === 'must' ? 'chip on' : 'chip'} onClick={() => setTab('must')}>
            {t('Must show')}
          </button>
        </span>
        <button type="button" className="ghost small" onClick={onClose} aria-label={t('Close')}>
          ✕
        </button>
      </header>
      {tab === 'notes' ? (
        <>
          <div className="il-filters">
            <select aria-label={t('Character')} value={who} onChange={(event) => setWho(event.target.value)}>
              <option value="">{t('Every character')}</option>
              {people.map((one) => (
                <option key={one.id} value={one.id}>
                  {one.name}
                </option>
              ))}
            </select>
            <select aria-label={t('Scene')} value={scene} onChange={(event) => setScene(event.target.value)}>
              <option value="">{t('Every scene')}</option>
              {units.map((unit) => (
                <option key={unit.id} value={unit.id}>
                  {sceneTitle(file, unit.id as string)}
                </option>
              ))}
            </select>
            <select aria-label={t('Status')} value={status} onChange={(event) => setStatus(event.target.value)}>
              <option value="">{t('Any status')}</option>
              {(['open', 'solved', 'left_out'] as const).map((one) => (
                <option key={one} value={one}>
                  {t(NOTE_WORDS[one])}
                </option>
              ))}
            </select>
          </div>
          {notes.length === 0 ? (
            <p className="muted small">{(file.innerLifeNotes ?? []).length === 0 ? t('No notes yet. In the Adaptation page, label a thought in the novel Thought (Ctrl+6) and it waits here as a note.') : t('No notes match.')}</p>
          ) : null}
          <ul className="il-list">
            {notes.map((note) => (
              <li key={note.id}>
                <button type="button" className="il-row" onClick={() => onOpenNote(note.id)}>
                  <span className="muted small">
                    {t(NOTE_WORDS[noteStatus(file, note)])} · {sceneTitle(file, note.unitId)}
                    {note.characterId ? ` · ${nameOf(file, note.characterId)}` : ''}
                  </span>
                  <span>{note.passage.length > 160 ? `${note.passage.slice(0, 160)}…` : note.passage}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <MustShowList file={file} onUpdate={onUpdate} lastLine={lastLine} />
      )}
    </aside>
  );
}

/** Each character's Must show items, with what is still unused counted, and adding and tagging. */
function MustShowList({
  file,
  onUpdate,
  lastLine,
  only,
}: {
  file: ProjectFile;
  onUpdate(mutate: (current: ProjectFile) => ProjectFile): void;
  lastLine?: () => { elementId: string; start: number; end: number } | null;
  /** Just this character (the character's own page). */
  only?: string;
}) {
  const [draft, setDraft] = useState('');
  const [forWho, setForWho] = useState<string>(only ?? '');
  const [say, setSay] = useState<string | null>(null);
  const people = file.characters.filter((one) => !one.deletedAt && (!only || (one.id as string) === only));
  const groups: { id: string | null; name: string }[] = [
    ...people.map((one) => ({ id: one.id as string, name: one.name })),
    ...(only ? [] : [{ id: null, name: t('No one in particular') }]),
  ];
  const units = unitsInStoryOrder(file);
  const tag = (item: MustShowItem) => {
    const line = lastLine?.();
    if (!line) {
      setSay(t('Select the script text that shows it, then press Tag.'));
      return;
    }
    onUpdate((current) => tagMustShow(current, item.id, line));
    setSay(null);
  };
  return (
    <div className="il-must">
      <form
        className="il-add"
        onSubmit={(event) => {
          event.preventDefault();
          if (!draft.trim()) return;
          onUpdate((current) => addMustShowItem(current, { characterId: forWho || null, text: draft }).file);
          setDraft('');
        }}
      >
        <input aria-label={t('Something the audience must see')} placeholder={t('A trait, fear, habit, backstory, relationship or change…')} value={draft} onChange={(event) => setDraft(event.target.value)} />
        {only ? null : (
          <select aria-label={t('Whose')} value={forWho} onChange={(event) => setForWho(event.target.value)}>
            <option value="">{t('No one in particular')}</option>
            {people.map((one) => (
              <option key={one.id} value={one.id}>
                {one.name}
              </option>
            ))}
          </select>
        )}
        <button type="submit" className="ghost small">
          {t('Add')}
        </button>
      </form>
      {say ? <p className="muted small">{say}</p> : null}
      {groups.map((group) => {
        const mine = (file.mustShowItems ?? []).filter((item) => item.characterId === group.id);
        if (mine.length === 0) return null;
        const unused = unusedCount(file, group.id ? { characterId: group.id } : {});
        return (
          <section key={group.id ?? 'none'} className="il-group">
            <h4>
              {group.name}{' '}
              <span className="muted small">
                {group.id ? t('{count} not yet shown', { count: unused }) : t('{count} not yet shown', { count: mine.filter((item) => isUnused(mustShowStatus(file, item))).length })}
              </span>
            </h4>
            <ul className="il-list">
              {mine.map((item) => {
                const status = mustShowStatus(file, item);
                return (
                  <li key={item.id} className={`il-item il-${status}`}>
                    <span className="il-item-status small">{t(ITEM_WORDS[status])}</span>
                    <span className="il-item-text">{item.text}</span>
                    {item.tags.length > 0 ? (
                      <span className="muted small">
                        {t('Shown in: {places}', {
                          places: item.tags.map((one) => `“${one.quote.length > 30 ? `${one.quote.slice(0, 30)}…` : one.quote}”`).join(', '),
                        })}
                      </span>
                    ) : null}
                    <span className="il-item-acts">
                      <select
                        aria-label={t('Planned for')}
                        value={item.plannedUnitId ?? ''}
                        onChange={(event) => onUpdate((current) => updateMustShowItem(current, item.id, { plannedUnitId: event.target.value || null }))}
                      >
                        <option value="">{t('Not planned')}</option>
                        {units.map((unit) => (
                          <option key={unit.id} value={unit.id}>
                            {t('Planned for {scene}', { scene: sceneTitle(file, unit.id as string) })}
                          </option>
                        ))}
                      </select>
                      {lastLine ? (
                        <button type="button" className="ghost small" onMouseDown={(event) => event.preventDefault()} onClick={() => tag(item)} title={t('Tag the script text you selected as showing this')}>
                          {t('Tag')}
                        </button>
                      ) : null}
                      {item.tags.length > 0 ? (
                        <button type="button" className="ghost small" onClick={() => onUpdate((current) => item.tags.reduce((one, each) => untagMustShow(one, item.id, each.elementId), current))}>
                          {t('Untag')}
                        </button>
                      ) : null}
                      <button type="button" className="ghost small" onClick={() => onUpdate((current) => updateMustShowItem(current, item.id, { leftOut: !item.leftOut }))}>
                        {item.leftOut ? t('Bring back') : t('Leave out')}
                      </button>
                      {item.noteId ? null : (
                        <button type="button" className="ghost small" onClick={() => onUpdate((current) => removeMustShowItem(current, item.id))}>
                          {t('Remove')}
                        </button>
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
      {(file.mustShowItems ?? []).length === 0 ? <p className="muted small">{t('Nothing on the list yet. Every Thought adds an item; add others here.')}</p> : null}
    </div>
  );
}

/** On a character's page: their Must show items and how many are unused. */
export function MustShowForCharacter({ file, characterId, onUpdate }: { file: ProjectFile; characterId: string; onUpdate(mutate: (current: ProjectFile) => ProjectFile): void }) {
  useLanguage();
  const count = unusedCount(file, { characterId });
  return (
    <details className="il-character" open={count > 0}>
      <summary>
        {t('Must show')} · <span className="muted">{t('{count} not yet shown', { count })}</span>
      </summary>
      <MustShowList file={file} onUpdate={onUpdate} only={characterId} />
    </details>
  );
}

/**
 * **The Inner life dialog.** The thought at the top, with its character and
 * scene; the fixed questions, a box for each and one for an idea that fits
 * none; a star for the idea to use. Closing, Next and Previous save.
 */
function InnerLifeDialog({
  file,
  note,
  onUpdate,
  onClose,
  onGo,
  onWriteInScene,
}: {
  file: ProjectFile;
  note: InnerLifeNote;
  onUpdate(mutate: (current: ProjectFile) => ProjectFile): void;
  onClose(): void;
  onGo(noteId: string): void;
  onWriteInScene(note: InnerLifeNote, idea: string): void;
}) {
  const [answers, setAnswers] = useState<InnerLifeAnswer[]>(() => {
    const kept = [...note.answers];
    for (const prompt of INNER_LIFE_PROMPTS) {
      if (!kept.some((one) => one.prompt === prompt)) kept.push({ id: newId(), prompt, text: '', starred: false });
    }
    if (!kept.some((one) => one.prompt === 'own')) kept.push({ id: newId(), prompt: 'own', text: '', starred: false });
    return kept;
  });
  const latest = useRef(answers);
  latest.current = answers;
  const save = useCallback(() => {
    const now = latest.current;
    const before = JSON.stringify(note.answers.map(({ prompt, text, starred }) => ({ prompt, text, starred })));
    const after = JSON.stringify(now.filter((one) => one.text.trim() || one.starred).map(({ prompt, text, starred }) => ({ prompt, text, starred })));
    if (before !== after) onUpdate((current) => setNoteAnswers(current, note.id, now));
  }, [note, onUpdate]);
  // Closing at any time saves what was typed.
  useEffect(() => () => save(), [save]);
  const status = noteStatus(file, note);
  const near = neighbouringOpenNotes(file, note.id);
  const idea = answers.find((one) => one.starred)?.text ?? starredIdea(note)?.text ?? '';
  const set = (id: string, text: string) => setAnswers((current) => current.map((one) => (one.id === id ? { ...one, text } : one)));
  const ordered = [
    ...INNER_LIFE_PROMPTS.flatMap((prompt) => answers.filter((one) => one.prompt === prompt)),
    ...answers.filter((one) => one.prompt === 'own'),
  ];
  return (
    <div className="adapt-dialog il-dialog" role="dialog" aria-label={t('Inner life')}>
      <h3>{t('How do we see this on screen?')}</h3>
      <blockquote className="il-passage">{note.passage}</blockquote>
      <p className="muted small">
        {[note.characterId ? nameOf(file, note.characterId) : null, sceneTitle(file, note.unitId), t(NOTE_WORDS[status])].filter(Boolean).join(' · ')}
      </p>
      <div className="il-prompts">
        {ordered.map((answer) => (
          <label key={answer.id} className={answer.starred ? 'il-prompt starred' : 'il-prompt'}>
            <span className="il-prompt-head">
              <strong>{answer.prompt === 'own' ? t('Your own idea') : t(PROMPTS[answer.prompt].approach)}</strong>
              <span className="muted small">{answer.prompt === 'own' ? t('Anything that fits none of the questions.') : t(PROMPTS[answer.prompt].question)}</span>
            </span>
            <span className="il-prompt-row">
              <textarea rows={2} value={answer.text} onChange={(event) => set(answer.id, event.target.value)} />
              <button
                type="button"
                className={answer.starred ? 'il-star on' : 'il-star'}
                aria-pressed={answer.starred}
                aria-label={t('Use this idea')}
                title={t('Use this idea')}
                disabled={!answer.text.trim()}
                onClick={() => setAnswers((current) => starAnswer(current, answer.id))}
              >
                ★
              </button>
            </span>
          </label>
        ))}
      </div>
      <div className="adapt-dialog-acts">
        <button type="button" className="ghost" disabled={!near.previous} onClick={() => near.previous && (save(), onGo(near.previous))}>
          {t('Previous')}
        </button>
        <button type="button" className="ghost" disabled={!near.next} onClick={() => near.next && (save(), onGo(near.next))}>
          {t('Next')}
        </button>
        <span className="adapt-gap" />
        {status === 'left_out' || status === 'solved' ? (
          <button type="button" className="ghost" onClick={() => { save(); onUpdate((current) => reopenNote(current, note.id)); }}>
            {t('Reopen')}
          </button>
        ) : (
          <button type="button" className="ghost" onClick={() => { save(); onUpdate((current) => leaveOutNote(current, note.id)); onClose(); }}>
            {t('Leave out')}
          </button>
        )}
        <button type="button" className="primary" onClick={() => { save(); onWriteInScene(note, idea); }}>
          {t('Write in scene')}
        </button>
        <button type="button" className="ghost" onClick={onClose}>
          {t('Close')}
        </button>
      </div>
    </div>
  );
}

/**
 * **The final check** before printing or exporting a screenplay: everything
 * still unused, by character. It never blocks: *Continue* goes ahead.
 */
export function FinalCheckDialog({ file, onContinue, onCancel }: { file: ProjectFile; onContinue(): void; onCancel(): void }) {
  useLanguage();
  const groups = unusedByCharacter(file);
  return (
    <div className="adapt-dialog il-final" role="dialog" aria-label={t('Before you print or export')}>
      <h3>{t('Before you print or export')}</h3>
      <p className="muted small">{t('These Must show items are not in the script yet. You can go ahead anyway; nothing here is printed.')}</p>
      {groups.map((group) => (
        <section key={group.characterId ?? 'none'}>
          <h4>{group.name || t('No one in particular')}</h4>
          <ul>
            {group.items.map((item) => (
              <li key={item.id}>
                {item.text} <span className="muted small">· {t(ITEM_WORDS[mustShowStatus(file, item)])}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <div className="adapt-dialog-acts">
        <button type="button" className="ghost" onClick={onCancel}>
          {t('Go back')}
        </button>
        <button type="button" className="primary" onClick={onContinue}>
          {t('Continue')}
        </button>
      </div>
    </div>
  );
}

/** Whether a final check is owed before this file is printed or exported. */
export const finalCheckOwed = (file: ProjectFile) => file.project.format === 'screenplay' && unusedByCharacter(file).length > 0;
