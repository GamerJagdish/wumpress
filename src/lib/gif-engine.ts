import { CompressionCanceledError, TargetSizeMissedError } from './engine-errors';
import { compressGifWithFFmpeg, terminateFFmpeg, type GifCompressionOptions } from './ffmpeg';
import type { ScaleMode } from './types';

export type { GifCompressionOptions };

const MiB = 1024 * 1024;
// A full gifsicle pass on a large GIF can take ~20s, so the search is capped.
const MAX_PASSES = 5;
const MIN_SCALE = 0.2;
const MIN_COLORS = 32;
const PRESET_SHORT_SIDE: Partial<Record<ScaleMode, number>> = { '1080p': 1080, '720p': 720, '480p': 480 };

let activeController: AbortController | null = null;
let activeEngine: 'gifsicle' | 'ffmpeg' | null = null;

/**
 * Runs one gifsicle command. gifsicle-wasm-browser's own run() starts a worker it never
 * exposes, so the job couldn't be stopped. Instead this starts that same worker script
 * (gifsicle.tool.worker(), with its { data, command } message format, as of the pinned
 * 1.5.19) and terminates it on cancel.
 */
async function runGifsicle(input: ArrayBuffer, args: string[], signal: AbortSignal): Promise<Uint8Array<ArrayBuffer>> {
  const { default: gifsicle } = await import('gifsicle-wasm-browser');
  if (signal.aborted) throw new CompressionCanceledError();

  return new Promise((resolve, reject) => {
    const worker = new Worker(gifsicle.tool.worker());
    const finish = () => {
      signal.removeEventListener('abort', onAbort);
      worker.terminate();
    };
    const onAbort = () => {
      finish();
      reject(new CompressionCanceledError());
    };
    signal.addEventListener('abort', onAbort, { once: true });

    worker.onmessage = ({ data }) => {
      finish();
      const file = Array.isArray(data) ? data[0]?.file : undefined;
      if (!file) reject(new Error(typeof data === 'string' && data ? data : 'gifsicle produced no output'));
      else resolve(new Uint8Array(file));
    };
    worker.onerror = (event) => {
      finish();
      reject(new Error(event.message || 'gifsicle worker failed'));
    };
    worker.postMessage({
      data: [{ file: input.slice(0), name: 'in.gif' }],
      command: [`${args.join(' ')} in.gif -o /out/out.gif`],
      folder: [],
      isStrict: false,
    });
  });
}

/** Scale that brings the short side down to a resolution preset, or 1 when not needed. */
function presetScale(scaleMode: ScaleMode, width?: number, height?: number): number {
  const limit = PRESET_SHORT_SIDE[scaleMode];
  if (!limit || !width || !height) return 1;
  return Math.min(1, limit / Math.min(width, height));
}

const mb = (bytes: number) => (bytes / MiB).toFixed(2);

/**
 * Shrinks a GIF under the target with gifsicle, trying the gentlest settings first:
 * lossy compression at full size, then smaller sizes estimated from how far over the last
 * pass was, and fewer colours only when resizing isn't allowed or isn't enough. In tests,
 * resizing before cutting colours kept noticeably more quality.
 */
async function compressWithGifsicle(
  { file, config, width, height, onProgress, onLog }: GifCompressionOptions,
  signal: AbortSignal
): Promise<Blob> {
  const input = await file.arrayBuffer();
  const target = config.targetSizeMB * MiB;
  const allowResize = config.scaleMode !== 'native';
  let scale = presetScale(config.scaleMode, width, height);
  let colors: number | undefined;
  let pass = 0;

  const run = async (args: string[], stage: string) => {
    pass++;
    onProgress(Math.min(90, 10 + pass * 16), stage);
    const started = performance.now();
    const out = await runGifsicle(input, ['-O3', ...args], signal);
    onLog?.(
      `[Wumpress] gifsicle pass ${pass}: ${args.join(' ')} -> ${mb(out.length)} MB ` +
        `(target ${config.targetSizeMB} MB) in ${((performance.now() - started) / 1000).toFixed(1)}s`
    );
    return out;
  };
  const sizeArgs = () => [
    ...(scale < 0.999 ? [`--scale=${scale.toFixed(2)}`] : []),
    ...(colors ? [`--colors=${colors}`] : []),
  ];

  let out = await run([...sizeArgs(), '--lossy=60'], 'Compressing GIF');
  if (out.length <= target) {
    // Plenty of room left: see if a gentler setting still fits.
    if (out.length <= target * 0.8) {
      const gentler = await run([...sizeArgs(), '--lossy=30'], 'Trying higher quality');
      if (gentler.length <= target) out = gentler;
    }
    return new Blob([out], { type: 'image/gif' });
  }

  while (pass < MAX_PASSES) {
    if (allowResize && scale > MIN_SCALE) {
      // GIF size roughly follows pixel count, so scale by the square root of how far over we are.
      scale = Math.max(MIN_SCALE, scale * Math.sqrt(target / out.length) * 0.95);
    } else {
      colors = colors ? Math.max(MIN_COLORS, colors / 2) : 128;
    }
    const stage = colors ? `Reducing to ${colors} colours` : `Resizing to ${Math.round(scale * 100)}%`;
    out = await run([...sizeArgs(), '--lossy=80'], stage);
    if (out.length <= target) return new Blob([out], { type: 'image/gif' });
    if (colors === MIN_COLORS && (!allowResize || scale <= MIN_SCALE)) break;
  }

  throw new TargetSizeMissedError(`gifsicle output was ${mb(out.length)} MB, over the ${config.targetSizeMB} MB target`);
}

/**
 * Compresses a GIF with gifsicle (WebAssembly, ~340 KB) and falls back to ffmpeg.wasm when
 * gifsicle fails or can't reach the target. ffmpeg's ~30 MB core is only downloaded then.
 */
export async function compressGif(options: GifCompressionOptions): Promise<{ blob: Blob; fileName: string }> {
  const { file, config, width, height } = options;
  // Already under the target and no resolution preset asks for a smaller size: nothing to do.
  if (file.size <= config.targetSizeMB * MiB && presetScale(config.scaleMode, width, height) >= 0.999) {
    options.onLog?.(`[Wumpress] Already under ${config.targetSizeMB} MB, kept the original GIF`);
    options.onProgress(100, 'Already fits');
    return { blob: file, fileName: file.name };
  }

  const controller = new AbortController();
  activeController = controller;
  const baseName = options.file.name.substring(0, options.file.name.lastIndexOf('.')) || options.file.name;

  try {
    try {
      activeEngine = 'gifsicle';
      const blob = await compressWithGifsicle(options, controller.signal);
      options.onProgress(100, 'Complete');
      return { blob, fileName: `${baseName}_wumpressed.gif` };
    } catch (err) {
      if (controller.signal.aborted || err instanceof CompressionCanceledError) {
        throw new CompressionCanceledError();
      }
      const reason = err instanceof Error ? err.message : String(err);
      options.onLog?.(`[Wumpress] ${reason}. Falling back to ffmpeg.wasm...`);
    }

    if (controller.signal.aborted) throw new CompressionCanceledError();
    activeEngine = 'ffmpeg';
    options.onProgress(5, 'Loading ffmpeg.wasm engine...');
    return await compressGifWithFFmpeg(options);
  } finally {
    if (activeController === controller) {
      activeController = null;
      activeEngine = null;
    }
  }
}

/** Cancels the running GIF job, whichever engine is handling it. Returns false when none is running. */
export function cancelGifCompression(): boolean {
  if (!activeController) return false;
  activeController.abort();
  if (activeEngine === 'ffmpeg') terminateFFmpeg();
  return true;
}
