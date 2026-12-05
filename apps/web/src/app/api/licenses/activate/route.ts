import { NextResponse } from 'next/server';
import { z } from 'zod';
import { platformSchema } from '@vcwriter/domain';
import { activateDevice } from '@/lib/activation-service';
import { adminClient, currentUser } from '@/lib/supabase';
import { RULES, rateLimit } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const bodySchema = z.object({
  // Optional (addendum 41 §10): a signed-in writer with one licence should not
  // have to find a serial to start writing, so without one the account's own
  // licences are tried.
  serial: z.string().max(60).optional(),
  deviceFingerprint: z.string().min(8).max(200),
  deviceName: z.string().max(120).default(''),
  platform: platformSchema,
  appVersion: z.string().max(40).default(''),
});

/**
 * Activate this installation against a license (spec §3.3).
 *
 * Authenticated by session cookie or a desktop bearer token — the same two
 * callers the AI route serves. A serial alone is never enough: activation is
 * scoped to licenses on the authenticated account, so a leaked serial cannot
 * consume someone else's seats.
 */
export async function POST(request: Request): Promise<Response> {
  const limited = await rateLimit(request, RULES.activate);
  if (limited) return limited;

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'A device is required' }, { status: 400 });
  }

  // Signed in, the account's own licences; signed out, the serial is enough
  // (from Ken, 5 December: *it should activate it with my code, not an email*).
  // A serial still only fills a seat on its own licence, and the seat limit
  // is the same either way; and with neither, a computer that already holds a
  // seat is recognised, so an update or a reinstall never asks again.
  const userId = (await resolveUserId(request)) ?? (await serialOwner(parsed.data.serial));
  if (!userId) {
    if (!parsed.data.serial?.trim() && (await holdsSeat(parsed.data.deviceFingerprint))) {
      return NextResponse.json({ activated: true, reason: 'already_activated', license: null });
    }
    return NextResponse.json(
      { error: parsed.data.serial?.trim() ? 'That serial number was not found. Check it against the email it came in.' : 'Enter your serial number to activate VC Writer' },
      { status: parsed.data.serial?.trim() ? 404 : 401 },
    );
  }

  const result = await activateDevice({ userId, ...parsed.data });

  if (result.outcome.result === 'refused') {
    // 409: the request is well formed and the caller is who they say — there is
    // simply no seat, which the message explains and the customer can fix.
    return NextResponse.json({ error: result.message, outcome: result.outcome }, { status: 409 });
  }

  return NextResponse.json({ activated: true, reason: result.outcome.reason, license: result.license });
}

const resolveUserId = async (request: Request): Promise<string | null> => {
  const header = request.headers.get('authorization');
  if (header?.toLowerCase().startsWith('bearer ')) {
    const { data } = await adminClient().auth.getUser(header.slice(7).trim());
    return data.user?.id ?? null;
  }
  const user = await currentUser();
  return user?.id ?? null;
};

/** The account a serial belongs to, where the serial is a real, live licence. */
const serialOwner = async (serial: string | undefined): Promise<string | null> => {
  const wanted = serial?.trim().toUpperCase();
  if (!wanted) return null;
  const { data } = await adminClient().from('licenses').select('user_id').eq('serial', wanted).eq('status', 'active').maybeSingle();
  return (data?.user_id as string | undefined) ?? null;
};

/** Whether this computer already holds a live seat on an active licence. */
const holdsSeat = async (fingerprint: string): Promise<boolean> => {
  const client = adminClient();
  const { data: seats } = await client
    .from('device_activations')
    .select('license_id')
    .eq('device_fingerprint', fingerprint)
    .is('deactivated_at', null);
  const ids = (seats ?? []).map((seat) => seat.license_id as string);
  if (ids.length === 0) return false;
  const { count } = await client.from('licenses').select('id', { count: 'exact', head: true }).in('id', ids).eq('status', 'active');
  return (count ?? 0) > 0;
};
