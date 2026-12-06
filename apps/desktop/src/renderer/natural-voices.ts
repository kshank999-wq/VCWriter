import { useCallback, useEffect, useState } from 'react';

/**
 * Natural voices in the renderer (addendum 45): whether they are installed,
 * installing them with progress, and playing what the main process
 * generates. The bridge is absent in the browser preview, where nothing is
 * read aloud: VC Writer reads only in its natural voices (§8).
 */

/** Said when the voices are installed or removed, so every module's controls agree at once. */
const CHANGED = 'vcw-natural-voices-changed';
interface Clip {
  samples: Float32Array;
  sampleRate: number;
}

interface NaturalBridge {
  status(): Promise<{ ok: boolean; data?: { installed: boolean; installing: boolean }; error?: string }>;
  install(onProgress: (progress: { fraction: number; file: string }) => void): Promise<{
    ok: boolean;
    data?: { installed: boolean; installing: boolean };
    error?: string;
  }>;
  remove(): Promise<{ ok: boolean; data?: { installed: boolean; installing: boolean }; error?: string }>;
  speak(input: { text: string; voice: string; speed: number }): Promise<{ ok: boolean; data?: Clip; error?: string }>;
  onProgress?(listener: (progress: { fraction: number; file: string }) => void): () => void;
  onChanged?(listener: () => void): () => void;
  cancel?(): Promise<unknown>;
  warm?(): Promise<unknown>;
  claim?(): Promise<unknown>;
  onClaimed?(listener: () => void): () => void;
}

export const naturalBridge = (): NaturalBridge | undefined =>
  (window as unknown as { vcwriter?: { naturalVoices?: NaturalBridge } }).vcwriter?.naturalVoices;

export interface NaturalVoicesState {
  /** This build can run natural voices at all (the desktop app, not the preview). */
  available: boolean;
  installed: boolean;
  /** 0–1 while downloading, null otherwise. */
  progress: number | null;
  /** Still asking whether they are installed (the first answer has not come back). */
  checking: boolean;
  error: string | null;
  install(): Promise<void>;
  remove(): Promise<void>;
}

export function useNaturalVoices(): NaturalVoicesState {
  const bridge = naturalBridge();
  const [installed, setInstalled] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    const check = () =>
      void bridge?.status().then((result) => {
        if (!live) return;
        if (result.ok && result.data) setInstalled(result.data.installed);
        setChecking(false);
      }).catch(() => live && setChecking(false));
    check();
    window.addEventListener(CHANGED, check);
    // The download VC Writer starts by itself (addendum 45 §11): every
    // control that offers the voices shows how far it has got, and wakes when
    // they arrive.
    const offProgress = bridge?.onProgress?.((step) => live && setProgress(step.fraction < 1 ? step.fraction : null));
    const offChanged = bridge?.onChanged?.(() => {
      if (live) setProgress(null);
      check();
    });
    return () => {
      live = false;
      window.removeEventListener(CHANGED, check);
      offProgress?.();
      offChanged?.();
    };
  }, [bridge]);

  const install = useCallback(async () => {
    if (!bridge) return;
    setError(null);
    setProgress(0);
    const result = await bridge.install((step) => setProgress(step.fraction));
    setProgress(null);
    if (result.ok && result.data) setInstalled(result.data.installed);
    else setError(result.error ?? 'The voices could not be downloaded.');
    window.dispatchEvent(new Event(CHANGED));
  }, [bridge]);

  const remove = useCallback(async () => {
    if (!bridge) return;
    const result = await bridge.remove();
    if (result.ok && result.data) setInstalled(result.data.installed);
    window.dispatchEvent(new Event(CHANGED));
  }, [bridge]);

  return { available: Boolean(bridge), installed, progress, checking: Boolean(bridge) && checking, error, install, remove };
}

/**
 * Plays natural-voice lines one after another. Lines are generated ahead —
 * `prepare` the next while this one plays — so a scene reads without a pause
 * between speakers once it has started.
 */
export class NaturalPlayer {
  private context: AudioContext | null = null;
  private source: AudioBufferSourceNode | null = null;
  private clips = new Map<string, Promise<Clip>>();
  /**
   * Which play is the live one. Each play takes the next number and stop
   * moves it on, so a line still being generated when the reading moved
   * somewhere else finds it is no longer wanted and stays silent (from Ken,
   * 5 December: *if I switch, it'll start reading multiple things at once,
   * overlapping, stuttering*). A shared stopped flag could not do this: the
   * new play cleared it before the old one looked.
   */
  private ticket = 0;

  private key(text: string, voice: string, speed: number): string {
    return `${voice}|${speed.toFixed(2)}|${text}`;
  }

  /** Start generating a line, if it is not already on its way. */
  prepare(text: string, voice: string, speed: number): Promise<Clip> {
    const key = this.key(text, voice, speed);
    let clip = this.clips.get(key);
    if (!clip) {
      const bridge = naturalBridge();
      clip = bridge
        ? bridge.speak({ text, voice, speed }).then((result) => {
            if (!result.ok || !result.data) throw new Error(result.error ?? 'The voice could not be generated');
            return result.data;
          })
        : Promise.reject(new Error('Natural voices are not available here'));
      // A failed line is tried again next time rather than remembered as failed.
      clip.catch(() => this.clips.delete(key));
      this.clips.set(key, clip);
      // Keep the last few dozen lines: enough to replay a scene, not a whole book.
      if (this.clips.size > 40) this.clips.delete(this.clips.keys().next().value as string);
    }
    return clip;
  }

  /**
   * Speak one line. `onProgress` hears how far through it is (0–1) about
   * twenty times a second, for the word highlight.
   */
  async play(text: string, voice: string, speed: number, onProgress?: (fraction: number) => void): Promise<void> {
    const mine = ++this.ticket;
    this.silence();
    const clip = await this.prepare(text, voice, speed);
    if (mine !== this.ticket) return;
    this.context ??= new AudioContext();
    if (this.context.state === 'suspended') await this.context.resume();
    if (mine !== this.ticket) return;
    // Never two at once, whatever else happened in between.
    this.silence();
    const buffer = this.context.createBuffer(1, clip.samples.length, clip.sampleRate);
    buffer.copyToChannel(new Float32Array(clip.samples), 0);
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.connect(this.context.destination);
    this.source = source;
    const started = this.context.currentTime;
    await new Promise<void>((resolve) => {
      const timer = window.setInterval(() => {
        if (!this.context) return;
        onProgress?.(Math.min((this.context.currentTime - started) / buffer.duration, 1));
      }, 50);
      source.onended = () => {
        window.clearInterval(timer);
        resolve();
      };
      source.start();
    });
    if (this.source === source) this.source = null;
  }

  /**
   * Stop speaking, and drop the lines asked for ahead: a reading that has
   * stopped must not leave the next one waiting behind its queue.
   */
  stop(): void {
    this.ticket += 1;
    this.silence();
    void naturalBridge()?.cancel?.().catch(() => undefined);
  }

  /** Whatever is sounding, ended now. */
  private silence(): void {
    const sounding = this.source;
    this.source = null;
    if (!sounding) return;
    try {
      sounding.stop();
    } catch {
      // Already finished.
    }
  }
}

/**
 * **One voice at a time** (from Ken, 6 December: *when I switch to the next
 * paragraph, it starts reading both paragraphs over each other … there's no
 * way to stop it*). The page, the beat window, Read back and the Document
 * each had a player of their own, and nothing stopped one when another
 * started, so two readings ran at once and each Stop reached only its own.
 *
 * Now there is one player per window, and one reader holds it. A reader that
 * starts `claims` the voice: whoever held it is stopped (its loop ends and
 * its button goes back to Play), and every other window is told to stop too.
 */
let shared: NaturalPlayer | null = null;
let holder: (() => void) | null = null;
let listening = false;

export const sharedPlayer = (): NaturalPlayer => {
  shared ??= new NaturalPlayer();
  if (!listening) {
    listening = true;
    naturalBridge()?.onClaimed?.(() => {
      const stopped = holder;
      holder = null;
      stopped?.();
      shared?.stop();
    });
  }
  return shared;
};

/**
 * Take the voice for a reading. `onLost` is how the reader is stopped when
 * someone else takes it. Returns the release, for when the reading ends.
 */
export const claimVoice = (onLost: () => void): (() => void) => {
  const player = sharedPlayer();
  if (holder && holder !== onLost) {
    const stopped = holder;
    holder = null;
    stopped();
  }
  player.stop();
  holder = onLost;
  void naturalBridge()?.claim?.().catch(() => undefined);
  return () => {
    if (holder === onLost) holder = null;
  };
};

/** Load the voice model ahead of the first line read. */
export const warmVoices = (): void => {
  void naturalBridge()?.warm?.().catch(() => undefined);
};

/** For the tests: a fresh player and nobody holding the voice. */
export const forgetSharedPlayer = (): void => {
  shared?.stop();
  shared = null;
  holder = null;
  listening = false;
};
