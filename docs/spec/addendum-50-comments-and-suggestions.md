# Addendum 50 — Comments and suggestions

From Ken, 4 December 2026: *in the help, comments and suggestions. That'll
bring up a dialog box where they could suggest features or things that they
would like to improve the workflow, or any comments that they have on the
program, so we can instantly make adjustments and take in that data from
customers.* And: *I will make a comments@vc-writer.com.*

## In the program

**Help → Comments and suggestions…** (`FeedbackDialog`), in English and
Spanish (addendum 49):

- Four kinds: *Suggest a feature*, *Improve the workflow*, *A comment on the
  program*, *Something is not working*, each with its own prompt in the box.
- The message (up to 5,000 characters), and **You may write back to me** —
  at the account's address when signed in, else at one they type.
- Sent with it, and said so under the box: the version, the computer's
  system, the language, the screen and the kind of project. **Never the
  writing.**
- Signed in or not. A message that cannot be sent stays in the box, with
  why. Sent, it says thank you and offers *Send another*.
- The browser preview sends it too, to the same address, signed in by the
  site's cookie.

## On the server

- `POST /api/feedback`: `feedbackSubmissionSchema` (domain), ten an hour per
  sender (`RULES.feedback`), attributed to whoever the caller turns out to be.
  Kept in `feedback` (migration 0092: RLS on, no policy — service role only)
  and emailed to **comments@vc-writer.com** (`FEEDBACK_EMAIL` to change it),
  with the writer as the reply-to when they asked for an answer. A failed
  email loses nothing: the row is kept first.
- **Admin → Comments** (`/admin/feedback`): newest first, filtered by status
  and kind; each with its status — new, read, planned, done, declined — a
  note for ourselves, and *Reply* where an answer was asked for.

## Not yet

The phone app (Notes) and the website's own pages have no form of their own;
the desktop app and the preview do.
