import { describe, expect, it } from 'vitest';
import {
  NATURAL_MAX_TOKENS,
  NATURAL_VOICES,
  fixPhonemes,
  isDamagedModel,
  naturalModelFiles,
  naturalVoiceDescriptors,
  normalizeForSpeech,
  phonemeLanguage,
  preferredDefaultVoice,
  sortVoices,
  splitForPhonemes,
  whyNotTheModel,
  splitForSynthesis,
  styleOffset,
  suggestVoiceAssignments,
  tokenizePhonemes,
  describeVoice,
  wordAtFraction,
} from '../index.js';

/** Natural voices for read-back (addendum 45): the catalogue and the text preparation. */
describe('natural voices', () => {
  it('offers each voice once, with an accent and a gender, and a style file for each', () => {
    expect(new Set(NATURAL_VOICES.map((voice) => voice.id)).size).toBe(NATURAL_VOICES.length);
    for (const voice of naturalVoiceDescriptors()) {
      expect(voice.providerId).toBe('natural');
      expect(voice.accent).toMatch(/British|American/);
      expect(voice.gender).not.toBe('unknown');
    }
    expect(naturalModelFiles()).toContain('voices/bm_george.bin');
    expect(naturalModelFiles()).toContain('onnx/model_quantized.onnx');
  });

  it('lists natural voices first and makes George the default where they are installed', () => {
    const system = [describeVoice({ id: 'daniel', name: 'Daniel', lang: 'en-GB' })];
    expect(preferredDefaultVoice(system)?.id).toBe('daniel');
    const both = sortVoices([...system, ...naturalVoiceDescriptors()]);
    expect(both[0]?.providerId).toBe('natural');
    expect(preferredDefaultVoice(both)?.id).toBe('bm_george');
  });

  it('casts characters from the natural voices first', () => {
    const file = { characters: [{ id: 'c1', name: 'Barbra', voice: null, archived: false }] } as never;
    const suggestions = suggestVoiceAssignments(file, [
      describeVoice({ id: 'zira', name: 'Microsoft Zira', lang: 'en-US' }),
      ...naturalVoiceDescriptors(),
    ]);
    expect(Object.keys(suggestions)).toHaveLength(1);
    for (const assignment of Object.values(suggestions)) expect(assignment.providerId).toBe('natural');
  });

  it('says numbers, money and titles the way a reader would', () => {
    expect(normalizeForSpeech('Dr. Smith paid $5.50 in 1968.')).toBe('Doctor Smith paid 5 dollars and 50 cents in 19 68.');
    expect(normalizeForSpeech('Meet at 7:05, Mr. Cooper.')).toBe('Meet at 7 oh 5, Mister Cooper.');
    expect(normalizeForSpeech('“They’re coming,” she said.')).toBe('"They\'re coming," she said.');
  });

  it('keeps punctuation apart from the words to be sounded out', () => {
    expect(splitForPhonemes('Stop it! You are ignorant.')).toEqual([
      { punctuation: false, text: 'Stop it' },
      { punctuation: true, text: '! ' },
      { punctuation: false, text: 'You are ignorant' },
      { punctuation: true, text: '.' },
    ]);
  });

  it('chooses the accent from the voice and makes the reference corrections', () => {
    expect(phonemeLanguage('bm_george')).toBe('en');
    expect(phonemeLanguage('af_heart')).toBe('en-us');
    expect(fixPhonemes('ɹæbɪt rʌn x', 'af_heart')).toBe('ɹæbɪt ɹʌn k');
    expect(fixPhonemes('nˈaɪnti', 'af_heart')).toBe('nˈaɪndi');
    expect(fixPhonemes('nˈaɪnti', 'bm_george')).toBe('nˈaɪnti');
  });

  it('numbers the symbols, drops unknown ones and stays inside the model limit', () => {
    expect(tokenizePhonemes('ab?', { a: 43, b: 44 })).toEqual([0, 43, 44, 0]);
    expect(tokenizePhonemes('a'.repeat(2000), { a: 43 })).toHaveLength(NATURAL_MAX_TOKENS);
    expect(styleOffset(2)).toBe(0);
    expect(styleOffset(12)).toBe(2560);
    expect(styleOffset(5000)).toBe(256 * 509);
  });

  it('reads long passages a few sentences at a time', () => {
    const long = Array.from({ length: 12 }, (_, n) => `This is sentence number ${n + 1} of the passage.`).join(' ');
    const pieces = splitForSynthesis(long, 120);
    expect(pieces.length).toBeGreaterThan(3);
    for (const piece of pieces) expect(piece.length).toBeLessThanOrEqual(120);
    expect(pieces.join(' ')).toBe(long);
    expect(splitForSynthesis('No full stop here')).toEqual(['No full stop here']);
    expect(splitForSynthesis('   ')).toEqual([]);
  });
});

describe('the word being spoken', () => {
  it('moves through the line with the sound', () => {
    const text = 'Stop it now';
    expect(wordAtFraction(text, 0)).toEqual({ from: 0, to: 4 });
    expect(wordAtFraction(text, 0.5)).toEqual({ from: 5, to: 7 });
    expect(wordAtFraction(text, 1)).toEqual({ from: 8, to: 11 });
    expect(wordAtFraction('   ', 0.5)).toBeNull();
  });
});

describe('natural voices everywhere (addendum 45 §8)', () => {
  it('reads a natural choice in its own voice, and anything else in the default', async () => {
    const d = await import('../index.js');
    expect(d.naturalVoiceFor({ providerId: 'natural', voiceId: 'af_heart' })).toBe('af_heart');
    expect(d.naturalVoiceFor({ providerId: 'system', voiceId: 'Daniel' })).toBe('bm_george');
    expect(d.naturalVoiceFor({ providerId: 'natural', voiceId: 'nobody' })).toBe('bm_george');
    expect(d.naturalVoiceFor(null, 'bf_emma')).toBe('bf_emma');
  });

  it('leaves voices that are not natural unchosen, and a file without any untouched', async () => {
    const d = await import('../index.js');
    const file = d.createProjectFile({ title: 'Voices', format: 'screenplay' });
    expect(d.withNaturalVoicesOnly(file)).toBe(file);
    const system = { providerId: 'system', voiceId: 'Daniel', displayName: 'Daniel', accent: null, rate: 1, pitch: 0 };
    const heart = { providerId: 'natural', voiceId: 'af_heart', displayName: 'Heart', accent: null, rate: 1, pitch: 0 };
    const mixed = {
      ...file,
      settings: { ...file.settings, narratorVoice: system },
      characters: [
        { ...(file.characters[0] ?? ({} as never)), id: 'c1', name: 'MARA', voice: heart },
        { ...(file.characters[0] ?? ({} as never)), id: 'c2', name: 'JONAH', voice: system },
      ],
    } as unknown as typeof file;
    const only = d.withNaturalVoicesOnly(mixed);
    expect(only.settings.narratorVoice).toBeNull();
    expect(only.characters.map((one) => one.voice?.voiceId ?? null)).toEqual(['af_heart', null]);
  });
});

describe('checking a downloaded model file', () => {
  const bytes = (text: string): Uint8Array => new TextEncoder().encode(text);
  /** A protobuf begins with a field tag, not with anything printable. */
  const model = Uint8Array.from([0x08, 0x07, 0x12, 0x0c, 0x70, 0x79, 0x74, 0x6f, 0x72, 0x63, 0x68]);

  it('passes a file that is the length the server promised', () => {
    expect(
      whyNotTheModel({ file: 'onnx/model_quantized.onnx', size: 11, declaredLength: 11, head: model }),
    ).toBeNull();
  });

  it('passes when the server declared no length', () => {
    expect(whyNotTheModel({ file: 'tokenizer.json', size: 2, declaredLength: null, head: bytes('{}') })).toBeNull();
    expect(whyNotTheModel({ file: 'tokenizer.json', size: 2, declaredLength: 0, head: bytes('{}') })).toBeNull();
  });

  /**
   * The failure this exists for. A filtered wifi answers 200 with its own
   * page; the old download wrote it under the model's name and the install
   * completed, so the writer met it hours later as "protobuf parsing failed"
   * — a message about neither the network nor the file.
   */
  it('refuses a web page served in place of the file', () => {
    const page = bytes('<!DOCTYPE html><html><head><title>Access blocked</title>');
    const why = whyNotTheModel({ file: 'onnx/model_quantized.onnx', size: page.length, declaredLength: page.length, head: page });
    expect(why).toMatch(/web page/);
    expect(why).toMatch(/filters addresses/);
  });

  it('refuses one that opens a tag after whitespace, as a served page often does', () => {
    const page = bytes('\n  <html>');
    expect(whyNotTheModel({ file: 'tokenizer.json', size: page.length, declaredLength: null, head: page })).toMatch(/web page/);
  });

  it('refuses a download cut short of the length the server gave', () => {
    const why = whyNotTheModel({ file: 'onnx/model_quantized.onnx', size: 4_000, declaredLength: 92_000_000, head: model });
    expect(why).toMatch(/cut short/);
    expect(why).toContain('4000');
    expect(why).toContain('92000000');
  });

  it('refuses an empty file', () => {
    expect(whyNotTheModel({ file: 'tokenizer.json', size: 0, declaredLength: 0, head: new Uint8Array() })).toMatch(/empty/);
  });

  /** Every refusal names the file, because two of them are downloaded. */
  it('always says which file it is talking about', () => {
    for (const input of [
      { file: 'voices/af_heart.bin', size: 0, declaredLength: null, head: new Uint8Array() },
      { file: 'voices/af_heart.bin', size: 10, declaredLength: 20, head: model },
      { file: 'voices/af_heart.bin', size: 6, declaredLength: 6, head: bytes('<html>') },
    ]) {
      expect(whyNotTheModel(input)).toContain('voices/af_heart.bin');
    }
  });
});

describe('telling a damaged model from an unlucky one', () => {
  it('knows the runtime’s own words for a file it cannot parse', () => {
    expect(isDamagedModel('Load model from /x/model_quantized.onnx failed:Protobuf parsing failed.')).toBe(true);
    expect(isDamagedModel('invalid model: bad graph')).toBe(true);
    expect(isDamagedModel('Unexpected token < in JSON at position 0')).toBe(true);
  });

  /**
   * The expensive mistake would be the other way: re-fetching ninety
   * megabytes every time a machine was short of memory.
   */
  it('leaves everything else alone', () => {
    expect(isDamagedModel('Cannot allocate memory')).toBe(false);
    expect(isDamagedModel('The voice could not be generated')).toBe(false);
    expect(isDamagedModel('Natural voices were stopped')).toBe(false);
    expect(isDamagedModel('')).toBe(false);
  });
});
