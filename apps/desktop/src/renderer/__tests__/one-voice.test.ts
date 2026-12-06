// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * From Ken, 6 December: *when I switch to the next paragraph, it starts
 * reading both paragraphs over each other and doesn't stop … there's no way
 * to stop it. When you hit stop, it needs to stop.*
 */

let claimed: (() => void) | null = null;
const calls: string[] = [];

beforeEach(() => {
  vi.resetModules();
  calls.length = 0;
  claimed = null;
  (window as unknown as { vcwriter: unknown }).vcwriter = {
    naturalVoices: {
      cancel: async () => calls.push('cancel'),
      claim: async () => calls.push('claim'),
      warm: async () => calls.push('warm'),
      onClaimed: (listener: () => void) => {
        claimed = listener;
        return () => undefined;
      },
    },
  };
});

afterEach(() => {
  delete (window as unknown as { vcwriter?: unknown }).vcwriter;
});

describe('one voice at a time', () => {
  it('stops whoever was reading when another reader starts', async () => {
    const { claimVoice } = await import('../natural-voices');
    const page = vi.fn();
    const document = vi.fn();
    claimVoice(page);
    claimVoice(document);
    expect(page).toHaveBeenCalledTimes(1);
    expect(document).not.toHaveBeenCalled();
    // The same reader moving its reading does not stop itself.
    claimVoice(document);
    expect(document).not.toHaveBeenCalled();
  });

  it('tells the other windows, and stops when another window starts', async () => {
    const { claimVoice } = await import('../natural-voices');
    const page = vi.fn();
    claimVoice(page);
    expect(calls).toContain('claim');
    claimed?.();
    expect(page).toHaveBeenCalledTimes(1);
  });

  it('drops the lines asked for ahead when a reading stops, so the next does not wait behind them', async () => {
    const { sharedPlayer } = await import('../natural-voices');
    sharedPlayer().stop();
    expect(calls).toContain('cancel');
  });

  it('lets go when a reading ends by itself', async () => {
    const { claimVoice } = await import('../natural-voices');
    const page = vi.fn();
    const release = claimVoice(page);
    release();
    claimVoice(vi.fn());
    expect(page).not.toHaveBeenCalled();
  });

  it('is one player for the whole window', async () => {
    const { sharedPlayer } = await import('../natural-voices');
    expect(sharedPlayer()).toBe(sharedPlayer());
  });
});
