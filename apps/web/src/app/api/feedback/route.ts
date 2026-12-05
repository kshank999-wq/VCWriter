import { NextResponse } from 'next/server';
import { FEEDBACK_KIND_NAMES, feedbackSubmissionSchema } from '@vcwriter/domain';
import { adminClient, currentUser } from '@/lib/supabase';
import { RULES, rateLimit } from '@/lib/rate-limit';
import { sendFeedbackNotice } from '@/lib/email';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * **Comments and suggestions** from inside VC Writer (addendum 50).
 *
 * Open to anyone, signed in or not — an idea is worth having from a writer
 * trying the preview as much as from a customer — so the rate limit is the
 * guard. Who sent it is whoever the caller turns out to be, never who they
 * claim. The message is kept in `feedback` and sent to comments@vc-writer.com;
 * a reply goes back to the writer only if they asked for one.
 */
export async function POST(request: Request): Promise<Response> {
  const limited = await rateLimit(request, RULES.feedback);
  if (limited) return limited;

  const parsed = feedbackSubmissionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'A message is required.' }, { status: 400 });
  }
  const body = parsed.data;
  const user = await resolveUser(request);

  const { error } = await adminClient()
    .from('feedback')
    .insert({
      user_id: user?.id ?? null,
      kind: body.kind,
      message: body.message,
      may_contact: body.mayContact,
      contact_email: body.contactEmail,
      app_version: body.appVersion,
      platform: body.platform,
      os_version: body.osVersion,
      language: body.language,
      screen: body.screen,
      format: body.format,
    });
  if (error) return NextResponse.json({ error: 'Your message could not be saved. Please try again.' }, { status: 500 });

  // Where an answer goes: the address they gave, else their account's.
  const replyTo = body.mayContact ? body.contactEmail || user?.email || null : null;
  const details = [
    // When it was sent, in the time VC Writer's inbox reads (from Ken, 5 December).
    new Date().toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Los_Angeles' }) + ' Pacific',
    body.appVersion && `VC Writer ${body.appVersion}`,
    body.platform && `${body.platform === 'macos' ? 'Mac' : body.platform === 'windows' ? 'Windows' : body.platform}${body.osVersion ? ` ${body.osVersion}` : ''}`,
    body.language && `language ${body.language}`,
    body.screen && `on ${body.screen}`,
    body.format && `in a ${body.format}`,
  ]
    .filter(Boolean)
    .join(' · ');
  // The message is already kept; an email that fails to send loses nothing.
  await sendFeedbackNotice({
    kind: FEEDBACK_KIND_NAMES[body.kind],
    message: body.message,
    from: user?.email ?? (body.contactEmail || 'someone not signed in'),
    mayContact: body.mayContact,
    details,
    replyTo,
    userId: user?.id ?? null,
  }).catch(() => undefined);

  return NextResponse.json({ received: true }, { status: 201 });
}

const resolveUser = async (request: Request): Promise<{ id: string; email: string | null } | null> => {
  const header = request.headers.get('authorization');
  if (header?.toLowerCase().startsWith('bearer ')) {
    const { data } = await adminClient().auth.getUser(header.slice(7).trim());
    return data.user ? { id: data.user.id, email: data.user.email ?? null } : null;
  }
  try {
    const user = await currentUser();
    return user ? { id: user.id, email: user.email ?? null } : null;
  } catch {
    return null;
  }
};
