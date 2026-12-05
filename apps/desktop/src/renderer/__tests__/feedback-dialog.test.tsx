// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { FeedbackDialog } from '../components/FeedbackDialog';

/** Help → Comments and suggestions (addendum 50). */

beforeAll(() => {
  const proto = window.HTMLDialogElement.prototype as unknown as Record<string, unknown>;
  proto.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  proto.close = function close(this: HTMLDialogElement) {
    this.removeAttribute('open');
  };
});
afterEach(() => {
  cleanup();
  delete (window as unknown as { vcwriter?: unknown }).vcwriter;
});

const open = (sendFeedback: ReturnType<typeof vi.fn>, signedIn = true) => {
  (window as unknown as { vcwriter: unknown }).vcwriter = {
    sendFeedback,
    feedbackContext: async () => ({ ok: true, data: { appVersion: '1.0.69', platform: 'macos', osVersion: '15.1' } }),
  };
  render(<FeedbackDialog open onClose={() => undefined} screen="write" format="novel" signedIn={signedIn} accountEmail={signedIn ? 'me@example.com' : null} />);
};

describe('comments and suggestions', () => {
  it('sends the kind, the message and where it came from, then thanks the writer', async () => {
    const sendFeedback = vi.fn(async () => ({ ok: true, data: true }));
    open(sendFeedback);
    await userEvent.click(screen.getByRole('radio', { name: 'Improve the workflow' }));
    await userEvent.type(screen.getByRole('textbox'), 'Let me drag beats between acts');
    await userEvent.click(screen.getByRole('checkbox', { name: 'You may write back to me at me@example.com' }));
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(sendFeedback).toHaveBeenCalledWith({
      kind: 'workflow',
      message: 'Let me drag beats between acts',
      mayContact: true,
      contactEmail: '',
      language: 'en',
      screen: 'write',
      format: 'novel',
    });
    expect(await screen.findByText('Thank you — it has been sent.')).toBeTruthy();
  });

  it('asks a writer who is signed out for an address before it can promise an answer', async () => {
    const sendFeedback = vi.fn(async () => ({ ok: true, data: true }));
    open(sendFeedback, false);
    await userEvent.type(screen.getByRole('textbox'), 'A dark page option please');
    await userEvent.click(screen.getByRole('checkbox', { name: 'You may write back to me' }));
    expect(screen.getByRole('button', { name: 'Send' })).toHaveProperty('disabled', true);
    await userEvent.type(screen.getByLabelText('Your email address'), 'writer@example.com');
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(sendFeedback).toHaveBeenCalledWith(expect.objectContaining({ mayContact: true, contactEmail: 'writer@example.com' }));
  });

  it('keeps the message when it could not be sent, and says why', async () => {
    const sendFeedback = vi.fn(async () => ({ ok: false, error: 'vc-writer.com could not be reached.' }));
    open(sendFeedback);
    await userEvent.type(screen.getByRole('textbox'), 'Keep this please');
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByRole('alert')).toHaveProperty('textContent', 'vc-writer.com could not be reached.');
    await waitFor(() => expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toBe('Keep this please'));
  });

  it('says what it sends by itself — the version, Mac or Windows, the language, the screen, the time (from Ken)', async () => {
    open(vi.fn(async () => ({ ok: true, data: true })));
    const line = await screen.findByLabelText('Sent with your message');
    await waitFor(() => expect(line.textContent).toContain('VC Writer 1.0.69'));
    expect(line.textContent).toContain('Mac 15.1');
    expect(line.textContent).toContain('English');
    expect(line.textContent).toContain('the Write screen');
    expect(line.textContent).toMatch(/\d{4}/);
  });
});
