import { describe, expect, it, vi } from 'vitest';

/**
 * From Ken, 6 December: *it hangs and is buffering*. The worker made every
 * line it was ever asked for, in order, so a new reading waited behind the
 * lines of the one the writer had moved away from.
 */

const posted: { id: number; samples?: unknown; cancelled?: boolean }[] = [];
let deliver: ((event: { data: unknown }) => void) | null = null;
const finish: (() => void)[] = [];

vi.mock('../natural-voices-engine', () => ({
  createNaturalEngine: async () => ({
    synthesize: (text: string) => new Promise<Float32Array>((resolve) => finish.push(() => resolve(new Float32Array([text.length])))),
  }),
}));

(process as unknown as { parentPort: unknown }).parentPort = {
  on: (_: string, listener: (event: { data: unknown }) => void) => {
    deliver = listener;
  },
  postMessage: (message: { id: number }) => posted.push(message),
};

await import('../natural-voices-worker');

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('the voice worker', () => {
  it('drops the lines not yet started when the reading stops, and makes the new one next', async () => {
    deliver!({ data: { id: 1, text: 'one', voice: 'v', speed: 1 } });
    deliver!({ data: { id: 2, text: 'two', voice: 'v', speed: 1 } });
    deliver!({ data: { id: 3, text: 'three', voice: 'v', speed: 1 } });
    await settle();
    deliver!({ data: { cancel: true } });
    deliver!({ data: { id: 4, text: 'four', voice: 'v', speed: 1 } });
    expect(posted.filter((one) => one.cancelled).map((one) => one.id)).toEqual([2, 3]);
    // The line already being made finishes; the new reading's line is next.
    finish.shift()!();
    await settle();
    finish.shift()!();
    await settle();
    expect(posted.filter((one) => one.samples).map((one) => one.id)).toEqual([1, 4]);
  });
});
