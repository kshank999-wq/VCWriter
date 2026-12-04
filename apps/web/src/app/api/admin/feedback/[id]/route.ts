import { NextResponse } from 'next/server';
import { z } from 'zod';
import { FEEDBACK_STATUSES } from '@vcwriter/domain';
import { requireAdmin } from '@/lib/admin';
import { adminClient } from '@/lib/supabase';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Triage one comment or suggestion (addendum 50): its status, and a note for ourselves. */
const bodySchema = z.object({
  status: z.enum(FEEDBACK_STATUSES).optional(),
  adminNote: z.string().max(2000).optional(),
});

export async function PATCH(request: Request, { params }: { params: { id: string } }): Promise<Response> {
  try {
    await requireAdmin();
  } catch {
    return NextResponse.json({ error: 'This area is for release administrators.' }, { status: 403 });
  }
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || !/^[0-9a-f-]{36}$/i.test(params.id)) {
    return NextResponse.json({ error: 'Nothing to change' }, { status: 400 });
  }
  const { error } = await adminClient()
    .from('feedback')
    .update({
      ...(parsed.data.status ? { status: parsed.data.status } : {}),
      ...(parsed.data.adminNote !== undefined ? { admin_note: parsed.data.adminNote } : {}),
      updated_at: new Date().toISOString(),
    })
    .eq('id', params.id);
  if (error) return NextResponse.json({ error: 'It could not be saved' }, { status: 500 });
  return NextResponse.json({ saved: true });
}
