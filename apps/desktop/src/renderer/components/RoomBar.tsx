import React, { useEffect, useMemo, useState } from 'react';
import { contributorsIn, type ProjectFile } from '@vcwriter/domain';
import { useRoom } from '../room';
import { t, useLanguage } from '../i18n';

/**
 * Whose draft this is, above the work (addendum 07 §6.2).
 *
 * The bar answers the question a writer in a room asks before any other: *am I
 * looking at mine?* Four writers' windows of one script are otherwise
 * identical, and a note typed into the wrong one is the mistake this exists to
 * prevent.
 *
 * It carries two controls and no more. **Clean reading** takes every colour off
 * the page, because a draft has to be read at some point as it will be read
 * outside the room. **Picking a contributor** marks their work rather than
 * hiding everyone else's — a script with the other three writers' scenes taken
 * out of it is not a script, it is a pile of fragments.
 *
 * Nothing here when there is no room, which is the desktop and the plain
 * preview: a script with one author has nothing to attribute.
 */
export const RoomBar = ({
  file,
  looking,
}: {
  file: ProjectFile | null;
  /**
   * What the writer is looking at, which is what decides where a submission
   * goes (§10). The Script is a pass on the script; Research, the Sculptor and
   * the Outliner are ideas. The button reads this rather than asking.
   */
  looking: 'script' | 'research';
}): React.ReactElement | null => {
  useLanguage();
  const room = useRoom();
  const { identity, byAuthor, you, author, readOnly, only, setOnly, cleanReading, setCleanReading } = room;

  const contributors = useMemo(
    () => (file ? contributorsIn(file, byAuthor) : []),
    [file, byAuthor],
  );

  if (!identity) return null;

  // Whose this is. On a desk that is the reader; in a window opened on a
  // recorded version it is whoever wrote it, and saying otherwise would be the
  // one mistake §3.4 exists to prevent.
  const master = identity.showing === 'master';
  const whose = master ? t('The master') : author ? t('{name}’s draft', { name: author.name }) : t('A draft');
  // Which room this window belongs to, from the address the room's dashboard
  // opened it with (`/preview?room=<id>`), so the way back goes to that room.
  const roomId = roomIdFrom(typeof window === 'undefined' ? '' : window.location.search);
  // The task it was opened from (addendum 07 §31), so the way back and Submit
  // both know it.
  const task = taskFrom(typeof window === 'undefined' ? '' : window.location.search);

  return (
    <div
      className={`room-bar${readOnly ? ' reading' : ''}`}
      style={author ? ({ '--room-colour': author.colour } as React.CSSProperties) : undefined}
    >
      {/* Where you are, said in words, and the two ways out of it (from Ken:
          *a little something in the corner … that says you're in a writer's
          room. You can either exit the room … or return to the dashboard*). */}
      <span className="room-where">
        <span className="room-badge" title={identity.roomName}>
          {t('Writers Room')}
        </span>
        {roomId ? (
          // Navigation, never submission (spec v1.1 §6.1): back to the task this
          // window was opened from, or the board. The draft is saved as it goes.
          <a
            className="room-link"
            href={`/rooms/${encodeURIComponent(roomId)}?view=tasks${task ? `&task=${encodeURIComponent(task)}` : ''}`}
            title={t('Back to the room. This does not submit anything; your draft is saved as you go.')}
          >
            {t('Back to Writer’s Room')}
          </a>
        ) : null}
        <a className="room-link" href="/rooms" title={t('Your work in the room is saved as you go')}>
          {t('Exit the room')}
        </a>
      </span>

      <span className="room-who">
        {author && !master ? <span className="room-chip">{author.initials}</span> : null}
        <strong>{whose}</strong>
        {author?.title && !master ? <span className="muted">{author.title}</span> : null}
        <span className="muted">{identity.label || identity.roomName}</span>
        {readOnly ? (
          <span className="room-reading" title={t('A version cannot be changed once it exists')}>
            {t('Read only')}
          </span>
        ) : null}
        {readOnly && you && author && you.authorId !== author.authorId ? (
          <span className="muted">Reading as {you.name}</span>
        ) : null}
      </span>

      {contributors.length > 0 ? (
        <span className="room-people">
          {contributors.map((who) => (
            <button
              key={who.authorId}
              type="button"
              className={`room-person${only === who.authorId ? ' picked' : ''}`}
              style={{ '--room-colour': who.colour } as React.CSSProperties}
              title={`${who.name}${who.title ? ` — ${who.title}` : ''}`}
              aria-pressed={only === who.authorId}
              // The same press again is how a writer stops picking somebody
              // out: there is no separate 'everyone' to hunt for.
              onClick={() => setOnly(only === who.authorId ? null : who.authorId)}
            >
              {who.initials}
            </button>
          ))}
        </span>
      ) : null}

      <SubmitWork readOnly={readOnly} looking={looking} task={task} />

      {!readOnly && !master && roomId ? <MasterMoved roomId={roomId} /> : null}

      <label className="room-clean">
        <input type="checkbox" checked={cleanReading} onChange={(event) => setCleanReading(event.target.checked)} />
        {t('Clean reading')}
      </label>
    </div>
  );
};

export default RoomBar;

/** The room's id from `?room=…`, or null where the window was not opened from a room. */
export const roomIdFrom = (search: string): string | null => {
  const id = new URLSearchParams(search).get('room');
  return id && /^[0-9a-f-]{36}$/i.test(id) ? id : null;
};

/** The task a window was opened from (`?task=a:<id>`), or null. */
export const taskFrom = (search: string): string | null => {
  const task = new URLSearchParams(search).get('task');
  return task && /^[as]:[0-9a-f-]{36}$/i.test(task) ? task : null;
};

/**
 * Says when the master has moved on since this draft was made from it
 * (addendum 07 §31; spec v1.1 §6.1). Nothing is merged or overwritten: the
 * writer can read the master beside any beat (View master) and carry on.
 * Dismissed per master version, on this computer.
 */
function MasterMoved({ roomId }: { roomId: string }): React.ReactElement | null {
  const [moved, setMoved] = useState<{ versionId: string; label: string } | null>(null);
  useEffect(() => {
    const read = window.vcwriter?.roomMaster;
    if (!read) return;
    let live = true;
    void read.call(window.vcwriter).then((result) => {
      if (!live || !result.ok || !result.data) return;
      const { versionId, baseVersionId, label } = result.data;
      if (!versionId || versionId === baseVersionId) return;
      try {
        if (window.localStorage.getItem(`vcw-master-seen:${roomId}`) === versionId) return;
      } catch {
        // Storage off: say it every time rather than never.
      }
      setMoved({ versionId, label });
    });
    return () => {
      live = false;
    };
  }, [roomId]);
  if (!moved) return null;
  return (
    <span className="room-moved" role="status">
      {moved.label ? t('Master has changed since this draft (now {label}).', { label: moved.label }) : t('Master has changed since this draft.')}{' '}
      <a href={`/preview?room=${encodeURIComponent(roomId)}&version=${encodeURIComponent(moved.versionId)}`} target="_blank" rel="noreferrer">
        {t('Read it')}
      </a>{' '}
      <button
        type="button"
        className="ghost small"
        onClick={() => {
          try {
            window.localStorage.setItem(`vcw-master-seen:${roomId}`, moved.versionId);
          } catch {
            // Nothing to remember it in.
          }
          setMoved(null);
        }}
      >
        {t('Got it')}
      </button>
    </span>
  );
}

/**
 * The one button (addendum 07 §10).
 *
 * **What you are looking at decides where it goes**, so the button asks for a
 * word and nothing else: the Script goes to the review queue, research and
 * ideas to the brainstorming room. A writer choosing between two destinations
 * from a menu would be doing the machine's job.
 *
 * It says what it did, because submitting is invisible otherwise — the draft
 * does not change, the writer stays where they are, and without a sentence
 * back the only evidence would be a page on somebody else's screen.
 */
function SubmitWork({
  readOnly,
  looking,
  task,
}: {
  readOnly: boolean;
  looking: 'script' | 'research';
  /** The task this window was opened from, which Submit answers by default. */
  task: string | null;
}): React.ReactElement | null {
  const [open, setOpen] = useState(false);
  // What is open decides it. Still a control rather than a silent choice,
  // because the writer is the one who knows what they meant — but it is
  // already right, which is the whole of Ken's mechanism.
  const [kind, setKind] = useState<'script' | 'research'>(looking);
  const [note, setNote] = useState('');
  /**
   * What it is for (addendum 07 §28): one of the writer's open assignments, or
   * their own work. '' is own work.
   */
  const [forId, setForId] = useState('');
  const [mine, setMine] = useState<Array<{ id: string; title: string; dueOn: string | null }>>([]);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const send = window.vcwriter?.submitWork;
  // A recorded version is somebody's past, not a draft: there is nothing here
  // to send, and the reader is very often not its author.
  if (!send || readOnly) return null;

  const submit = async () => {
    setBusy(true);
    setError(null);
    const result = await send.call(window.vcwriter, { kind, note: note.trim(), assignmentId: forId || null });
    setBusy(false);

    if (!result.ok) {
      setError(result.error ?? t('It could not be sent.'));
      return;
    }
    setOpen(false);
    setNote('');
    setForId('');
    setSaid(
      kind === 'research'
        ? t('Sent to the room’s ideas. Your draft is untouched.')
        : t('Sent for review. Your draft is untouched — carry on.'),
    );
  };

  return (
    <span className="room-submit">
      {said ? (
        <span className="room-sent" role="status" onAnimationEnd={() => setSaid(null)}>
          {said}
        </span>
      ) : null}

      <button
        type="button"
        className="room-send"
        title={t('Send this draft for review. Nothing is copied out of it and nothing on your desk changes.')}
        onClick={() => {
          if (!open) {
            setKind(looking);
            // The writer's open assignments, fresh each time it opens, so a
            // pass can say which one it answers.
            const ask = window.vcwriter?.myAssignments;
            if (ask) {
              void ask.call(window.vcwriter).then((result) => {
                if (result.ok && result.data) {
                  setMine(result.data);
                  // One open assignment is almost always what is being answered.
                  const fromTask = task?.startsWith('a:') ? task.slice(2) : null;
                  setForId(
                    fromTask && result.data.some((one) => one.id === fromTask)
                      ? fromTask
                      : result.data.length === 1
                        ? result.data[0]!.id
                        : '',
                  );
                }
              });
            }
          }
          setOpen(!open);
        }}
      >
        {t('Submit')}
      </button>

      {open ? (
        <span className="room-submit-pop" role="dialog" aria-label={t('Submit this draft')}>
          <label className="field">
            <span>{t('What is it?')}</span>
            <select value={kind} onChange={(event) => setKind(event.target.value as 'script' | 'research')}>
              <option value="script">{t('A pass on the script — to the review queue')}</option>
              <option value="research">{t('Research and ideas — to the room’s ideas')}</option>
            </select>
          </label>
          {mine.length > 0 ? (
            <label className="field">
              <span>{t('What is it for?')}</span>
              <select value={forId} onChange={(event) => setForId(event.target.value)}>
                {mine.map((one) => (
                  <option key={one.id} value={one.id}>
                    {one.dueOn ? t('Assignment: {title} (due {date})', { title: one.title, date: one.dueOn }) : t('Assignment: {title}', { title: one.title })}
                  </option>
                ))}
                <option value="">{t('My own work, not an assignment')}</option>
              </select>
            </label>
          ) : null}
          <input
            aria-label={t('What to call it')}
            placeholder={t('What is this pass? (optional)')}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                void submit();
              }
            }}
          />
          {error ? <span className="error small">{error}</span> : null}
          <span className="room-submit-row">
            <button type="button" className="ghost small" onClick={() => setOpen(false)} disabled={busy}>
              {t('Not yet')}
            </button>
            <button type="button" className="button small" onClick={() => void submit()} disabled={busy}>
              {busy ? t('Sending…') : t('Send it')}
            </button>
          </span>
        </span>
      ) : null}
    </span>
  );
}
