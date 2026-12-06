import { app, net } from 'electron';
import { feedbackSubmissionSchema, type FeedbackSubmission } from '@vcwriter/domain';
import { accessToken } from './cloud';
import { devicePlatform } from './device';
import { t } from './i18n';

/**
 * Help → Comments and suggestions (addendum 50): the writer's message, with
 * the program's own facts about where it came from, to vc-writer.com. Signed
 * in, it goes with the account so an answer can reach them; signed out it is
 * sent all the same.
 */

const SITE_URL = process.env['MAIN_VITE_SITE_URL'] ?? 'https://vc-writer.com';

export const sendFeedback = async (
  input: Pick<FeedbackSubmission, 'kind' | 'message' | 'mayContact' | 'contactEmail' | 'language' | 'screen' | 'format'>,
): Promise<void> => {
  const body = feedbackSubmissionSchema.parse({
    ...input,
    appVersion: app.getVersion(),
    platform: devicePlatform() ?? process.platform,
    osVersion: process.getSystemVersion?.() ?? '',
  });
  const token = await accessToken().catch(() => null);
  const request = typeof net?.fetch === 'function' ? net.fetch : fetch;
  let response: Response;
  try {
    response = await request(`${SITE_URL}/api/feedback`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error(t('vc-writer.com could not be reached. Check the connection and send it again — your message is still here.'));
  }
  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(
      response.status === 429
        ? t('That is a lot of messages in an hour. Please send this one a little later.')
        : (payload?.error ?? t('Your message could not be sent ({status}).', { status: response.status })),
    );
  }
};

/** What is sent with a message, said in the dialog before it is (from Ken, 5 December). */
export const feedbackContext = (): { appVersion: string; platform: string; osVersion: string } => ({
  appVersion: app.getVersion(),
  platform: devicePlatform() ?? process.platform,
  osVersion: process.getSystemVersion?.() ?? '',
});
