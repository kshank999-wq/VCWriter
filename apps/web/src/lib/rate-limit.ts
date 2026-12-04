import { createHmac } from 'node:crypto';
import { NextResponse } from 'next/server';
import { adminClient } from './supabase';

/**
 * Per-address rate limiting for the routes anyone can call.
 *
 * What it is for: noise and cost. A burst of telemetry from one address, a
 * script creating checkout sessions, an activation loop. What it is not for:
 * access control — entitlement is checked in every route regardless, and
 * nothing here grants or denies anything but a turn.
 *
 * That is why it fails open. If the database call errors, the request goes
 * through and a warning is logged. A limiter that could take purchases down
 * when it broke would be a worse risk than the one it guards against.
 *
 * Addresses are stored as a keyed hash, never raw, and rows live for two
 * windows at most. That is pseudonymisation, not anonymisation: with the salt
 * a row can be matched to an address again. It is enough for a table whose
 * contents are gone within the hour.
 */

export interface RateLimitRule {
  /** Names the route in the key so rules never share an allowance. */
  name: string;
  limit: number;
  windowSeconds: number;
}

export interface RateLimitVerdict {
  allowed: boolean;
  retryAfterSeconds: number;
}

export type Consume = (key: string, rule: RateLimitRule) => Promise<RateLimitVerdict>;

export const RULES = {
  /** Crash reports: generous, because a real crash loop is exactly the case worth hearing about — once. */
  telemetry: { name: 'telemetry', limit: 60, windowSeconds: 3600 },
  /** Comments and suggestions (addendum 50): open to anyone, so a flood is stopped here — ten an hour is a lot of ideas. */
  feedback: { name: 'feedback', limit: 10, windowSeconds: 3600 },
  /** Checkout sessions cost nothing to create, and nobody buys ten times in ten minutes. */
  checkout: { name: 'checkout', limit: 10, windowSeconds: 600 },
  /** Activation is account-scoped already; this stops a loop hammering auth. */
  activate: { name: 'activate', limit: 30, windowSeconds: 3600 },
  /**
   * A structural read costs real money on every call, so this one is a
   * spending limit rather than a noise limit, and it is keyed to the account
   * that holds the license instead of an address. Sixty an hour is more scenes
   * than anyone reads in a sitting and far short of a bill worth noticing.
   */
  sceneReview: { name: 'scene-review', limit: 60, windowSeconds: 3600 },
  /**
   * The same kind of limit for a learning aid (addendum 16 §10), in a bucket of
   * its own so a morning spent on the Final Editor does not silently use up
   * somebody's summaries. A section has three aids and a book has a few dozen
   * sections, so forty an hour is more regeneration than anybody does on
   * purpose and nowhere near a bill worth noticing.
   */
  learningAid: { name: 'learning-aid', limit: 40, windowSeconds: 3600 },
  /**
   * The AI deep check (addendum 47) is paid for in credits, so this is not a
   * spending limit but a runaway guard: a whole novel is about thirty runs.
   */
  deepCheck: { name: 'deep-check', limit: 120, windowSeconds: 3600 },
  /**
   * Naming groupings in a sitting's notes (addendum 26 §14a), in a bucket of
   * its own for the learning aid's reason. A writer presses this a handful of
   * times per sitting — once when the categories are thin and again when the
   * shape of the pile has changed — so twenty an hour is more than anybody does
   * on purpose and nowhere near a bill worth noticing.
   */
  noteCategories: { name: 'note-categories', limit: 20, windowSeconds: 3600 },
  /**
   * Checking what a discount code is worth (addendum 31). A spam limit rather
   * than a spending one, and the thing it is actually for is **guessing**: a
   * code is printed in advertisements and so is public by design, but a code
   * nobody published is worth finding by trying, and thirty an hour is far
   * more than anybody types off a page and far too few to search by.
   */
  discount: { name: 'discount', limit: 30, windowSeconds: 3600 },
  /**
   * Sending a one-sheet costs nothing but a message, so this is a spam limit
   * rather than a spending one — and it is tighter than the others for exactly
   * that reason: nobody sends their own one-sheet to twenty people in an hour,
   * and an account that tries is not a writer.
   */
  oneSheet: { name: 'one-sheet', limit: 20, windowSeconds: 3600 },
  /**
   * Emailed sign-in and reset links (addendum 09 §14d), by address. Bots used
   * the link form to make accounts in the hundreds; a person asks for a link
   * a few times at most, so ten an hour is room for mistakes and nothing more.
   */
  emailLink: { name: 'email-link', limit: 10, windowSeconds: 3600 },
} as const satisfies Record<string, RateLimitRule>;

/** The first hop in X-Forwarded-For is the client; Vercel sets it. */
export const clientAddress = (request: Request): string => {
  const forwarded = request.headers.get('x-forwarded-for');
  const first = forwarded?.split(',')[0]?.trim();
  return first || request.headers.get('x-real-ip')?.trim() || 'unknown';
};

/**
 * `subject` names who to count against when the address is the wrong unit:
 * a signed-in account, for a route where the cost belongs to the account and
 * not to whichever café it was called from. It is hashed like an address —
 * the table holds no user ids either.
 */
export const rateLimitKey = (rule: RateLimitRule, request: Request, subject?: string): string => {
  const salt = process.env['RATE_LIMIT_SALT'] ?? 'vcwriter-rate-limit';
  const who = subject ?? clientAddress(request);
  const digest = createHmac('sha256', salt).update(who).digest('hex').slice(0, 32);
  return `${rule.name}:${digest}`;
};

const consumeInDatabase: Consume = async (key, rule) => {
  const { data, error } = await adminClient().rpc('consume_rate_limit', {
    p_key: key,
    p_limit: rule.limit,
    p_window_seconds: rule.windowSeconds,
  });

  const row = (Array.isArray(data) ? data[0] : data) as
    | { allowed: boolean; retry_after_seconds: number }
    | null
    | undefined;

  if (error || !row) {
    console.warn(`rate limit unavailable for ${rule.name}; allowing the request`, error?.message ?? '');
    return { allowed: true, retryAfterSeconds: 0 };
  }

  return { allowed: row.allowed === true, retryAfterSeconds: Number(row.retry_after_seconds) || 0 };
};

/**
 * Returns a 429 response to send, or null when the request may proceed.
 *
 *   const limited = await rateLimit(request, RULES.checkout);
 *   if (limited) return limited;
 */
export const rateLimit = async (
  request: Request,
  rule: RateLimitRule,
  consume: Consume = consumeInDatabase,
  subject?: string,
): Promise<Response | null> => {
  let verdict: RateLimitVerdict;
  try {
    verdict = await consume(rateLimitKey(rule, request, subject), rule);
  } catch (cause) {
    console.warn(`rate limit threw for ${rule.name}; allowing the request`, cause);
    return null;
  }

  if (verdict.allowed) return null;

  const retryAfter = Math.max(1, Math.ceil(verdict.retryAfterSeconds));
  const from = subject ? 'on this account' : 'from this address';
  return NextResponse.json(
    { error: `Too many requests ${from}. Try again shortly.` },
    { status: 429, headers: { 'retry-after': String(retryAfter) } },
  );
};
