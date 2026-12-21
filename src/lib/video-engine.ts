import { CompressionCanceledError } from './engine-errors';
import { compressVideoWithFFmpeg, terminateFFmpeg, type VideoCompressionOptions } from './ffmpeg';

export type { VideoCompressionOptions };

type ActiveEngine = 'mediabunny' | 'ffmpeg';

let activeController: AbortController | null = null;
let activeEngine: ActiveEngine | null = null;

/**
 * Compresses a video with Mediabunny (WebCodecs, usually hardware accelerated) and falls
 * back to ffmpeg.wasm when the browser can't handle the file or the output misses the
 * target size. ffmpeg's ~30 MB core is only downloaded when that fallback actually runs.
 */
export async function compressVideo(
  options: VideoCompressionOptions
): Promise<{ blob: Blob; fileName: string }> {
  const controller = new AbortController();
  activeController = controller;
  const log = (line: string) => options.onLog?.(`[Wumpress] ${line}`);

  try {
    try {
      activeEngine = 'mediabunny';
      // Loaded on demand so Mediabunny stays out of the initial page bundle.
      const { compressVideoWithMediabunny } = await import('./mediabunny-engine');
      return await compressVideoWithMediabunny({ ...options, signal: controller.signal });
    } catch (err) {
      if (controller.signal.aborted || err instanceof CompressionCanceledError) {
        throw new CompressionCanceledError();
      }
      const reason = err instanceof Error ? err.message : String(err);
      log(`${reason}. Falling back to ffmpeg.wasm...`);
    }

    if (controller.signal.aborted) throw new CompressionCanceledError();
    activeEngine = 'ffmpeg';
    options.onProgress(2, 'Loading ffmpeg.wasm fallback engine...');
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
