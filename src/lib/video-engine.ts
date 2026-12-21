import { CompressionCanceledError, MediabunnyUnsupportedError, TargetSizeMissedError } from './engine-errors';
import { compressVideoWithFFmpeg, terminateFFmpeg, type VideoCompressionOptions } from './ffmpeg';
import type { MediabunnyResult } from './mediabunny-engine';
import type { WorkerRequest, WorkerResponse } from './mediabunny-worker-protocol';

export type { VideoCompressionOptions };

type ActiveEngine = 'mediabunny' | 'ffmpeg';

let activeController: AbortController | null = null;
let activeEngine: ActiveEngine | null = null;

let worker: Worker | null = null;
let workerBroken = false;
let nextJobId = 1;
// If the worker doesn't confirm a cancel in time, it is terminated instead.
const CANCEL_GRACE_MS = 2000;

function getWorker(): Worker | null {
  if (workerBroken || typeof Worker === 'undefined') return null;
  if (!worker) {
    try {
      worker = new Worker(new URL('./mediabunny.worker.ts', import.meta.url), { type: 'module' });
    } catch {
      workerBroken = true;
      return null;
    }
  }
  return worker;
}

function terminateWorker() {
  worker?.terminate();
  worker = null;
}

/** Rebuilds the engine's error classes, which lose their type crossing the worker boundary. */
function reviveError(name: string, message: string): Error {
  switch (name) {
    case 'CompressionCanceledError':
      return new CompressionCanceledError();
    case 'MediabunnyUnsupportedError':
      return new MediabunnyUnsupportedError(message);
    case 'TargetSizeMissedError':
      return new TargetSizeMissedError(message);
    default: {
      const err = new Error(message);
      err.name = name;
      return err;
    }
  }
}

class WorkerStartError extends Error {}

function runInWorker(w: Worker, options: VideoCompressionOptions, signal: AbortSignal): Promise<MediabunnyResult> {
  const id = nextJobId++;
  return new Promise((resolve, reject) => {
    let gotMessage = false;
    let cancelTimer: ReturnType<typeof setTimeout> | undefined;

    const cleanup = () => {
      w.removeEventListener('message', onMessage);
      w.removeEventListener('error', onError);
      signal.removeEventListener('abort', onAbort);
      if (cancelTimer) clearTimeout(cancelTimer);
    };
    const onMessage = ({ data: msg }: MessageEvent<WorkerResponse>) => {
      if (msg.id !== id) return;
      gotMessage = true;
      switch (msg.type) {
        case 'progress':
          options.onProgress(msg.percent, msg.stage, msg.stats);
          break;
        case 'log':
          options.onLog?.(msg.line);
          break;
        case 'done':
          cleanup();
          resolve({ blob: msg.blob, fileName: msg.fileName });
          break;
        case 'error':
          cleanup();
          reject(reviveError(msg.name, msg.message));
          break;
      }
    };
    const onError = (event: ErrorEvent) => {
      cleanup();
      terminateWorker();
      // A worker that dies before answering most likely failed to load at all.
      reject(gotMessage ? new Error(`WebCodecs worker crashed: ${event.message}`) : new WorkerStartError(event.message));
    };
    const onAbort = () => {
      w.postMessage({ type: 'cancel', id } satisfies WorkerRequest);
      cancelTimer = setTimeout(() => {
        cleanup();
        terminateWorker();
        reject(new CompressionCanceledError());
      }, CANCEL_GRACE_MS);
    };

    w.addEventListener('message', onMessage);
    w.addEventListener('error', onError);
    signal.addEventListener('abort', onAbort, { once: true });
    const { file, durationSeconds, trim, config } = options;
    w.postMessage({ type: 'start', id, file, durationSeconds, trim, config } satisfies WorkerRequest);
  });
}

async function runMediabunny(options: VideoCompressionOptions, signal: AbortSignal): Promise<MediabunnyResult> {
  const w = getWorker();
  if (w) {
    try {
      return await runInWorker(w, options, signal);
    } catch (err) {
      if (!(err instanceof WorkerStartError)) throw err;
      workerBroken = true;
      options.onLog?.('[Wumpress] Background worker failed to start, encoding on the page instead');
    }
  }
  // Same engine on the main thread, loaded on demand to keep it out of the initial bundle.
  const { compressVideoWithMediabunny } = await import('./mediabunny-engine');
  return compressVideoWithMediabunny({ ...options, signal });
}

/**
 * Compresses a video with Mediabunny (WebCodecs, usually hardware accelerated) in a
 * background worker, and falls back to ffmpeg.wasm when the browser can't handle the file
 * or the output misses the target size. The `engine` setting can force either one.
 * ffmpeg's ~30 MB core is only downloaded when ffmpeg actually runs.
 */
export async function compressVideo(
  options: VideoCompressionOptions
): Promise<{ blob: Blob; fileName: string }> {
  const controller = new AbortController();
  activeController = controller;
  const mode = options.config.engine ?? 'auto';
  const log = (line: string) => options.onLog?.(`[Wumpress] ${line}`);

  try {
    if (mode !== 'ffmpeg') {
      try {
        activeEngine = 'mediabunny';
        return await runMediabunny(options, controller.signal);
      } catch (err) {
        if (controller.signal.aborted || err instanceof CompressionCanceledError) {
          throw new CompressionCanceledError();
        }
        const reason = err instanceof Error ? err.message : String(err);
        if (mode === 'webcodecs') {
          throw new Error(`WebCodecs couldn't handle this file: ${reason}. Set the engine to Auto to use the ffmpeg fallback.`);
        }
        log(`${reason}. Falling back to ffmpeg.wasm...`);
      }
    }

    if (controller.signal.aborted) throw new CompressionCanceledError();
    activeEngine = 'ffmpeg';
    options.onProgress(2, 'Loading ffmpeg.wasm engine...', {});
    return await compressVideoWithFFmpeg(options);
  } finally {
    if (activeController === controller) {
      activeController = null;
      activeEngine = null;
    }
  }
}

/**
 * Cancels the running video job, whichever engine is handling it. Returns false when no
 * video job is running.
 */
export function cancelVideoCompression(): boolean {
  if (!activeController) return false;
  activeController.abort();
  // Only tear down ffmpeg when it is the engine doing the work, so an idle loaded core
  // isn't thrown away when a WebCodecs job is canceled.
  if (activeEngine === 'ffmpeg') terminateFFmpeg();
  return true;
}
