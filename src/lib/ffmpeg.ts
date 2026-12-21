import { FFmpeg } from '@ffmpeg/ffmpeg';
import { toBlobURL, fetchFile } from '@ffmpeg/util';
import { calculateVideoBitrates, getPresetScale, getResolutionFilter, getUsefulKbps } from './calculator';
import { createEtaEstimator } from './eta';
import { CompressionConfig, EncodingStats, TrimRange } from './types';

export type FFmpegCoreType = '@ffmpeg/core-mt' | '@ffmpeg/core';

let ffmpegInstance: FFmpeg | null = null;
let loadPromise: Promise<FFmpeg> | null = null;
let isMultiThreaded = false;
const coreListeners = new Set<() => void>();

const CORE_VERSION = '0.12.10';
const MT_BASE_URL = `https://unpkg.com/@ffmpeg/core-mt@${CORE_VERSION}/dist/umd`;
const ST_BASE_URL = `https://unpkg.com/@ffmpeg/core@${CORE_VERSION}/dist/umd`;

export function isMultiThreadSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.crossOriginIsolated === true &&
    typeof SharedArrayBuffer !== 'undefined'
  );
}

export function getIsMultiThreaded(): boolean {
  return isMultiThreaded;
}

export function getDetectedCore(): FFmpegCoreType {
  if (typeof window === 'undefined') {
    return '@ffmpeg/core-mt';
  }
  if (ffmpegInstance && ffmpegInstance.loaded) {
    return isMultiThreaded ? '@ffmpeg/core-mt' : '@ffmpeg/core';
  }
  return isMultiThreadSupported() ? '@ffmpeg/core-mt' : '@ffmpeg/core';
}

export function terminateFFmpeg(): void {
  if (ffmpegInstance) {
    try {
      ffmpegInstance.terminate();
    } catch (e) {
      console.warn('Error terminating FFmpeg instance:', e);
    }
    ffmpegInstance = null;
  }
  loadPromise = null;
}

export function subscribeCoreChange(listener: () => void): () => void {
  coreListeners.add(listener);
  return () => {
    coreListeners.delete(listener);
  };
}

function notifyCoreChange() {
  coreListeners.forEach((listener) => {
    try {
      listener();
    } catch (e) {
      console.error('Error in core listener:', e);
    }
  });
}

export function parseEncodingStats(logLine: string): EncodingStats | null {
  if (!logLine || !logLine.includes('time=')) return null;

  const frameMatch = logLine.match(/frame=\s*(\d+)/);
  const fpsMatch = logLine.match(/fps=\s*([\d.]+)/);
  const timeMatch = logLine.match(/time=\s*([\d:.]+)/);
  const speedMatch = logLine.match(/speed=\s*([\d.]+x)/);
  const bitrateMatch = logLine.match(/bitrate=\s*([\d.]+kbits\/s)/);

  return {
    frame: frameMatch ? parseInt(frameMatch[1], 10) : undefined,
    fps: fpsMatch ? Math.round(parseFloat(fpsMatch[1])) : undefined,
    time: timeMatch ? timeMatch[1].split('.')[0] : undefined,
    speed: speedMatch ? speedMatch[1] : undefined,
    bitrate: bitrateMatch ? bitrateMatch[1] : undefined,
  };
}

export async function getFFmpeg(onLog?: (message: string) => void): Promise<FFmpeg> {
  if (ffmpegInstance && ffmpegInstance.loaded) {
    return ffmpegInstance;
  }

  if (loadPromise) {
    return loadPromise;
  }

  loadPromise = (async () => {
    const ffmpeg = new FFmpeg();

    // Attempt multi-threaded core when Cross-Origin Isolation and SharedArrayBuffer are available
    if (isMultiThreadSupported()) {
      try {
        if (onLog) onLog('[Wumpress] Initializing multi-threaded WebAssembly engine (core-mt)...');
        const coreURL = await toBlobURL(`${MT_BASE_URL}/ffmpeg-core.js`, 'text/javascript');
        const wasmURL = await toBlobURL(`${MT_BASE_URL}/ffmpeg-core.wasm`, 'application/wasm');
        const workerURL = await toBlobURL(`${MT_BASE_URL}/ffmpeg-core.worker.js`, 'text/javascript');

        await ffmpeg.load({
          coreURL,
          wasmURL,
          workerURL,
        });

        isMultiThreaded = true;
        ffmpegInstance = ffmpeg;
        notifyCoreChange();
        if (onLog) onLog('[Wumpress] Multi-threaded engine active (all CPU cores engaged)');
        return ffmpeg;
      } catch (mtError) {
        const errorMsg = mtError instanceof Error ? mtError.message : String(mtError);
        console.warn('Multi-threaded FFmpeg initialization failed, falling back to single-threaded:', mtError);
        if (onLog) onLog(`[Wumpress] Multi-thread init failed (${errorMsg}), switching to single-thread fallback...`);
      }
    }

    // Single-threaded fallback
    try {
      if (onLog) onLog('[Wumpress] Initializing single-threaded WebAssembly engine...');
      const coreURL = await toBlobURL(`${ST_BASE_URL}/ffmpeg-core.js`, 'text/javascript');
      const wasmURL = await toBlobURL(`${ST_BASE_URL}/ffmpeg-core.wasm`, 'application/wasm');

      await ffmpeg.load({
        coreURL,
        wasmURL,
      });

      isMultiThreaded = false;
      ffmpegInstance = ffmpeg;
      notifyCoreChange();
      if (onLog) onLog('[Wumpress] Single-threaded engine active');
      return ffmpeg;
    } catch (error) {
      console.error('Failed to load FFmpeg:', error);
      throw new Error(
        'Could not initialize video encoder. Please check your internet connection.'
      );
    } finally {
      loadPromise = null;
    }
  })();

  return loadPromise;
}

export interface VideoCompressionOptions {
  file: File;
  /** Length of the whole video. Missing when the browser can't read it. */
  durationSeconds?: number;
  videoCodec?: string | null;
  trim?: TrimRange;
  config: CompressionConfig;
  onProgress: (percent: number, stage?: string, stats?: EncodingStats) => void;
  onLog?: (line: string) => void;
}

/** Asks ffmpeg how long a video is, for formats the browser can't open. */
async function readDuration(ffmpeg: FFmpeg, inputFileName: string): Promise<number> {
  let seconds = 0;
  const onLog = ({ message }: { message: string }) => {
    const match = message.match(/Duration:\s*(\d+):(\d+):([\d.]+)/);
    if (match) seconds = Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]);
  };
  ffmpeg.on('log', onLog);
  try {
    // Exits with an error because there's no output file, after printing the details
    await ffmpeg.exec(['-hide_banner', '-i', inputFileName]);
  } finally {
    ffmpeg.off('log', onLog);
  }
  if (seconds <= 0) throw new Error("Couldn't read how long this video is, so its size can't be planned.");
  return seconds;
}

export async function compressVideoWithFFmpeg({
  file,
  durationSeconds,
  videoCodec,
  trim,
  config,
  onProgress,
  onLog,
}: VideoCompressionOptions): Promise<{ blob: Blob; fileName: string }> {
  let currentStats: EncodingStats | undefined;
  const eta = createEtaEstimator();
  let etaSeconds: number | undefined;
  let outputSeconds = 0;

  const logHandler = ({ message }: { message: string }) => {
    if (onLog) onLog(message);
    const parsed = parseEncodingStats(message);
    if (parsed) {
      currentStats = parsed;
      onProgress(-1, undefined, { ...parsed, etaSeconds });
    }
  };

  const ffmpeg = await getFFmpeg(onLog);
  ffmpeg.on('log', logHandler);

  const ext = file.name.split('.').pop() || 'mp4';
  const inputFileName = `input_${Date.now()}.${ext}`;
  const outputFileName = `output_${Date.now()}.mp4`;

  const progressHandler = ({ progress, time }: { progress: number; time: number }) => {
    let pct = Math.round(progress * 100);
    // ffmpeg measures progress against the whole input, so a trimmed clip needs its own math
    if ((trim || pct <= 0 || pct > 100) && outputSeconds > 0 && time > 0) {
      const currentSeconds = time / 1000000;
      pct = Math.min(99, Math.round((currentSeconds / outputSeconds) * 100));
    }
    pct = Math.max(1, Math.min(99, pct));
    etaSeconds = eta.update(pct / 100);
    onProgress(pct, undefined, { ...currentStats, etaSeconds });
  };

  ffmpeg.on('progress', progressHandler);

  try {
    onProgress(2, 'Loading video file...');
    const fileData = await fetchFile(file);
    await ffmpeg.writeFile(inputFileName, fileData);

    onProgress(5, 'Setting up target bitrate...');
    const inputSeconds = durationSeconds ?? (await readDuration(ffmpeg, inputFileName));
    outputSeconds = trim ? trim.end - trim.start : inputSeconds;
    const calculation = calculateVideoBitrates(
      outputSeconds,
      config.targetSizeMB,
      config.audioMode,
      config.safetyFactor,
      getUsefulKbps(file.size, inputSeconds, videoCodec)
    );

    const args: string[] = trim ? ['-ss', trim.start.toFixed(3), '-t', outputSeconds.toFixed(3)] : [];
    args.push('-i', inputFileName);

    const filter = getResolutionFilter(config.scaleMode, calculation.recommendedScale);
    if (filter) {
      args.push('-vf', filter);
    }

    args.push(
      '-c:v',
      'libx264',
      '-b:v',
      `${calculation.videoBitrateKbps}k`,
      '-maxrate',
      `${calculation.maxRateKbps}k`,
      '-bufsize',
      `${calculation.bufSizeKbps}k`,
      '-preset',
      'veryfast',
      '-pix_fmt',
      'yuv420p'
    );

    if (isMultiThreaded) {
      args.push('-threads', '2');
    }

    if (config.fpsMode === '30') {
      args.push('-r', '30');
    } else if (config.fpsMode === '60') {
      args.push('-r', '60');
    } else {
      // Prevent MP4 muxer from forcing CFR at input stream's container timebase (e.g. 90k tbr),
      // which causes massive duplicate frame generation ("More than 1000 frames duplicated")
      // and encoder deadlocks on Android screen recordings and VFR videos.
      args.push('-fps_mode:v', 'vfr');
    }

    if (config.audioMode === 'mute') {
      args.push('-an');
    } else {
      args.push('-c:a', 'aac', '-b:a', `${calculation.audioBitrateKbps}k`, '-ac', '2');
    }

    args.push('-max_muxing_queue_size', '1024');
    args.push('-movflags', '+faststart');
    args.push('-y', outputFileName);

    onProgress(8, 'Encoding video...');
    eta.reset();
    const exitCode = await ffmpeg.exec(args);

    if (exitCode !== 0) {
      throw new Error(`FFmpeg exited with error code ${exitCode}`);
    }

    onProgress(98, 'Finalizing output file...');
    const data = (await ffmpeg.readFile(outputFileName)) as Uint8Array;
    const blob = new Blob([data.buffer as ArrayBuffer], { type: 'video/mp4' });

    try {
      await ffmpeg.deleteFile(inputFileName);
      await ffmpeg.deleteFile(outputFileName);
    } catch {
      // Ignore cleanup error
    }

    onProgress(100, 'Complete');

    const cleanBaseName = file.name.substring(0, file.name.lastIndexOf('.')) || file.name;
    return {
      blob,
      fileName: `${cleanBaseName}_wumpressed.mp4`,
    };
  } finally {
    ffmpeg.off('progress', progressHandler);
    ffmpeg.off('log', logHandler);
  }
}

export interface GifCompressionOptions {
  file: File;
  config: CompressionConfig;
  /** Source dimensions, used for resolution presets when known. */
  width?: number;
  height?: number;
  onProgress: (percent: number, stage?: string) => void;
  onLog?: (line: string) => void;
}

// Presets from lightest to strongest. The search starts at the one the size ratio suggests
// and steps down until the GIF fits.
const GIF_PRESETS = [
  { scale: 1, fps: 15, colors: 128 },
  { scale: 0.8, fps: 14, colors: 96 },
  { scale: 0.65, fps: 12, colors: 64 },
  { scale: 0.5, fps: 10, colors: 48 },
  { scale: 0.4, fps: 8, colors: 32 },
];

export async function compressGifWithFFmpeg({
  file,
  config,
  width,
  height,
  onProgress,
  onLog,
}: GifCompressionOptions): Promise<{ blob: Blob; fileName: string }> {
  const ffmpeg = await getFFmpeg(onLog);
  const inputFileName = `input_${Date.now()}.gif`;
  const outputFileName = `output_${Date.now()}.gif`;
  const targetBytes = config.targetSizeMB * 1024 * 1024;
  // Native keeps the size and only trims frame rate and colours; presets cap the short side.
  const maxScale = config.scaleMode === 'native' ? 1 : getPresetScale(config.scaleMode, width, height);

  const ratio = file.size > 0 ? (targetBytes * config.safetyFactor) / file.size : 1;
  const first = ratio < 0.25 ? 3 : ratio < 0.5 ? 2 : ratio < 0.8 ? 1 : 0;

  try {
    onProgress(10, 'Loading animated GIF...');
    await ffmpeg.writeFile(inputFileName, await fetchFile(file));

    let lastSize = 0;
    for (let i = first; i < GIF_PRESETS.length; i++) {
      const preset = GIF_PRESETS[i];
      const scale = config.scaleMode === 'native' ? 1 : Math.min(preset.scale, maxScale);
      const resize = scale < 0.999 ? `scale=trunc(iw*${scale.toFixed(3)}/2)*2:-2:flags=lanczos,` : '';
      const filter = `fps=${preset.fps},${resize}split[s0][s1];[s0]palettegen=max_colors=${preset.colors}[p];[s1][p]paletteuse=dither=bayer:bayer_scale=3`;

      const args = ['-i', inputFileName, '-vf', filter, '-y', outputFileName];
      if (isMultiThreaded) args.splice(args.length - 2, 0, '-threads', '2');

      const pass = i - first;
      onProgress(Math.min(90, 20 + pass * 18), pass === 0 ? 'Encoding GIF...' : 'Over target, encoding smaller...');
      const exitCode = await ffmpeg.exec(args);
      if (exitCode !== 0) throw new Error(`FFmpeg exited with error code ${exitCode}`);

      const data = (await ffmpeg.readFile(outputFileName)) as Uint8Array;
      lastSize = data.length;
      onLog?.(
        `[Wumpress] ffmpeg GIF pass ${pass + 1}: ${Math.round(scale * 100)}% size, ${preset.fps} fps, ` +
          `${preset.colors} colours -> ${(lastSize / 1024 / 1024).toFixed(2)} MB (target ${config.targetSizeMB} MB)`
      );

      if (lastSize <= targetBytes) {
        onProgress(100, 'Complete');
        const cleanBaseName = file.name.substring(0, file.name.lastIndexOf('.')) || file.name;
        return {
          blob: new Blob([data.buffer as ArrayBuffer], { type: 'image/gif' }),
          fileName: `${cleanBaseName}_wumpressed.gif`,
        };
      }
    }

    throw new Error(
      `Couldn't get this GIF under ${config.targetSizeMB} MB (smallest was ${(lastSize / 1024 / 1024).toFixed(2)} MB). ` +
        (config.scaleMode === 'native' ? 'Try a larger target or allow resizing.' : 'Try a larger target.')
    );
  } finally {
    try {
      await ffmpeg.deleteFile(inputFileName);
      await ffmpeg.deleteFile(outputFileName);
    } catch {
      // Ignore cleanup
    }
  }
}
