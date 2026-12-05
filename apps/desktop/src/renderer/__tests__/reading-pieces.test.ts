// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readingPieces } from '../read-aloud';
import { NaturalPlayer } from '../natural-voices';

/**
 * From Ken, 5 December: *the read out loud function takes a while to get
 * going … if I switch, it'll start reading multiple things at once,
 * overlapping, stuttering*.
 */
describe('the pieces a line is read in', () => {
  it('is a sentence at a time', () => {
    expect(readingPieces('He waited. Nobody came! Why not? Then rain.')).toEqual(['He waited.', 'Nobody came!', 'Why not?', 'Then rain.']);
  });

  it('starts at the beginning of the sentence the caret is in', () => {
    const text = 'He waited. Nobody came, not even the dog.';
    expect(readingPieces(text, text.indexOf('even'))).toEqual(['Nobody came, not even the dog.']);
    expect(readingPieces(text, 3)).toEqual(['He waited.', 'Nobody came, not even the dog.']);
  });

  it('cuts a very long sentence at a comma rather than mid-word', () => {
    const long = `${'word '.repeat(40)}and then, ${'more '.repeat(40)}end.`;
    const pieces = readingPieces(long, 0, 220);
    expect(pieces.length).toBeGreaterThan(1);
    expect(pieces.every((one) => one.length <= 220)).toBe(true);
    expect(pieces.join(' ').replace(/\s+/g, ' ')).toBe(long.trim().replace(/\s+/g, ' '));
  });
});

describe('the player', () => {
  afterEach(() => {
    delete (window as unknown as { vcwriter?: unknown }).vcwriter;
    vi.unstubAllGlobals();
  });

  it('never sounds two lines at once: a line still being made when the reading moves stays silent', async () => {
    const started: string[] = [];
    let release: (() => void) | null = null;
    (window as unknown as { vcwriter: unknown }).vcwriter = {
      naturalVoices: {
        speak: ({ text }: { text: string }) =>
          new Promise((resolve) => {
            const done = () => resolve({ ok: true, data: { samples: new Float32Array([text.length]), sampleRate: 1 } });
            if (text === 'slow') release = done;
            else done();
          }),
      },
    };
    vi.stubGlobal(
      'AudioContext',
      class {
        currentTime = 0;
        state = 'running';
        destination = {};
        resume = async () => undefined;
        createBuffer(_c: number, length: number, rate: number) {
          return { duration: length / rate, copyToChannel: () => undefined, text: '' };
        }
        createBufferSource() {
          const source = {
            buffer: null as unknown,
            onended: null as (() => void) | null,
            connect: () => undefined,
            start: () => {
              started.push('sound');
              setTimeout(() => source.onended?.(), 0);
            },
            stop: () => source.onended?.(),
          };
          return source;
        }
      },
    );
    const player = new NaturalPlayer();
    const first = player.play('slow', 'v', 1);
    const second = player.play('quick', 'v', 1);
    await second;
    (release as (() => void) | null)?.();
    await first;
    expect(started).toHaveLength(1);
  });
});
