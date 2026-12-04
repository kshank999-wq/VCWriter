import { describe, expect, it } from 'vitest';
import { feedbackHeadline, feedbackSubmissionSchema } from '../feedback.js';

describe('comments and suggestions (addendum 50)', () => {
  it('takes a message of one of the four kinds, with where it came from', () => {
    const parsed = feedbackSubmissionSchema.parse({ kind: 'feature', message: '  A dark page option  ', appVersion: '1.0.68', screen: 'Write' });
    expect(parsed).toMatchObject({ kind: 'feature', message: 'A dark page option', mayContact: false, contactEmail: '', appVersion: '1.0.68' });
  });
  it('refuses an empty message, an unknown kind, or a broken address', () => {
    expect(feedbackSubmissionSchema.safeParse({ kind: 'feature', message: ' ' }).success).toBe(false);
    expect(feedbackSubmissionSchema.safeParse({ kind: 'rant', message: 'Hello there' }).success).toBe(false);
    expect(feedbackSubmissionSchema.safeParse({ kind: 'comment', message: 'Hello there', contactEmail: 'not an address' }).success).toBe(false);
    expect(feedbackSubmissionSchema.safeParse({ kind: 'comment', message: 'x'.repeat(5001) }).success).toBe(false);
  });
  it('heads an inbox line with its kind and first words', () => {
    expect(feedbackHeadline('workflow', 'Let me drag beats between acts')).toBe('Improve the workflow: Let me drag beats between acts');
    expect(feedbackHeadline('comment', 'one two three four five six seven eight nine ten eleven twelve thirteen')).toMatch(/twelve…$/);
  });
});
