// Runs Mediabunny conversions off the main thread, so decoding, encoding and muxing
// never block the UI. Messages are defined in mediabunny-worker-protocol.ts.
import { compressVideoWithMediabunny } from './mediabunny-engine';
import type { WorkerRequest, WorkerResponse } from './mediabunny-worker-protocol';

const ctx = self as unknown as {
  postMessage(message: WorkerResponse): void;
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null;
};

const jobs = new Map<number, AbortController>();

ctx.onmessage = async ({ data: msg }) => {
  if (msg.type === 'cancel') {
    jobs.get(msg.id)?.abort();
    return;
  }

  const { id, file, durationSeconds, trim, config } = msg;
  const controller = new AbortController();
  jobs.set(id, controller);

  try {
    const result = await compressVideoWithMediabunny({
      file,
      durationSeconds,
      trim,
      config,
      signal: controller.signal,
      onProgress: (percent, stage, stats) => ctx.postMessage({ type: 'progress', id, percent, stage, stats }),
      onLog: (line) => ctx.postMessage({ type: 'log', id, line }),
    });
    ctx.postMessage({ type: 'done', id, ...result });
  } catch (err) {
    ctx.postMessage({
      type: 'error',
      id,
      name: err instanceof Error ? err.name : 'Error',
      message: err instanceof Error ? err.message : String(err),
    });
  } finally {
    jobs.delete(id);
  }
};
