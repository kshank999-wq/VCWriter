import type { Metadata } from 'next';
import Link from 'next/link';
import { FEEDBACK_KINDS, FEEDBACK_KIND_NAMES, FEEDBACK_STATUSES, type FeedbackKind, type FeedbackStatus } from '@vcwriter/domain';
import { currentAdmin } from '@/lib/admin';
import { adminClient } from '@/lib/supabase';
import { AdminGate } from '../_components/gate';
import { FeedbackRow, type FeedbackItem } from './feedback-row';

export const metadata: Metadata = { title: 'Comments and suggestions' };
export const dynamic = 'force-dynamic';

/**
 * **Comments and suggestions** (addendum 50): what writers send from Help →
 * Comments and suggestions, newest first, to read and sort — new, read,
 * planned, done, declined — each with a note for ourselves. Every one also
 * arrives at comments@vc-writer.com as it is sent.
 */
export default async function FeedbackPage({ searchParams }: { searchParams: { status?: string; kind?: string } }) {
  const admin = await currentAdmin();
  if (!admin) return <AdminGate title="Comments and suggestions" next="/admin/feedback" />;

  const status = FEEDBACK_STATUSES.includes(searchParams.status as FeedbackStatus) ? (searchParams.status as FeedbackStatus) : null;
  const kind = FEEDBACK_KINDS.includes(searchParams.kind as FeedbackKind) ? (searchParams.kind as FeedbackKind) : null;

  let query = adminClient().from('feedback').select('*').order('created_at', { ascending: false }).limit(300);
  if (status) query = query.eq('status', status);
  if (kind) query = query.eq('kind', kind);
  const { data } = await query;
  const rows = (data ?? []) as Record<string, unknown>[];

  // Who sent each, where they were signed in.
  const ids = [...new Set(rows.map((row) => row['user_id']).filter((id): id is string => typeof id === 'string'))];
  const emails = new Map<string, string>();
  await Promise.all(
    ids.map(async (id) => {
      const { data: user } = await adminClient().auth.admin.getUserById(id);
      if (user.user?.email) emails.set(id, user.user.email);
    }),
  );

  const items: FeedbackItem[] = rows.map((row) => ({
    id: String(row['id']),
    createdAt: String(row['created_at']),
    kind: row['kind'] as FeedbackKind,
    message: String(row['message'] ?? ''),
    status: row['status'] as FeedbackStatus,
    adminNote: String(row['admin_note'] ?? ''),
    mayContact: Boolean(row['may_contact']),
    replyTo: String(row['contact_email'] || '') || (typeof row['user_id'] === 'string' ? (emails.get(row['user_id']) ?? '') : ''),
    signedIn: typeof row['user_id'] === 'string',
    details: [
      row['app_version'] && `VC Writer ${row['app_version']}`,
      row['platform'] && `${row['platform']} ${row['os_version'] ?? ''}`.trim(),
      row['language'] && `language ${row['language']}`,
      row['screen'] && `on ${row['screen']}`,
      row['format'] && `in a ${row['format']}`,
    ]
      .filter(Boolean)
      .join(' · '),
  }));

  const link = (next: { status?: string | null; kind?: string | null }) => {
    const params = new URLSearchParams();
    const s = next.status === undefined ? status : next.status;
    const k = next.kind === undefined ? kind : next.kind;
    if (s) params.set('status', s);
    if (k) params.set('kind', k);
    const text = params.toString();
    return text ? `/admin/feedback?${text}` : '/admin/feedback';
  };

  return (
    <>
      <div className="hero">
        <h1>Comments and suggestions</h1>
        <p>
          What writers send from Help → Comments and suggestions, newest first. Each also arrives at comments@vc-writer.com;
          where they asked for an answer, replying to that email reaches them.
        </p>
      </div>
      <nav className="subnav" aria-label="Show">
        <Link href={link({ status: null })} aria-current={!status ? 'page' : undefined}>
          All
        </Link>
        {FEEDBACK_STATUSES.map((one) => (
          <Link key={one} href={link({ status: one })} aria-current={status === one ? 'page' : undefined}>
            {one[0]!.toUpperCase() + one.slice(1)}
          </Link>
        ))}
      </nav>
      <nav className="subnav" aria-label="Kind">
        <Link href={link({ kind: null })} aria-current={!kind ? 'page' : undefined}>
          Every kind
        </Link>
        {FEEDBACK_KINDS.map((one) => (
          <Link key={one} href={link({ kind: one })} aria-current={kind === one ? 'page' : undefined}>
            {FEEDBACK_KIND_NAMES[one]}
          </Link>
        ))}
      </nav>
      {items.length === 0 ? (
        <p className="lede">Nothing here yet.</p>
      ) : (
        <ul className="feedback-list">
          {items.map((item) => (
            <FeedbackRow key={item.id} item={item} />
          ))}
        </ul>
      )}
    </>
  );
}
