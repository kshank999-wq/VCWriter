import { app, safeStorage } from 'electron';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { createClient, type SupabaseClient, type Session } from '@supabase/supabase-js';
import WebSocket from 'ws';
import { writeSnapshot } from './project-store';
import {
  SYNC_TABLES,
  captureFromRow,
  captureReviewToRow,
  ARCHIVED_STATUSES,
  WAITING_STATUSES,
  bytesToHash,
  fromRows,
  gatherRows,
  mergeProjects,
  moorTo,
  parseProjectFile,
  projectToRow,
  serializeProjectFile,
  standingOfProject,
  toRows,
  whatToDo,
  type CaptureItem,
  type DeepCheckAnswer,
  type DeepCheckInput,
  type AdaptationPartsInput,
  type AdaptationPartsAnswer,
  type EditCreditStanding,
  type MergeResult,
  type PhoneProjectName,
  type ProjectFile,
  type RoomMaster,
  type Row,
  type LearningAidKind,
  type LearningSuggestion,
  type SceneVerdict,
  type Standing,
  type SyncCollection,
} from '@vcwriter/domain';
import { t } from './i18n';

/**
 * The desktop's connection to Supabase: sign-in, project sync and the capture
 * queue (spec §11, §12.1, §14).
 *
 * All of it lives in the main process. The renderer never holds a session
 * token or a service key — it asks for a sync and gets a merged project back.
 *
 * Sync is optional. A writer who never signs in has a completely working
 * desktop application whose projects live in files; nothing here is on the
 * path between typing and saving.
 */

const SUPABASE_URL = process.env['MAIN_VITE_SUPABASE_URL'] ?? '';
const SUPABASE_ANON_KEY = process.env['MAIN_VITE_SUPABASE_ANON_KEY'] ?? '';

export class CloudError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CloudError';
  }
}

export const isCloudConfigured = (): boolean => SUPABASE_URL.length > 0 && SUPABASE_ANON_KEY.length > 0;

let client: SupabaseClient | null = null;

const supabase = (): SupabaseClient => {
  if (!isCloudConfigured()) {
    throw new CloudError(
      'Sync is not configured in this build. Set MAIN_VITE_SUPABASE_URL and MAIN_VITE_SUPABASE_ANON_KEY.',
    );
  }
  if (!client) {
    client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: true, detectSessionInUrl: false },
      /**
       * Electron 33's Node (20) has no WebSocket of its own, and supabase-js
       * will not start without one: "Node.js detected but native WebSocket
       * not found", on every sign-in from an installed copy (from Ken,
       * 5 December). `ws` is handed to it instead.
       */
      realtime: { transport: WebSocket as unknown as NonNullable<NonNullable<Parameters<typeof createClient>[2]>['realtime']>['transport'] },
    });
  }
  return client;
};

// ---------------------------------------------------------------------------
// Session storage
// ---------------------------------------------------------------------------

const sessionPath = () => join(app.getPath('userData'), 'session.bin');
const syncStatePath = () => join(app.getPath('userData'), 'sync-state.json');

/**
 * The refresh token is a credential, so it is encrypted with the OS keychain
 * where one is available (Keychain on macOS, DPAPI on Windows) rather than
 * left readable on disk.
 */
const storeSession = async (session: Session | null): Promise<void> => {
  if (!session) {
    await writeFile(sessionPath(), '', 'utf8').catch(() => undefined);
    return;
  }
  const payload = JSON.stringify({
    access_token: session.access_token,
    refresh_token: session.refresh_token,
  });
  await mkdir(app.getPath('userData'), { recursive: true });
  if (safeStorage.isEncryptionAvailable()) {
    await writeFile(sessionPath(), safeStorage.encryptString(payload));
  } else {
    // No keychain: write it, but mark it so a later run knows it is unprotected.
    await writeFile(sessionPath(), `plain:${payload}`, 'utf8');
  }
};

const readStoredSession = async (): Promise<{ access_token: string; refresh_token: string } | null> => {
  try {
    const raw = await readFile(sessionPath());
    if (raw.length === 0) return null;
    const text = raw.toString('utf8');
    const payload = text.startsWith('plain:')
      ? text.slice('plain:'.length)
      : safeStorage.decryptString(raw);
    return JSON.parse(payload) as { access_token: string; refresh_token: string };
  } catch {
    return null;
  }
};

export interface AccountStatus {
  configured: boolean;
  signedIn: boolean;
  email: string | null;
}

export const restoreSession = async (): Promise<AccountStatus> => {
  if (!isCloudConfigured()) return { configured: false, signedIn: false, email: null };
  const stored = await readStoredSession();
  if (!stored) return { configured: true, signedIn: false, email: null };

  const { data, error } = await supabase().auth.setSession(stored);
  if (error || !data.session) return { configured: true, signedIn: false, email: null };
  await storeSession(data.session);
  return { configured: true, signedIn: true, email: data.session.user.email ?? null };
};

export const accountStatus = async (): Promise<AccountStatus> => {
  if (!isCloudConfigured()) return { configured: false, signedIn: false, email: null };
  const { data } = await supabase().auth.getUser();
  return { configured: true, signedIn: Boolean(data.user), email: data.user?.email ?? null };
};

/** Step one of sign-in: Supabase emails a six-digit code. */
export const requestSignInCode = async (email: string): Promise<void> => {
  const { error } = await supabase().auth.signInWithOtp({
    email,
    options: { shouldCreateUser: true },
  });
  // With sign-ups switched off in Supabase (addendum 09 §14d), a new account
  // is made on the website, behind its CAPTCHA, and never from here.
  if (error && /signups? not allowed|signup.*disabled/i.test(error.message)) {
    throw new CloudError(t('There is no VC Writer account for that address yet. Make one at vc-writer.com/signin, then sign in here.'));
  }
  if (error) throw new CloudError(error.message);
};

/** Step two: the code goes straight into the app — no browser round trip. */
export const verifySignInCode = async (email: string, token: string): Promise<AccountStatus> => {
  const { data, error } = await supabase().auth.verifyOtp({ email, token, type: 'email' });
  if (error) throw new CloudError(error.message);
  if (!data.session) throw new CloudError(t('That code was accepted but no session came back. Try again.'));
  await storeSession(data.session);
  return { configured: true, signedIn: true, email: data.session.user.email ?? null };
};

export const signOut = async (): Promise<void> => {
  if (isCloudConfigured()) await supabase().auth.signOut().catch(() => undefined);
  await storeSession(null);
};

// ---------------------------------------------------------------------------
// Sync state
// ---------------------------------------------------------------------------

type SyncStateFile = Record<string, { lastSyncedAt: string | null }>;

const readSyncState = async (): Promise<SyncStateFile> => {
  try {
    return JSON.parse(await readFile(syncStatePath(), 'utf8')) as SyncStateFile;
  } catch {
    return {};
  }
};

const writeSyncState = async (projectId: string, lastSyncedAt: string): Promise<void> => {
  const state = await readSyncState();
  state[projectId] = { lastSyncedAt };
  await writeFile(syncStatePath(), JSON.stringify(state, null, 2), 'utf8').catch(() => undefined);
};

// ---------------------------------------------------------------------------
// Project sync
// ---------------------------------------------------------------------------

const requireUserId = async (): Promise<string> => {
  const { data, error } = await supabase().auth.getUser();
  if (error || !data.user) throw new CloudError(t('Sign in to sync this project.'));
  return data.user.id;
};

const pullRows = async (projectId: string): Promise<ProjectFile | null> => {
  const db = supabase();
  const { data: projectRow, error } = await db.from('projects').select('*').eq('id', projectId).maybeSingle();
  if (error) throw new CloudError(error.message);
  if (!projectRow) return null;

  const collections = await Promise.all(
    Object.entries(SYNC_TABLES).map(async ([key, table]) => {
      const { data, error: readError } = await db.from(table).select('*').eq('project_id', projectId);
      if (readError) throw new CloudError(readError.message);
      return [key, (data ?? []) as Row[]] as const;
    }),
  );

  // `fromRows` puts the nested collections back where they belong — the plans
  // on their board and in their outline (addendum 07 §4) — and `gatherRows`
  // fills in every collection `SYNC_TABLES` names, so a module added later
  // arrives here without anybody remembering to edit this line.
  const rows = Object.fromEntries(collections) as Partial<Record<SyncCollection, Row[]>>;
  return fromRows(gatherRows(projectRow as Row, rows));
};

const pushRows = async (file: ProjectFile, remote: ProjectFile | null): Promise<void> => {
  const db = supabase();
  const rows = toRows(file);
  // What the server had, in the same encoding as what is going out. Read
  // through `toRows` rather than off the project: the plans are nested in the
  // document and flat in the database (addendum 07 §4), so a collection like
  // `sculptorNodes` is not a key on a `ProjectFile` at all, and asking for one
  // would quietly find nothing to delete.
  const remoteRows = remote ? toRows(remote) : null;

  const { error: projectError } = await db.from('projects').upsert(rows.project);
  if (projectError) throw new CloudError(projectError.message);

  // In declaration order: a node cannot be written before the board it is on.
  for (const [key, table] of Object.entries(SYNC_TABLES)) {
    const collection = rows[key as keyof typeof SYNC_TABLES] as Row[];
    if (collection.length > 0) {
      const { error } = await db.from(table).upsert(collection);
      if (error) throw new CloudError(error.message);
    }

    // Rows the merge dropped have to go from the server too, or the next pull
    // brings them straight back.
    const keep = new Set(collection.map((row) => row['id'] as string));
    const stale = (remoteRows?.[key as keyof typeof SYNC_TABLES] as Row[] | undefined)?.filter(
      (row) => !keep.has(row['id'] as string),
    );
    if (stale && stale.length > 0) {
      const { error } = await db
        .from(table)
        .delete()
        .in('id', stale.map((row) => row['id'] as string));
      if (error) throw new CloudError(error.message);
    }
  }
};

export interface SyncOutcome {
  merged: ProjectFile;
  conflicts: MergeResult['conflicts'];
  summary: MergeResult['summary'];
  syncedAt: string;
}

/**
 * One round trip: pull what the cloud has, merge it with what is here, push the
 * result. The merge rules — including that an edit beats a delete — live in the
 * domain and are tested there.
 */
export const syncProject = async (input: { file: unknown; path?: string }): Promise<SyncOutcome> => {
  const local = parseProjectFile(input.file);
  const userId = await requireUserId();

  const owned: ProjectFile = {
    ...local,
    project: { ...local.project, ownerId: local.project.ownerId ?? (userId as ProjectFile['project']['ownerId']) },
  };

  const remote = await pullRows(owned.project.id);
  const state = await readSyncState();
  const lastSyncedAt = state[owned.project.id]?.lastSyncedAt ?? null;

  const result: MergeResult = remote
    ? mergeProjects(owned, remote, { lastSyncedAt })
    : { merged: owned, conflicts: [], summary: { pulled: 0, pushed: 0, deletedLocally: 0, revivedByEdit: 0 } };

  // §15: no manuscript data loss on a sync conflict. The merge reports what it
  // overwrote and carries the losing versions, but the surest recovery is the
  // whole pre-merge document, kept before the merge is allowed to land. Written
  // first, so a failure here stops the sync rather than losing the copy.
  if (result.conflicts.length > 0 && input.path) {
    await writeSnapshot(input.path, serializeProjectFile(owned), 'pre_sync');
  }

  await pushRows(result.merged, remote);

  const syncedAt = new Date().toISOString();
  await writeSyncState(owned.project.id, syncedAt);

  return { merged: result.merged, conflicts: result.conflicts, summary: result.summary, syncedAt };
};

// ---------------------------------------------------------------------------
// AI structural read (spec §8.2)
// ---------------------------------------------------------------------------

/** Where this build's own site is. Exported so there is one answer to it. */
export const SITE_URL = process.env['MAIN_VITE_SITE_URL'] ?? 'https://vc-writer.com';

/**
 * Ask the Final Editor's AI pass to read one scene.
 *
 * The request goes to vc-writer.com, not to a model vendor: the API key lives
 * on the server, where it can be rotated and metered, instead of inside every
 * installed copy of the application. The desktop sends the writer's session
 * token and the scene text — nothing else about the project leaves the
 * machine.
 */
export const requestSceneReview = async (input: {
  sceneText: string;
  position?: string;
  format: 'screenplay' | 'prose';
  language?: 'en' | 'es';
}): Promise<SceneVerdict> => {
  const { data, error } = await supabase().auth.getSession();
  if (error || !data.session) throw new CloudError(t('Sign in to use the Final Editor.'));

  const response = await fetch(`${SITE_URL}/api/ai/scene-review`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${data.session.access_token}`,
    },
    body: JSON.stringify(input),
  }).catch(() => {
    throw new CloudError(t('vc-writer.com could not be reached. Check your connection and try again.'));
  });

  const payload = (await response.json().catch(() => null)) as
    | { verdict?: Omit<SceneVerdict, 'model'> & { model: string }; error?: string }
    | null;

  if (!response.ok || !payload?.verdict) {
    throw new CloudError(payload?.error ?? t('The structural read failed ({status})', { status: response.status }));
  }
  return payload.verdict;
};

/**
 * Whether a read can be asked for, before the writer clicks and finds out.
 *
 * Three things have to be true — the deployment has a key, this copy is
 * signed in, and the account holds a license — and each of them has a
 * different answer for the writer. Asking costs nothing and reaches no model.
 */
export const sceneReviewStatus = async (): Promise<SceneReviewAvailability> => {
  if (!isCloudConfigured()) {
    return { available: false, reason: t('This build has no connection to vc-writer.com.') };
  }

  const { data, error } = await supabase().auth.getSession();
  if (error || !data.session) {
    return { available: false, reason: t('Sign in to use the Final Editor.') };
  }

  try {
    const response = await fetch(`${SITE_URL}/api/ai/scene-review`, {
      headers: { authorization: `Bearer ${data.session.access_token}` },
    });
    const payload = (await response.json().catch(() => null)) as
      | { configured?: boolean; signedIn?: boolean; entitled?: boolean; reason?: string | null }
      | null;
    if (!response.ok || !payload) {
      return { available: false, reason: t('AI review could not be reached just now.') };
    }
    return {
      available: payload.configured === true && payload.entitled === true,
      reason: payload.reason ?? null,
    };
  } catch {
    // Offline is not an error worth a dialog; the button simply says so.
    return { available: false, reason: t('vc-writer.com could not be reached.') };
  }
};

/**
 * **The AI check** (addendum 47): one run, paid for in edit credits. The key
 * is on vc-writer.com; what leaves the machine is the passage's lines and the
 * writer's point-of-view settings.
 */
export const requestDeepCheck = async (input: DeepCheckInput): Promise<DeepCheckAnswer> => {
  const { data, error } = await supabase().auth.getSession();
  if (error || !data.session) throw new CloudError(t('Sign in to use the AI check.'));
  const response = await fetch(`${SITE_URL}/api/ai/deep-check`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${data.session.access_token}` },
    body: JSON.stringify(input),
  }).catch(() => {
    throw new CloudError(t('vc-writer.com could not be reached. Check your connection and try again.'));
  });
  const payload = (await response.json().catch(() => null)) as (Partial<DeepCheckAnswer> & { error?: string }) | null;
  if (!response.ok || !payload?.findings) throw new CloudError(payload?.error ?? t('The AI check failed ({status})', { status: response.status }));
  return payload as DeepCheckAnswer;
};

/**
 * **AI labels for the adaptation** (Phase 5): a chapter's unhandled paragraphs
 * and the cast's names go to vc-writer.com, paid for in edit credits; quotes
 * and part names come back.
 */
export const requestAdaptationParts = async (input: AdaptationPartsInput): Promise<AdaptationPartsAnswer> => {
  const { data, error } = await supabase().auth.getSession();
  if (error || !data.session) throw new CloudError(t('Sign in to use AI labels.'));
  const response = await fetch(`${SITE_URL}/api/ai/adaptation-parts`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${data.session.access_token}` },
    body: JSON.stringify(input),
  }).catch(() => {
    throw new CloudError(t('vc-writer.com could not be reached. Check your connection and try again.'));
  });
  const payload = (await response.json().catch(() => null)) as (Partial<AdaptationPartsAnswer> & { error?: string }) | null;
  if (!response.ok || !payload?.suggestions) throw new CloudError(payload?.error ?? t('The AI reading failed ({status})', { status: response.status }));
  return payload as AdaptationPartsAnswer;
};

/** The writer's edit-credit balance. Costs nothing and reaches no model. */
export const editCreditStanding = async (): Promise<EditCreditStanding> => {
  if (!isCloudConfigured()) return { signedIn: false, configured: false, balance: 0 };
  const { data, error } = await supabase().auth.getSession();
  if (error || !data.session) return { signedIn: false, configured: true, balance: 0 };
  const response = await fetch(`${SITE_URL}/api/edit-credits`, { headers: { authorization: `Bearer ${data.session.access_token}` } }).catch(() => {
    throw new CloudError(t('vc-writer.com could not be reached.'));
  });
  const payload = (await response.json().catch(() => null)) as (EditCreditStanding & { error?: string }) | null;
  if (!response.ok || !payload) throw new CloudError(payload?.error ?? t('Your edit credits could not be read.'));
  return { signedIn: payload.signedIn, configured: payload.configured, balance: payload.balance };
};

export interface SceneReviewAvailability {
  available: boolean;
  reason: string | null;
}

/**
 * Ask for one end-of-section learning aid (addendum 16 §10).
 *
 * The same shape as the scene read above and for the same reasons: the key
 * lives on the server, and what leaves the machine is the section's own words
 * and nothing else about the book.
 *
 * What comes back is a `LearningSuggestion`. The renderer records it with the
 * domain's `suggestAid`, which writes to the suggestion field and **cannot
 * reach the author's text** — so a suggestion that goes wrong costs a button
 * press and never a paragraph.
 */
export const requestLearningAid = async (input: {
  kind: LearningAidKind;
  sectionText: string;
  sectionTitle: string;
}): Promise<LearningSuggestion> => {
  const { data, error } = await supabase().auth.getSession();
  if (error || !data.session) throw new CloudError(t('Sign in to have a suggestion written.'));

  const response = await fetch(`${SITE_URL}/api/ai/learning-aid`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${data.session.access_token}`,
    },
    body: JSON.stringify(input),
  }).catch(() => {
    throw new CloudError(t('vc-writer.com could not be reached. Check your connection and try again.'));
  });

  const payload = (await response.json().catch(() => null)) as
    | { suggestion?: LearningSuggestion; error?: string }
    | null;

  if (!response.ok || !payload?.suggestion) {
    throw new CloudError(payload?.error ?? t('The suggestion could not be written ({status})', { status: response.status }));
  }
  return payload.suggestion;
};

/**
 * Name the groupings in a sitting's unsorted notes (addendum 26 §14a).
 *
 * **The shape is the permission on both sides**: what goes up is passages and
 * category names — no ids, no cards, no sources — and what comes back is names
 * with a sentence, which has nowhere to put a placement. Spec §15's *AI should
 * not silently reorganize source material* is kept by the type.
 */
export const requestNoteCategories = async (input: {
  passages: string[];
  categories: string[];
}): Promise<Array<{ name: string; because: string }>> => {
  const { data, error } = await supabase().auth.getSession();
  if (error || !data.session) throw new CloudError(t('Sign in to have groupings named.'));

  const response = await fetch(`${SITE_URL}/api/ai/note-categories`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${data.session.access_token}`,
    },
    body: JSON.stringify(input),
  }).catch(() => {
    throw new CloudError(t('vc-writer.com could not be reached. Check your connection and try again.'));
  });

  const payload = (await response.json().catch(() => null)) as
    | { ideas?: Array<{ name: string; because: string }>; error?: string }
    | null;

  if (!response.ok || !payload?.ideas) {
    throw new CloudError(payload?.error ?? t('The groupings could not be named ({status})', { status: response.status }));
  }
  return payload.ideas;
};

/** Whether they can be asked for, so the button is absent rather than broken. */
export const noteCategoriesStatus = async (): Promise<SceneReviewAvailability> => {
  if (!isCloudConfigured()) {
    return { available: false, reason: t('This build has no connection to vc-writer.com.') };
  }
  const { data, error } = await supabase().auth.getSession();
  if (error || !data.session) {
    return { available: false, reason: t('Sign in to have groupings named.') };
  }
  try {
    const response = await fetch(`${SITE_URL}/api/ai/note-categories`, {
      headers: { authorization: `Bearer ${data.session.access_token}` },
    });
    const payload = (await response.json().catch(() => null)) as
      | { configured?: boolean; entitled?: boolean; reason?: string | null }
      | null;
    if (!response.ok || !payload) {
      return { available: false, reason: t('Naming groupings could not be reached just now.') };
    }
    return {
      available: payload.configured === true && payload.entitled === true,
      reason: payload.reason ?? null,
    };
  } catch {
    // Offline is not an error worth a dialog; the button simply is not there,
    // and the read ideas go on working.
    return { available: false, reason: t('vc-writer.com could not be reached.') };
  }
};

/**
 * Send the project's one-sheet to somebody (master spec §4).
 *
 * The **fields** go up, never the rendered page: the server builds and escapes
 * the markup itself, so nothing this machine sends can become HTML in a message
 * from vc-writer.com. The poster stays here for the same reason it is left out
 * of the email at all.
 */
export const sendOneSheet = async (input: {
  to: string;
  message: string;
  sheet: Record<string, string>;
}): Promise<true> => {
  const { data, error } = await supabase().auth.getSession();
  if (error || !data.session) throw new CloudError(t('Sign in to send a one-sheet.'));

  const response = await fetch(`${SITE_URL}/api/one-sheet`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${data.session.access_token}`,
    },
    body: JSON.stringify(input),
  }).catch(() => {
    throw new CloudError(t('vc-writer.com could not be reached. Check your connection and try again.'));
  });

  const payload = (await response.json().catch(() => null)) as { sent?: boolean; error?: string } | null;
  if (!response.ok || payload?.sent !== true) {
    throw new CloudError(payload?.error ?? t('The one-sheet could not be sent ({status})', { status: response.status }));
  }
  return true;
};

/** Whether one can be asked for, before the writer clicks and finds out. */
export const learningAidStatus = async (): Promise<SceneReviewAvailability> => {
  if (!isCloudConfigured()) {
    return { available: false, reason: t('This build has no connection to vc-writer.com.') };
  }

  const { data, error } = await supabase().auth.getSession();
  if (error || !data.session) {
    return { available: false, reason: t('Sign in to have a suggestion written.') };
  }

  try {
    const response = await fetch(`${SITE_URL}/api/ai/learning-aid`, {
      headers: { authorization: `Bearer ${data.session.access_token}` },
    });
    const payload = (await response.json().catch(() => null)) as
      | { configured?: boolean; entitled?: boolean; reason?: string | null }
      | null;
    if (!response.ok || !payload) {
      return { available: false, reason: t('Suggestions could not be reached just now.') };
    }
    return {
      available: payload.configured === true && payload.entitled === true,
      reason: payload.reason ?? null,
    };
  } catch {
    // Offline is not an error worth a dialog; the button simply is not there.
    return { available: false, reason: t('vc-writer.com could not be reached.') };
  }
};

// ---------------------------------------------------------------------------
// Licensing (spec §3.3)
// ---------------------------------------------------------------------------

/** The signed-in session's access token, for the endpoints that need one. */
export const accessToken = async (): Promise<string> => {
  const { data, error } = await supabase().auth.getSession();
  if (error || !data.session) throw new CloudError(t('Sign in first.'));
  return data.session.access_token;
};

export interface ActivationResult {
  activated: boolean;
  reason?: string;
  message?: string;
}

/**
 * Activate this installation against a license.
 *
 * A refusal is an answer, not an error: "you are on two of two machines" is
 * something the writer can act on, and it comes back as a message rather than
 * an exception so the interface can say it plainly.
 */
export const activateLicense = async (input: {
  serial: string;
  deviceFingerprint: string;
  deviceName: string;
  platform: 'windows' | 'macos';
  appVersion: string;
}): Promise<ActivationResult> => {
  // Signed in or not: signed out, the serial is enough, and with no serial a
  // computer that already holds a seat is recognised (from Ken, 5 December).
  const token = await accessToken().catch(() => null);
  const response = await fetch(`${SITE_URL}/api/licenses/activate`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    // An empty serial is left out, and the server tries the account's own
    // licences (addendum 41 §10).
    body: JSON.stringify(input.serial.trim() ? input : { ...input, serial: undefined }),
  });

  const payload = (await response.json().catch(() => null)) as
    | { activated?: boolean; reason?: string; error?: string }
    | null;

  if (response.status === 409) {
    return { activated: false, message: payload?.error ?? t('No seat is free on this license.') };
  }
  if (response.status === 404 || response.status === 401) {
    return { activated: false, message: payload?.error ?? t('Enter your serial number to activate VC Writer.') };
  }
  if (!response.ok) {
    throw new CloudError(payload?.error ?? t('Activation failed ({status})', { status: response.status }));
  }
  return { activated: true, ...(payload?.reason ? { reason: payload.reason } : {}) };
};

// ---------------------------------------------------------------------------
// Capture queue
// ---------------------------------------------------------------------------

/** Captures waiting for a decision, newest first. */
export const listCaptures = async (projectId: string | null): Promise<CaptureItem[]> => {
  const userId = await requireUserId();
  let query = supabase()
    .from('capture_items')
    .select('*')
    .eq('user_id', userId)
    // What *waiting* means is the domain's, so this and the browser
    // preview's route cannot disagree about which notes are still on the list.
    .in('status', [...WAITING_STATUSES])
    .order('captured_at', { ascending: false })
    .limit(200);

  // Captures with no project belong to whichever project is open: the writer
  // had not decided yet, and this is where they decide.
  if (projectId) query = query.or(`project_id.eq.${projectId},project_id.is.null`);

  const { data, error } = await query;
  if (error) throw new CloudError(error.message);
  return (data ?? []).map((row) => captureFromRow(row as Row));
};

/**
 * **Every note still waiting, whichever project it was said in** (addendum 27
 * §25), with the names of those projects. The desk lists them by phone
 * project, so notes said into a project this computer does not have can still
 * be brought over by hand.
 */
export const listPhoneNotes = async (): Promise<{ notes: CaptureItem[]; projects: PhoneProjectName[] }> => {
  const userId = await requireUserId();
  const { data, error } = await supabase()
    .from('capture_items')
    .select('*')
    .eq('user_id', userId)
    .in('status', [...WAITING_STATUSES])
    .order('captured_at', { ascending: false })
    .limit(500);
  if (error) throw new CloudError(error.message);
  const notes = (data ?? []).map((row) => captureFromRow(row as Row));
  const ids = [...new Set(notes.map((note) => note.projectId as string | null).filter((id): id is string => !!id))];
  if (ids.length === 0) return { notes, projects: [] };
  const { data: named, error: nameError } = await supabase().from('projects').select('id, title').in('id', ids);
  if (nameError) throw new CloudError(nameError.message);
  return { notes, projects: (named ?? []) as PhoneProjectName[] };
};

/** The archive (§25): what the desk has filed or set aside, newest first. */
export const listArchivedNotes = async (): Promise<CaptureItem[]> => {
  const userId = await requireUserId();
  const { data, error } = await supabase()
    .from('capture_items')
    .select('*')
    .eq('user_id', userId)
    .in('status', [...ARCHIVED_STATUSES])
    .order('reviewed_at', { ascending: false, nullsFirst: false })
    .limit(500);
  if (error) throw new CloudError(error.message);
  return (data ?? []).map((row) => captureFromRow(row as Row));
};

/** A note in Recently deleted (addendum 27 §34). */
export interface DeletedNote {
  id: string;
  text: string;
  capturedAt: string | null;
  filedInto: string | null;
  deletedAt: string;
  daysLeft: number;
}

/**
 * Recently deleted (addendum 27 §34): a note deleted anywhere is kept by the
 * database for 30 days. Older ones are left out here and removed by the server.
 */
export const listDeletedNotes = async (): Promise<DeletedNote[]> => {
  const userId = await requireUserId();
  const { data, error } = await supabase()
    .from('deleted_capture_items')
    .select('id, row, deleted_at')
    .eq('user_id', userId)
    .order('deleted_at', { ascending: false })
    .limit(500);
  if (error) throw new CloudError(error.message);
  const now = Date.now();
  return ((data ?? []) as { id: string; row: Row; deleted_at: string }[])
    .map((one) => ({
      id: one.id,
      text: String(one.row['raw_text'] ?? '').trim(),
      capturedAt: (one.row['captured_at'] as string | null) ?? null,
      filedInto: (one.row['filed_into'] as string | null) ?? null,
      deletedAt: one.deleted_at,
      daysLeft: 30 - Math.floor((now - new Date(one.deleted_at).getTime()) / 86_400_000),
    }))
    .filter((one) => one.daysLeft > 0);
};

/** Put notes back exactly as they were. */
export const restoreDeletedNotes = async (ids: readonly string[]): Promise<number> => {
  if (ids.length === 0) return 0;
  await requireUserId();
  const { data, error } = await supabase().rpc('restore_deleted_captures', { ids: [...ids] });
  if (error) throw new CloudError(error.message);
  return (data as number | null) ?? 0;
};

/** Remove notes from Recently deleted for good. */
export const removeDeletedNotes = async (ids: readonly string[]): Promise<number> => {
  if (ids.length === 0) return 0;
  const userId = await requireUserId();
  const { data, error } = await supabase()
    .from('deleted_capture_items')
    .delete()
    .eq('user_id', userId)
    .in('id', [...ids])
    .select('id');
  if (error) throw new CloudError(error.message);
  return (data ?? []).length;
};

/** Delete notes: they go to Recently deleted for 30 days (§25, §34). */
export const deleteCaptures = async (ids: readonly string[]): Promise<number> => {
  if (ids.length === 0) return 0;
  const userId = await requireUserId();
  const { data, error } = await supabase()
    .from('capture_items')
    .delete()
    .eq('user_id', userId)
    .in('id', [...ids])
    .select('id');
  if (error) throw new CloudError(error.message);
  return (data ?? []).length;
};

/**
 * Record a review decision. The project change itself is made in the renderer
 * with the domain functions; this only writes back the outcome — and never
 * touches `raw_text`, so a wrong call can be read back and redone (§9).
 */
export const resolveCapture = async (capture: CaptureItem): Promise<void> => {
  const userId = await requireUserId();
  const { error } = await supabase()
    .from('capture_items')
    .update(captureReviewToRow(capture))
    .eq('id', capture.id)
    .eq('user_id', userId);
  if (error) throw new CloudError(error.message);
};

// ---------------------------------------------------------------------------
// Writers Room: where this copy stands, and sending work up (addendum 07 §14)
// ---------------------------------------------------------------------------

/**
 * What this copy hashes to, the way the room hashes it.
 *
 * The same digest over the same bytes as `apps/web/src/lib/branches.ts`, which
 * is the whole point: the standing is a comparison between a number computed
 * here and a number computed there, and it means nothing unless both were taken
 * the same way. What goes in is `bytesToHash` in the domain rather than a
 * `JSON.stringify` written out in each place, so the two cannot drift apart.
 */
const hashLocal = (parsed: unknown): string =>
  createHash('sha256').update(bytesToHash(parsed)).digest('hex');

/**
 * What the room has agreed on, and where this file stands against it.
 *
 * **The room reports two facts and the domain decides.** `standingOfProject` is
 * one comparison and it must give the same answer on the desktop as it does in
 * the browser, so the verdict is computed here from what the room said rather
 * than asked for — a server that returned the verdict would be a second copy of
 * that rule, and it would drift.
 */
export const roomStanding = async (input: {
  roomId: string;
  file: unknown;
}): Promise<{ standing: Standing; master: RoomMaster; advice: string }> => {
  const local = parseProjectFile(input.file);
  const token = await accessToken();

  const response = await fetch(`${SITE_URL}/api/rooms/${input.roomId}/master`, {
    headers: { authorization: `Bearer ${token}`, accept: 'application/json' },
  });
  if (!response.ok) throw new CloudError(t('The room did not answer.'));

  const said = (await response.json()) as { versionId: string | null; contentHash: string; label?: string };
  const master: RoomMaster = {
    versionId: said.versionId,
    contentHash: said.contentHash,
    label: said.label ?? '',
  };

  const standing = standingOfProject({
    mooring: local.project.mooring,
    localHash: hashLocal(local),
    master,
    roomId: input.roomId,
  });

  return { standing, master, advice: whatToDo(standing, master) };
};

/**
 * Send this project to the room.
 *
 * **It arrives as a contribution and never as the master** (§14) — the route
 * makes a version and a submission, exactly as pressing Submit in the browser
 * does, so it lands in the review queue and the showrunner decides what the
 * master carries. Nothing here can change the room's draft.
 *
 * The file is *not* moored afterwards, deliberately: mooring a copy to its own
 * contribution would call it current when the room has not agreed to anything.
 * A desktop copy becomes current by fetching what the room agreed.
 */
export const contributeToRoom = async (input: {
  roomId: string;
  file: unknown;
  note?: string;
}): Promise<{ label: string; at: string }> => {
  const local = parseProjectFile(input.file);
  const token = await accessToken();

  const response = await fetch(`${SITE_URL}/api/rooms/${input.roomId}/contributions`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
      accept: 'application/json',
    },
    body: JSON.stringify({ file: local, note: input.note ?? '' }),
  });

  const body = (await response.json().catch(() => ({}))) as {
    error?: string;
    version?: { label: string; createdAt: string };
  };
  if (!response.ok || !body.version) {
    throw new CloudError(body.error ?? t('The room would not take it.'));
  }

  return { label: body.version.label, at: body.version.createdAt };
};

/**
 * Fetch what the room agreed on, and moor this copy to it.
 *
 * **It returns the master rather than writing it anywhere.** What the writer
 * does with it — open it, keep both, look at it beside their own — is theirs to
 * decide, and a fetch that silently replaced the file on disk would be the
 * overwrite §14 forbids in the other direction.
 */
export const fetchRoomMaster = async (input: {
  roomId: string;
}): Promise<{ file: ProjectFile; versionId: string | null; label: string }> => {
  const token = await accessToken();
  const response = await fetch(`${SITE_URL}/api/rooms/${input.roomId}/master?with=document`, {
    headers: { authorization: `Bearer ${token}`, accept: 'application/json' },
  });
  if (!response.ok) throw new CloudError(t('The room did not answer.'));

  const said = (await response.json()) as {
    versionId: string | null;
    contentHash: string;
    label?: string;
    document: unknown;
  };
  const file = parseProjectFile(said.document);

  // Moored on the way in: this copy now descends from that master, which is
  // what makes *behind* knowable the next time somebody asks.
  const moored: ProjectFile = said.versionId
    ? {
        ...file,
        project: {
          ...file.project,
          mooring: moorTo({
            roomId: input.roomId,
            versionId: said.versionId,
            contentHash: said.contentHash,
            at: new Date().toISOString(),
          }),
        },
      }
    : file;

  return { file: moored, versionId: said.versionId, label: said.label ?? '' };
};
