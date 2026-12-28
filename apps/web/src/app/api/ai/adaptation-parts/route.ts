import { NextResponse } from 'next/server';
import { z } from 'zod';
import { chargeForRun, MAX_RUN_WORDS, wordsInParagraphs } from '@vcwriter/domain';
import { resolveCaller } from '@/lib/ai-caller';
import { isAiConfigured } from '@/lib/ai';
import { RULES, rateLimit } from '@/lib/rate-limit';
import { AdaptationPartsError, runAdaptationParts } from '@/lib/ai-adaptation';
import { recordRunCost, refundRun, spendCredits } from '@/lib/edit-credits';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

/**
 * **AI labels for the adaptation** (the adaptation spec, Phase 5), paid for in
 * edit credits as the AI check is (addendum 47): charged before the model is
 * asked, given back if the reading fails. What may be sent is a chapter's
 * paragraphs and the cast's names; what comes back is quotes and part names,
 * guarded to the paragraphs' own words.
 */
const bodySchema = z.object({
  paragraphs: z.array(z.object({ id: z.string().max(80), text: z.string().min(1).max(20_000) })).min(1).max(1500),
  characters: z.array(z.string().max(120)).max(200).default([]),
});

export async function POST(request: Request): Promise<Response> {
  if (!isAiConfigured()) return NextResponse.json({ error: 'AI labels are not configured on this deployment.' }, { status: 503 });
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Some paragraphs to read are required.' }, { status: 400 });

  const caller = await resolveCaller(request);
  if (!caller) return NextResponse.json({ error: 'Sign in to use AI labels.' }, { status: 401 });
  const limited = await rateLimit(request, RULES.deepCheck, undefined, caller.userId);
  if (limited) return limited;

  const words = wordsInParagraphs(parsed.data.paragraphs);
  if (words > MAX_RUN_WORDS + 500) return NextResponse.json({ error: 'That chapter is too long for one reading.' }, { status: 413 });
  const charge = chargeForRun(words);
  const spent = await spendCredits(caller.userId, charge, `AI labels, ${words.toLocaleString('en-US')} words`).catch((cause: Error) => cause);
  if (spent instanceof Error) return NextResponse.json({ error: spent.message }, { status: 500 });
  if (!spent.entryId) return NextResponse.json({ error: 'Not enough edit credits for this reading.', needed: charge, balance: spent.balance }, { status: 402 });

  try {
    const result = await runAdaptationParts(parsed.data);
    await recordRunCost(spent.entryId, result.usage, result.costDollars);
    return NextResponse.json({ suggestions: result.suggestions, dropped: result.dropped, words, charged: charge, balance: spent.balance });
  } catch (cause) {
    await refundRun(caller.userId, charge, 'AI labels failed; words returned').catch(() => undefined);
    console.error('adaptation parts failed', cause);
    const message = cause instanceof AdaptationPartsError ? cause.message : 'The reading failed. Your credits were not used.';
    return NextResponse.json({ error: message, balance: spent.balance + charge }, { status: 502 });
  }
}
