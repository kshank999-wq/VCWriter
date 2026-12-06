import { createNaturalEngine, type NaturalEngine } from './natural-voices-engine';

/**
 * The utility process the natural voices run in (addendum 45). The main
 * process forks it with the install folder as its argument and sends one
 * message per line to speak; it answers with the samples, or the error.
 * Requests are answered in the order they arrive, one at a time.
 *
 * **A reading that is stopped takes its queue with it** (from Ken, 6
 * December: *it hangs and is buffering*). Lines asked for ahead, and lines
 * of a reading the writer has moved away from, used to be made all the same,
 * and a new reading waited behind every one of them. `cancel` drops whatever
 * has not been started; the line being made is short (a sentence) and is
 * let finish. `warm` loads the model before the first line is asked for, so
 * the first press is not spent loading it.
 */
type Request = { id: number; text: string; voice: string; speed: number } | { cancel: true } | { warm: true };

const port = process.parentPort;
const dir = process.argv[2] ?? '';
let engine: Promise<NaturalEngine> | null = null;
const pending: { id: number; text: string; voice: string; speed: number }[] = [];
let busy = false;

const load = (): Promise<NaturalEngine> => {
  engine ??= createNaturalEngine(dir);
  return engine;
};

const next = async (): Promise<void> => {
  if (busy) return;
  busy = true;
  try {
    for (let request = pending.shift(); request; request = pending.shift()) {
      try {
        const samples = await (await load()).synthesize(request.text, request.voice, request.speed);
        port.postMessage({ id: request.id, samples });
      } catch (error) {
        engine = null;
        port.postMessage({ id: request.id, error: error instanceof Error ? error.message : String(error) });
      }
    }
  } finally {
    busy = false;
  }
};

port.on('message', (event: { data: Request }) => {
  const request = event.data;
  if ('cancel' in request) {
    for (const dropped of pending.splice(0)) port.postMessage({ id: dropped.id, cancelled: true });
    return;
  }
  if ('warm' in request) {
    void load().catch(() => {
      engine = null;
    });
    return;
  }
  pending.push(request);
  void next();
});
