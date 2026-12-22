import { t } from '../i18n';
import { ask } from '../ask';
import { useCallback, useEffect, useState } from 'react';
import {
  archiveFolders,
  captureKeyName,
  captureTitle,
  phoneNoteGroups,
  transferNotes,
  type CaptureItem,
  type PhoneProjectName,
  type ProjectFile,
  type ProjectFormat,
} from '@vcwriter/domain';
import type { DeletedNoteSummary } from '../../preload/index';

/**
 * **The phone's notes by hand, and the archive** (addendum 27 §25, from Ken:
 * *it will show you the notes available on the phone, because if the projects
 * don't match perfectly, it's not going to really work automatically
 * transferring. So you'll be able to see which note groups are on the phone.
 * You can select the project and it will sync and transfer those. Once they're
 * transferred, those notes need to go into an archive… And you can also delete
 * it from the actual desktop app*).
 *
 * Two panels beside the inbox in Research ▸ Mobile App. **On the phone** is
 * every note still waiting that this project's inbox does not show, grouped
 * by the phone project it was said in, each group with one press that files
 * it here (`transferNotes`). **Archive** is what has been filed or set aside,
 * to read back or delete.
 *
 * No bridge means no phone — the tests and a build without the cloud — which
 * is an empty list rather than an error, `usePhoneNotes`' rule.
 */

/** A folder's day as a writer reads it. */
const dayName = (day: string | null): string =>
  day ? new Date(`${day}T12:00:00`).toLocaleDateString([], { dateStyle: 'medium' }) : 'Undated';

const when = (iso: string | null): string => (iso ? new Date(iso).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : '');

export function PhoneGroups({
  file,
  onUpdate,
  onTransferred,
}: {
  file: ProjectFile;
  onUpdate(mutate: (current: ProjectFile) => ProjectFile): void;
  /** After a group lands, so the inbox and the archive can read again. */
  onTransferred?: () => void;
}) {
  const [notes, setNotes] = useState<CaptureItem[]>([]);
  const [projects, setProjects] = useState<PhoneProjectName[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (typeof window.vcwriter?.listPhoneNotes !== 'function') return;
    setLoading(true);
    const said = await window.vcwriter.listPhoneNotes();
    setLoading(false);
    if (!said.ok || !said.data) {
      setError(said.error ?? t('The phone’s notes could not be read'));
      return;
    }
    setError(null);
    setNotes(said.data.notes);
    setProjects(said.data.projects);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const groups = phoneNoteGroups(notes, projects, file.project.id as string);
  const format = file.project.format as ProjectFormat;

  const transfer = async (key: string, group: CaptureItem[], title: string) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      // Worked out before the update runs, so a second run cannot file twice.
      const result = transferNotes(file, group);
      onUpdate(() => result.file);
      let unrecorded = 0;
      for (const filed of result.filed) {
        const written = await window.vcwriter?.resolveCapture?.(filed);
        if (written && !written.ok) unrecorded += 1;
      }
      setDone(
        (result.filed.length === 1
          ? t('1 note from “{title}” filed in this project and moved to the archive.', { title })
          : t('{count} notes from “{title}” filed in this project and moved to the archive.', { count: result.filed.length, title })) +
          (unrecorded ? t(' {unrecorded} could not be marked as transferred on the server, so they may show here again.', { unrecorded }) : ''),
      );
      if (open === key) setOpen(null);
      await load();
      onTransferred?.();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('Those notes could not be transferred'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mobile-inbox phone-groups">
      <header className="mobile-inbox-head">
        <p className="muted small">
          {t('Every note waiting on the phone that this project’s inbox does not show, by the project it was dictated into. Transfer a group to file its notes here; they move to the Archive.')}
        </p>
        <button type="button" className="ghost small" onClick={() => void load()} disabled={loading}>
          {loading ? t('Looking…') : t('Refresh')}
        </button>
      </header>
      {error ? <p className="muted small mobile-inbox-error">{error}</p> : null}
      {done ? <p className="notice small" role="status">{done}</p> : null}

      {groups.length === 0 ? (
        <p className="muted empty-state">{loading ? t('Looking for notes…') : t('Nothing else waiting on the phone.')}</p>
      ) : (
        <ul className="phone-group-list">
          {groups.map((group) => {
            const key = group.projectId ?? 'none';
            return (
              <li key={key} className="phone-group">
                <div className="phone-group-head">
                  <button type="button" className="ghost phone-group-name" onClick={() => setOpen(open === key ? null : key)} aria-expanded={open === key}>
                    {open === key ? '▾' : '▸'} <strong>{group.title}</strong>
                    <span className="count muted">{group.notes.length}</span>
                  </button>
                  <button type="button" className="raised small" disabled={busy} onClick={() => void transfer(key, group.notes, group.title)}>
                    {t('Transfer to this project')}
                  </button>
                </div>
                {open === key ? (
                  <ul className="mobile-list">
                    {group.notes.map((note) => (
                      <li key={note.id as string} className="mobile-note">
                        <div className="mobile-note-head">
                          <strong className="mobile-subject">
                            {captureKeyName(note.category ?? 'idea', format)}
                            {note.subjectName ? ` · ${note.subjectName}` : ''}
                          </strong>
                          <span className="muted small">{when(note.capturedAt)}</span>
                        </div>
                        <p className="mobile-text">{note.rawText || captureTitle(note)}</p>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function NoteArchive({ file, refresh = 0 }: { file: ProjectFile; refresh?: number }) {
  const [notes, setNotes] = useState<CaptureItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (typeof window.vcwriter?.listArchivedNotes !== 'function') return;
    setLoading(true);
    const said = await window.vcwriter.listArchivedNotes();
    setLoading(false);
    if (!said.ok || !said.data) {
      setError(said.error ?? t('The archive could not be read'));
      return;
    }
    setError(null);
    setNotes(said.data);
  }, []);

  useEffect(() => {
    void load();
  }, [load, refresh]);

  const remove = async (ids: string[], question: string) => {
    if (ids.length === 0 || !(await ask(question))) return;
    const said = await window.vcwriter?.deleteCaptures?.(ids);
    if (said && !said.ok) {
      setError(said.error ?? t('Those notes could not be deleted'));
      return;
    }
    setNotes((now) => now.filter((one) => !ids.includes(one.id as string)));
  };

  const format = file.project.format as ProjectFormat;
  const folders = archiveFolders(notes);

  return (
    <div className="mobile-inbox note-archive">
      <header className="mobile-inbox-head">
        <p className="muted small">
          {t('Notes from the phone that have been transferred, in a folder for each day and project. Their words are in the project already; this is the backup. A deleted folder or note goes to Recently deleted for 30 days.')}
        </p>
        <button type="button" className="ghost small" onClick={() => void load()} disabled={loading}>
          {loading ? t('Looking…') : t('Refresh')}
        </button>
        {notes.length > 0 ? (
          <button
            type="button"
            className="ghost small danger-text"
            onClick={() =>
              void remove(
                notes.map((one) => one.id as string),
                notes.length === 1
                  ? t('Delete all 1 archived note? What they became in your projects stays.')
                  : t('Delete all {count} archived notes? What they became in your projects stays.', { count: notes.length }),
              )
            }
          >
            {t('Delete all')}
          </button>
        ) : null}
      </header>
      {error ? <p className="muted small mobile-inbox-error">{error}</p> : null}
      {folders.length === 0 ? (
        <p className="muted empty-state">{loading ? t('Looking…') : t('The archive is empty.')}</p>
      ) : (
        // **A folder per day and project** (addendum 27 §29, from Ken: *put it
        // in a single folder… by date and by title of that project… and then
        // you can delete it by the folder*). Closed until opened, so the
        // archive reads as a shelf rather than a list.
        <ul className="phone-group-list archive-folders">
          {folders.map((folder) => (
            <li key={folder.key} className="phone-group">
              <div className="phone-group-head">
                <button
                  type="button"
                  className="ghost phone-group-name"
                  onClick={() => setOpen(open === folder.key ? null : folder.key)}
                  aria-expanded={open === folder.key}
                >
                  {open === folder.key ? '▾' : '▸'} 📁 <strong>{dayName(folder.day)} — {folder.title}</strong>
                  <span className="count muted">{folder.notes.length}</span>
                </button>
                <button
                  type="button"
                  className="ghost small danger-text"
                  aria-label={t('Delete the folder {day} — {title}', { day: dayName(folder.day), title: folder.title })}
                  onClick={() =>
                    void remove(
                      folder.notes.map((one) => one.id as string),
                      folder.notes.length === 1
                        ? t('Delete the folder “{day} — {title}” and its 1 note? What they became in your project stays.', { day: dayName(folder.day), title: folder.title })
                        : t('Delete the folder “{day} — {title}” and its {count} notes? What they became in your project stays.', {
                            day: dayName(folder.day),
                            title: folder.title,
                            count: folder.notes.length,
                          }),
                    )
                  }
                >
                  {t('Delete folder')}
                </button>
              </div>
              {open === folder.key ? (
                <ul className="mobile-list">
                  {folder.notes.map((note) => (
                    <li key={note.id as string} className="mobile-note">
                      <div className="mobile-note-head">
                        <strong className="mobile-subject">
                          {captureKeyName(note.category ?? 'idea', format)}
                          {note.subjectName ? ` · ${note.subjectName}` : ''}
                        </strong>
                        <span className="muted small">{when(note.capturedAt)}</span>
                        <button
                          type="button"
                          className="ghost small"
                          aria-label={t('Delete this archived note')}
                          onClick={() => void remove([note.id as string], t('Delete this archived note? What it became in your project stays.'))}
                        >
                          {t('Delete')}
                        </button>
                      </div>
                      <p className="mobile-text">{note.rawText || captureTitle(note)}</p>
                    </li>
                  ))}
                </ul>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * Recently deleted (addendum 27 §34): every note deleted anywhere, kept 30
 * days. Restore puts it back exactly as it was; Delete now removes it sooner.
 */
export function RecentlyDeletedNotes({ refresh = 0 }: { refresh?: number }) {
  const [notes, setNotes] = useState<DeletedNoteSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (typeof window.vcwriter?.listDeletedNotes !== 'function') return;
    setLoading(true);
    const answer = await window.vcwriter.listDeletedNotes();
    setLoading(false);
    if (!answer.ok || !answer.data) {
      setError(answer.error ?? t('Recently deleted could not be read'));
      return;
    }
    setError(null);
    setNotes(answer.data);
  }, []);

  useEffect(() => {
    void load();
  }, [load, refresh]);

  const restore = async (ids: string[]) => {
    const answer = await window.vcwriter?.restoreDeletedNotes?.(ids);
    if (answer && !answer.ok) {
      setError(answer.error ?? t('Those notes could not be restored'));
      return;
    }
    const count = answer?.data ?? 0;
    setSaid(count === 1 ? t('Restored.') : t('{count} notes restored.', { count }));
    await load();
  };

  const remove = async (ids: string[], question: string) => {
    if (ids.length === 0 || !(await ask(question))) return;
    const answer = await window.vcwriter?.removeDeletedNotes?.(ids);
    if (answer && !answer.ok) {
      setError(answer.error ?? t('Those notes could not be removed'));
      return;
    }
    setNotes((now) => now.filter((one) => !ids.includes(one.id)));
  };

  const all = notes.map((one) => one.id);
  return (
    <div className="mobile-inbox recently-deleted">
      <header className="mobile-inbox-head">
        <p className="muted small">
          {t('Notes deleted on the phone, here or on the website stay here for 30 days. Restore puts a note back where it was.')}
        </p>
        <button type="button" className="ghost small" onClick={() => void load()} disabled={loading}>
          {loading ? t('Looking…') : t('Refresh')}
        </button>
        {notes.length > 1 ? (
          <>
            <button type="button" className="ghost small" onClick={() => void restore(all)}>
              {t('Restore all')}
            </button>
            <button
              type="button"
              className="ghost small danger-text"
              onClick={() => void remove(all, t('Remove all {notes} notes for good? They cannot be restored after this.', { notes: notes.length }))}
            >
              {t('Empty')}
            </button>
          </>
        ) : null}
      </header>
      {error ? <p className="muted small mobile-inbox-error">{error}</p> : null}
      {said ? <p className="notice small" role="status">{said}</p> : null}
      {notes.length === 0 ? (
        <p className="muted empty-state">{loading ? t('Looking…') : t('Nothing has been deleted.')}</p>
      ) : (
        <ul className="mobile-list">
          {notes.map((note) => (
            <li key={note.id} className="mobile-note">
              <div className="mobile-note-head">
                <strong className="mobile-subject">{note.filedInto ?? t('Phone note')}</strong>
                <span className="muted small">
                  {when(note.capturedAt)} · {note.daysLeft === 1 ? t('1 day left') : t('{daysLeft} days left', { daysLeft: note.daysLeft })}
                </span>
                <button type="button" className="ghost small" onClick={() => void restore([note.id])}>
                  {t('Restore')}
                </button>
                <button
                  type="button"
                  className="ghost small danger-text"
                  onClick={() => void remove([note.id], t('Remove this note for good? It cannot be restored after this.'))}
                >
                  {t('Delete now')}
                </button>
              </div>
              <p className="mobile-text">{note.text || '(no text)'}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
