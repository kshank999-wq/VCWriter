'use client';

import { useState } from 'react';
import { FEEDBACK_KIND_NAMES, FEEDBACK_STATUSES, type FeedbackKind, type FeedbackStatus } from '@vcwriter/domain';

export interface FeedbackItem {
  id: string;
  createdAt: string;
  kind: FeedbackKind;
  message: string;
  status: FeedbackStatus;
  adminNote: string;
  mayContact: boolean;
  replyTo: string;
  signedIn: boolean;
  details: string;
}

/** One message: read it, mark where it stands, keep a note (addendum 50). */
export function FeedbackRow({ item }: { item: FeedbackItem }) {
  const [status, setStatus] = useState(item.status);
  const [note, setNote] = useState(item.adminNote);
  const [saved, setSaved] = useState<string | null>(null);

  const save = async (change: { status?: FeedbackStatus; adminNote?: string }) => {
    setSaved('Saving…');
    const response = await fetch(`/api/admin/feedback/${item.id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(change),
    });
    setSaved(response.ok ? 'Saved' : 'Not saved — try again');
  };

  return (
    <li className={`feedback-item status-${status}`}>
      <div className="feedback-head">
        <strong>{FEEDBACK_KIND_NAMES[item.kind]}</strong>
        <span className="muted">
          {new Date(item.createdAt).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}
        </span>
      </div>
      <p className="feedback-body">{item.message}</p>
      <p className="muted small">
        {item.replyTo ? item.replyTo : item.signedIn ? 'Signed in' : 'Not signed in'}
        {item.mayContact ? ' · would like an answer' : ''}
        {item.details ? ` · ${item.details}` : ''}
      </p>
      <div className="feedback-triage">
        <select
          aria-label="Status"
          value={status}
          onChange={(event) => {
            const next = event.target.value as FeedbackStatus;
            setStatus(next);
            void save({ status: next });
          }}
        >
          {FEEDBACK_STATUSES.map((one) => (
            <option key={one} value={one}>
              {one[0]!.toUpperCase() + one.slice(1)}
            </option>
          ))}
        </select>
        <input
          aria-label="Note"
          placeholder="A note for ourselves"
          value={note}
          onChange={(event) => setNote(event.target.value)}
          onBlur={() => (note !== item.adminNote ? void save({ adminNote: note }) : undefined)}
        />
        {item.mayContact && item.replyTo ? (
          <a
            className="button secondary"
            href={`mailto:${item.replyTo}?subject=${encodeURIComponent('Your VC Writer suggestion')}`}
          >
            Reply
          </a>
        ) : null}
        {saved ? <span className="muted small">{saved}</span> : null}
      </div>
    </li>
  );
}
