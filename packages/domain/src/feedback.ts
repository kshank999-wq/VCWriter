import { z } from 'zod';
import { N_ } from './say.js';

/**
 * **Comments and suggestions** (addendum 50; from Ken, 4 December: *in the
 * help, comments and suggestions … a dialog box where they could suggest
 * features or things that would improve the workflow, or any comments … so
 * we can instantly make adjustments and take in that data from customers*).
 *
 * One message, of one of four kinds, with what the program can say about
 * where it was sent from — never the writer's work. Sent signed in or not; a
 * reply is asked for only when the writer ticks the box and leaves an address.
 */

export const FEEDBACK_KINDS = ['feature', 'workflow', 'comment', 'problem'] as const;
export type FeedbackKind = (typeof FEEDBACK_KINDS)[number];

/** The English names, as the program and the inbox say them. */
export const FEEDBACK_KIND_NAMES: Record<FeedbackKind, string> = {
  feature: N_('Suggest a feature'),
  workflow: N_('Improve the workflow'),
  comment: N_('A comment on the program'),
  problem: N_('Something is not working'),
};

export const FEEDBACK_STATUSES = ['new', 'read', 'planned', 'done', 'declined'] as const;
export type FeedbackStatus = (typeof FEEDBACK_STATUSES)[number];

export const FEEDBACK_MAX = 5000;

const short = z.string().trim().max(120).default('');

export const feedbackSubmissionSchema = z.object({
  kind: z.enum(FEEDBACK_KINDS),
  message: z.string().trim().min(3, 'Write a few words first.').max(FEEDBACK_MAX, `Keep it under ${FEEDBACK_MAX} characters.`),
  /** Ticked: the writer would like an answer. */
  mayContact: z.boolean().default(false),
  /** Where to answer, if not the account's own. */
  contactEmail: z
    .string()
    .trim()
    .max(320)
    .default('')
    .refine((value) => value === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value), 'That email address does not look right.'),
  /** Where it was sent from: the program's own facts, never the work. */
  appVersion: short,
  platform: short,
  osVersion: short,
  language: short,
  screen: short,
  format: short,
});
export type FeedbackSubmission = z.infer<typeof feedbackSubmissionSchema>;

/** The line an inbox shows for one: its kind, and its first words. */
export const feedbackHeadline = (kind: FeedbackKind, message: string): string => {
  const first = message.trim().split(/\s+/).slice(0, 12).join(' ');
  const more = message.trim().split(/\s+/).length > 12 ? '…' : '';
  return `${FEEDBACK_KIND_NAMES[kind]}: ${first}${more}`;
};
