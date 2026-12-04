import type { Platform } from '@vcwriter/domain';

/**
 * Transactional email templates (spec §12.3: "templates should be versioned
 * and managed separately from application code where practical").
 *
 * They live in their own module with an explicit version on each, so a change
 * to what customers receive is a visible, reviewable diff and the version that
 * sent any given message is recorded in `email_events`. Moving them into the
 * database would buy editing without a deploy at the cost of losing that
 * review — worth doing when someone other than an engineer needs to edit them,
 * and not before.
 *
 * The look follows docs/brand.md within what email clients allow, which is
 * less than a browser: tables for layout, every style inline, solid colours
 * rather than gradients, no web fonts, no background images. A gold hairline
 * and letter-spaced capitals survive all of that; a sunburst does not.
 */

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
  template: string;
  version: number;
}

const PLATFORM_LABEL: Record<Platform, string> = {
  windows: 'Windows 10 / 11',
  macos: 'macOS',
};

// Brand tokens (docs/brand.md), as literals because email has no CSS variables.
const INK = '#070604';
const PANEL = '#100e09';
const BORDER = '#3a3018';
const GOLD = '#c9a45c';
const GOLD_DEEP = '#8a6f2f';
const RED = '#8b1c1c';
const TEXT = '#f1e7cf';
const MUTED = '#a3946f';

const DISPLAY = "Futura, 'Avenir Next', 'Century Gothic', 'Segoe UI', Helvetica, Arial, sans-serif";
const BODY = "system-ui, -apple-system, 'Segoe UI', Helvetica, Arial, sans-serif";

const SITE = 'https://vc-writer.com';

/** Uppercase, letter-spaced, gold — the brand's heading voice, inline. */
const caps = (text: string, size: number, color: string = GOLD): string =>
  `<span style="font-family:${DISPLAY};font-size:${size}px;font-weight:600;letter-spacing:0.22em;text-transform:uppercase;color:${color}">${text}</span>`;

/** The deco rule: gold over deeper gold, drawn as two table rows. */
const rule = (width: string = '100%'): string => `
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="${width}" style="margin:0 auto">
    <tr><td style="height:1px;background:${GOLD};font-size:0;line-height:0">&nbsp;</td></tr>
    <tr><td style="height:3px;font-size:0;line-height:0">&nbsp;</td></tr>
    <tr><td style="height:1px;background:${GOLD_DEEP};font-size:0;line-height:0">&nbsp;</td></tr>
  </table>`;

/**
 * The outer document. A dark card on a dark page, so a client's dark mode
 * changes nothing: there is no light version to invert.
 */
const shell = (title: string, body: string): string => `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="dark">
  <meta name="supported-color-schemes" content="dark">
  <title>${title}</title>
</head>
<body style="margin:0;padding:0;background:${INK}">
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background:${INK}">
    <tr>
      <td align="center" style="padding:32px 16px">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="560" style="max-width:560px;width:100%">

          <!-- Logo. Hosted, because email cannot carry a 100kB image inline
               without tripping spam filters. When a client blocks images the
               alt text renders in the wordmark's own style, so the header
               still says VC Writer in gold rather than showing a broken box. -->
          <tr>
            <td align="center" style="padding:8px 0 20px">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <!-- The hairline is a div, not a cell background: a cell
                       stretches to the row's height and the line would too. -->
                  <td style="width:28px;vertical-align:middle"><div style="height:1px;background:${GOLD};font-size:1px;line-height:1px">&nbsp;</div></td>
                  <td style="padding:0 14px"><img src="${SITE}/email-logo.png" width="240" height="74" alt="VC WRITER" style="display:block;border:0;outline:none;text-decoration:none;width:240px;height:auto;font-family:${DISPLAY};font-size:15px;font-weight:600;letter-spacing:0.14em;text-transform:uppercase;line-height:74px;color:${GOLD}"></td>
                  <td style="width:28px;vertical-align:middle"><div style="height:1px;background:${GOLD};font-size:1px;line-height:1px">&nbsp;</div></td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Card -->
          <tr>
            <td style="background:${PANEL};border:1px solid ${BORDER};border-top:2px solid ${GOLD};padding:36px 36px 32px">
              <h1 style="margin:0 0 22px;font-family:${DISPLAY};font-size:22px;font-weight:600;letter-spacing:0.12em;text-transform:uppercase;line-height:1.3;color:${GOLD}">${title}</h1>
              <div style="font-family:${BODY};font-size:16px;line-height:1.6;color:${TEXT}">
                ${body}
              </div>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td align="center" style="padding:26px 12px 8px">
              ${rule('72px')}
              <p style="margin:18px 0 0;font-family:${BODY};font-size:12px;line-height:1.6;color:${MUTED}">
                VC Writer &middot; Windows 10, Windows 11 and macOS<br>
                <a href="${SITE}" style="color:${GOLD};text-decoration:none">vc-writer.com</a>
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

/** The serial, in the framed marquee from the poster. */
const serialBlock = (serial: string): string => `
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:24px 0">
    <tr>
      <td style="background:${INK};border:1px solid ${GOLD_DEEP};padding:6px">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
          <tr>
            <td align="center" style="border:1px solid ${GOLD};padding:18px 16px">
              ${caps('Your license', 11, MUTED)}<br>
              <span style="display:inline-block;margin-top:8px;font-family:${DISPLAY};font-size:22px;font-weight:600;letter-spacing:0.12em;color:${TEXT}">${serial}</span>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>`;

/** A gold button. Bulletproof-enough: a table cell with a background, not a div. */
const primaryLink = (url: string, label: string): string => `
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 20px">
    <tr>
      <td style="background:${GOLD};border:1px solid ${GOLD_DEEP}">
        <a href="${url}" style="display:inline-block;padding:13px 26px;font-family:${DISPLAY};font-size:13px;font-weight:600;letter-spacing:0.18em;text-transform:uppercase;color:${INK};text-decoration:none">${label}</a>
      </td>
    </tr>
  </table>`;

const note = (text: string): string =>
  `<p style="margin:0;font-family:${BODY};font-size:14px;line-height:1.6;color:${MUTED}">${text}</p>`;

/**
 * Text that came from a person, going into HTML.
 *
 * Every other template here interpolates values this codebase generated — a
 * serial, a platform name, a URL. A room notice (stage 14) carries what
 * somebody *typed*, and a comment with a `<` in it would otherwise arrive as
 * broken markup at best.
 */
const escapeHtml = (text: string): string =>
  text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/** The one red element per screen: a diamond before an aside. */
const diamond = `<span style="display:inline-block;width:8px;height:8px;background:${RED};border:1px solid ${GOLD};transform:rotate(45deg);margin:0 10px 1px 2px"></span>`;

export interface PurchaseEmailInput {
  serial: string;
  platform: Platform | null;
  accountUrl: string;
}

export const purchaseConfirmation = (input: PurchaseEmailInput): RenderedEmail => {
  const platformLine = input.platform
    ? `<p style="margin:0 0 8px">Your download for <strong style="color:${GOLD}">${PLATFORM_LABEL[input.platform]}</strong> is ready.</p>`
    : '<p style="margin:0 0 8px">Your downloads for Windows and macOS are ready.</p>';

  return {
    template: 'purchase_confirmation',
    version: 4,
    subject: 'Your VC Writer license and download',
    html: shell(
      'Thank you for buying VC Writer',
      `${platformLine}
       ${serialBlock(input.serial)}
       ${primaryLink(input.accountUrl, 'Go to your downloads')}
       ${note(`${diamond}Your license covers both platforms. Sign in at any time to re-download the current Windows or macOS build.`)}`,
    ),
    text: [
      'VC WRITER',
      '',
      'Thank you for buying VC Writer.',
      '',
      input.platform
        ? `Your download for ${PLATFORM_LABEL[input.platform]} is ready.`
        : 'Your downloads for Windows and macOS are ready.',
      '',
      `Your license: ${input.serial}`,
      '',
      `Downloads: ${input.accountUrl}`,
      '',
      'Your license covers both platforms. Sign in at any time to re-download the current build for either.',
      '',
      'vc-writer.com',
    ].join('\n'),
  };
};

export interface LicenseReminderInput {
  serial: string;
  accountUrl: string;
}

/** Sent when a customer asks for their license again from My Account. */
export const licenseReminder = (input: LicenseReminderInput): RenderedEmail => ({
  template: 'license_reminder',
  version: 3,
  subject: 'Your VC Writer license',
  html: shell(
    'Here is your VC Writer license',
    `${serialBlock(input.serial)}
     ${primaryLink(input.accountUrl, 'Go to your downloads')}
     ${note(
       `${diamond}You asked for this from your account page. If that was not you, nothing has changed — this email only repeats a license you already own.`,
     )}`,
  ),
  text: [
    'VC WRITER',
    '',
    'Here is your VC Writer license.',
    '',
    `Your license: ${input.serial}`,
    '',
    `Downloads: ${input.accountUrl}`,
    '',
    'You asked for this from your account page. If that was not you, nothing has changed.',
    '',
    'vc-writer.com',
  ].join('\n'),
});

export interface LicenseGrantedInput {
  serial: string;
  kind: 'academic' | 'master';
  /** Who it is for, as the administrator wrote it. */
  grantedTo: string;
  /** "2 computers", "any number of computers". */
  seats: string;
  /** ISO, or null where it does not end. */
  expiresAt: string | null;
  accountUrl: string;
}

const sayDate = (iso: string): string =>
  new Date(iso).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });

/** Sent when an administrator gives a licence (addendum 44). */
export const licenseGranted = (input: LicenseGrantedInput): RenderedEmail => {
  const what =
    input.kind === 'master'
      ? `A master license for VC Writer. It covers ${input.seats} and does not expire.`
      : `An academic license for VC Writer${input.grantedTo ? `, for ${input.grantedTo}` : ''}. It covers ${input.seats}${
          input.expiresAt ? ` until ${sayDate(input.expiresAt)}` : ' and does not expire'
        }.`;
  const how =
    'Sign in at vc-writer.com with this email address — a sign-in link is fine, no password is needed — to download VC Writer for Windows or macOS. It activates the first time you sign in on a computer.';
  // Given licences include Notes on the phone (addendum 44 §6).
  const phone =
    'It also includes VC Writer Notes on your phone: sign in to the app with this same email address and your notes send to your desk, with nothing to buy.';
  return {
    template: 'license_granted',
    version: 2,
    subject: input.kind === 'master' ? 'Your VC Writer master license' : 'Your VC Writer academic license',
    html: shell(
      input.kind === 'master' ? 'Your master license' : 'Your academic license',
      `<p style="margin:0 0 16px">${escapeHtml(what)}</p>
       ${serialBlock(input.serial)}
       ${primaryLink(input.accountUrl, 'Sign in and download')}
       ${note(`${diamond}${escapeHtml(how)}`)}
       ${note(`${diamond}${escapeHtml(phone)}`)}`,
    ),
    text: ['VC WRITER', '', what, '', `Your license: ${input.serial}`, '', `Sign in and download: ${input.accountUrl}`, '', how, '', phone, '', 'vc-writer.com'].join('\n'),
  };
};

export interface RoomInvitationInput {
  /** The room, which is a project somebody is already writing. */
  roomName: string;
  /** Who asked, as a person rather than an address. */
  from: string;
  /** Their credit in the room — *Staff Writer*. Empty where none was given. */
  title: string;
  roleName: string;
  acceptUrl: string;
  /** When the link stops working, said plainly. */
  expiresIn: string;
}

/**
 * An invitation into a Writers Room (addendum 07 §14).
 *
 * It says what the person is being asked to be, because *role* and *title* are
 * different things (§6) and an invitation that named only one of them would be
 * asking somebody to accept a job nobody described. And it says when the link
 * stops working, because an invitation that quietly expires looks like a
 * broken product rather than a security decision.
 */
export const roomInvitation = (input: RoomInvitationInput): RenderedEmail => {
  const asked = input.title.trim().length > 0 ? `${input.title} (${input.roleName})` : input.roleName;

  return {
    template: 'room_invitation',
    version: 1,
    subject: `${input.from} has invited you into ${input.roomName}`,
    html: shell(
      `You have been asked into ${input.roomName}`,
      `<p style="margin:0 0 8px"><strong style="color:${GOLD}">${input.from}</strong> has invited you to join their Writers Room as <strong style="color:${GOLD}">${asked}</strong>.</p>
       ${primaryLink(input.acceptUrl, 'Accept the invitation')}
       ${note(`${diamond}The link works for ${input.expiresIn}. Your own drafts stay yours — nobody else in the room sees what you have not submitted.`)}`,
    ),
    text: [
      'VC WRITER',
      '',
      `${input.from} has invited you into ${input.roomName} as ${asked}.`,
      '',
      `Accept: ${input.acceptUrl}`,
      '',
      `The link works for ${input.expiresIn}.`,
      'Your own drafts stay yours — nobody else in the room sees what you have not submitted.',
      '',
      'vc-writer.com',
    ].join('\n'),
  };
};

export interface RoomNoticeInput {
  /** Which room, so an inbox with two shows in it can tell them apart. */
  roomName: string;
  subject: string;
  /** The one sentence the room itself would show. */
  line: string;
  /** What was said, where speech is what happened. Empty otherwise. */
  said: string;
  roomUrl: string;
  /** Why this arrived, and how to stop it. */
  why: string;
}

/**
 * Somebody in the room addressed you (addendum 07 §14, stage 14).
 *
 * **One template for all three** — being named, being asked for something, a
 * decision on your own work — because they are one thing said three ways:
 * *somebody addressed you, here is the sentence, here is the room*. Three
 * near-identical templates would drift apart within a year, and the difference
 * between them is a sentence the domain already wrote (`notify.ts`).
 *
 * **It carries no manuscript.** A quoted comment is speech about the work and
 * travels; a scene, a beat and a draft do not. Mail is not a place anybody
 * agreed to put the script.
 */
export const roomNotice = (input: RoomNoticeInput): RenderedEmail => ({
  template: 'room_notice',
  version: 1,
  subject: input.subject,
  html: shell(
    input.roomName,
    `<p style="margin:0 0 8px">${escapeHtml(input.line)}</p>
     ${
       input.said.trim().length > 0
         ? `<blockquote style="margin:14px 0;padding:10px 16px;border-left:2px solid ${GOLD_DEEP};font-family:${BODY};font-size:15px;line-height:1.6;color:${TEXT}">${escapeHtml(input.said).replace(/\n/g, '<br>')}</blockquote>`
         : ''
     }
     ${primaryLink(input.roomUrl, 'Open the room')}
     ${note(`${diamond}${escapeHtml(input.why)}`)}`,
  ),
  text: [
    'VC WRITER',
    '',
    input.line,
    ...(input.said.trim().length > 0 ? ['', input.said] : []),
    '',
    `Open the room: ${input.roomUrl}`,
    '',
    input.why,
    '',
    'vc-writer.com',
  ].join('\n'),
});

export interface OneSheetEmailInput {
  /** Whose project it is, so the recipient knows who sent it. */
  from: string;
  projectTitle: string;
  /** The writer's own covering line, where they wrote one. */
  message: string;
  /** The sheet itself, already rendered by the domain. */
  sheetHtml: string;
  sheetText: string;
}

/**
 * Somebody sent you their one-sheet (master spec §4, addendum 17).
 *
 * **The sheet is the body of the email rather than an attachment.** A one-sheet
 * exists to be read in the ten seconds before somebody decides whether to open
 * anything, and a PDF nobody opens has failed at the one job it has. The PDF is
 * still there on the home screen for whoever wants a file.
 *
 * It carries **no manuscript**, the same line `roomNotice` holds: a logline, a
 * pitch and a synopsis are what a writer chose to say about the work, and the
 * work itself is not in here.
 */
export const oneSheetEmail = (input: OneSheetEmailInput): RenderedEmail => ({
  template: 'one_sheet',
  version: 1,
  subject: `${input.projectTitle} — a one-sheet from ${input.from}`,
  html: shell(
    input.projectTitle,
    `${
      input.message.trim().length > 0
        ? `<p style="margin:0 0 16px">${escapeHtml(input.message).replace(/\n/g, '<br>')}</p>`
        : ''
    }
     <div style="margin:0;padding:16px;background:#fff;border:1px solid ${BORDER};color:#111">${input.sheetHtml}</div>
     ${note(`${diamond}Sent by ${escapeHtml(input.from)} from VC Writer.`)}`,
  ),
  text: [
    'VC WRITER',
    '',
    ...(input.message.trim().length > 0 ? [input.message, ''] : []),
    input.sheetText,
    '',
    `Sent by ${input.from} from VC Writer.`,
    '',
    'vc-writer.com',
  ].join('\n'),
});

export interface FeedbackNoticeInput {
  kind: string;
  message: string;
  from: string;
  mayContact: boolean;
  details: string;
  inboxUrl: string;
}

/** Sent to comments@vc-writer.com when a writer uses Help → Comments and suggestions (addendum 50). */
export const feedbackNotice = (input: FeedbackNoticeInput): RenderedEmail => {
  const reply = input.mayContact ? 'They would like an answer: reply to this email.' : 'They did not ask for an answer.';
  return {
    template: 'feedback_notice',
    version: 1,
    subject: `VC Writer — ${input.kind}`,
    html: shell(
      input.kind,
      `<p style="margin:0 0 16px;white-space:pre-wrap">${escapeHtml(input.message)}</p>
       ${note(`${diamond}${escapeHtml(`From ${input.from}. ${reply}`)}`)}
       ${note(escapeHtml(input.details))}
       ${primaryLink(input.inboxUrl, 'Open the inbox')}`,
    ),
    text: ['VC WRITER — ' + input.kind, '', input.message, '', `From ${input.from}. ${reply}`, input.details, '', `Inbox: ${input.inboxUrl}`].join('\n'),
  };
};
