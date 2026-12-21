import {
  ALL_FORMATS,
  BlobSource,
  BufferTarget,
  Conversion,
  ConversionCanceledError,
  Input,
  Mp4OutputFormat,
  Output,
  Quality,
  canEncodeAudio,
  canEncodeVideo,
  type ConversionAudioOptions,
  type ConversionVideoOptions,
  type DiscardedTrack,
} from 'mediabunny';
import { calculateVideoBitrates, getUsefulKbps } from './calculator';
import { createEtaEstimator } from './eta';
import { CompressionCanceledError, MediabunnyUnsupportedError, TargetSizeMissedError } from './engine-errors';
import { CompressionConfig, EncodingStats, ScaleMode, TrimRange } from './types';

export interface MediabunnyVideoOptions {
  file: File;
  /** Length of the whole video, used when the container doesn't say. */
  durationSeconds?: number;
  trim?: TrimRange;
  config: CompressionConfig;
  signal: AbortSignal;
  onProgress: (percent: number, stage?: string, stats?: EncodingStats) => void;
  onLog?: (line: string) => void;
}

// Hardware encoders tend to drift from the requested bitrate, so the output size is
// checked after each pass and the bitrate is scaled down for another attempt.
const MAX_ATTEMPTS = 2;
// Aim this far under the limit when correcting the bitrate after an overshoot.
const RETRY_HEADROOM = 0.95;
const MIN_VIDEO_KBPS = 64;
// Copying can only start on a key frame. When the nearest one is further than this from the
// chosen start (in seconds), re-encode instead.
const TRIM_COPY_TOLERANCE = 0.05;
const SCALE_HEIGHTS: Record<Exclude<ScaleMode, 'auto' | 'native'>, number> = {
  '480p': 480,
  '720p': 720,
  '1080p': 1080,
};

let aacEncoderRegistered = false;

/**
 * Firefox (all platforms) and every browser on desktop Linux lack a native WebCodecs AAC
 * encoder. Register Mediabunny's WASM AAC-LC encoder only when the native one is missing.
 */
async function ensureAacEncoder(bitrateKbps: number, onLog?: (line: string) => void) {
  const options = { numberOfChannels: 2, sampleRate: 48000, quality: new Quality({ bitrate: bitrateKbps * 1000 }) };
  if (await canEncodeAudio('aac', options)) return true;
  if (!aacEncoderRegistered) {
    onLog?.('[Wumpress] No native AAC encoder in this browser, loading the WASM AAC encoder...');
    const { registerAacEncoder } = await import('@mediabunny/aac-encoder');
    registerAacEncoder();
    aacEncoderRegistered = true;
  }
  return canEncodeAudio('aac', options);
}

const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);

/**
 * Output dimensions for the chosen scale mode. Presets cap the short side (so a portrait
 * 1080x1920 clip at "720p" becomes 720x1280), and never upscale.
 */
function getOutputSize(srcWidth: number, srcHeight: number, scaleMode: ScaleMode, recommendedScale: string) {
  const mode = scaleMode === 'auto' ? recommendedScale : scaleMode;
  const shortSide = Math.min(srcWidth, srcHeight);
  const target = mode in SCALE_HEIGHTS ? SCALE_HEIGHTS[mode as keyof typeof SCALE_HEIGHTS] : shortSide;
  const scale = Math.min(1, target / shortSide);
  return { width: even(srcWidth * scale), height: even(srcHeight * scale) };
}

function formatClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const hh = String(Math.floor(s / 3600)).padStart(2, '0');
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

function describeDiscarded(tracks: DiscardedTrack[]): string {
  return tracks.map((d) => `${d.track.type} track #${d.track.number}: ${d.reason}`).join(', ');
}

/** Fails the conversion over to ffmpeg if Mediabunny would drop or can't produce a track. */
function assertUsable(conversion: Conversion) {
  // A conversion can be "valid" with a track silently dropped (e.g. undecodable AC-3
  // audio). Treat any drop we did not ask for as unsupported so ffmpeg handles it.
  const unexpectedDrops = conversion.discardedTracks.filter((d) => d.reason !== 'discarded_by_user');
  const hasVideo = conversion.utilizedTracks.some((t) => t.type === 'video');
  if (!conversion.isValid || !hasVideo || unexpectedDrops.length > 0) {
    throw new MediabunnyUnsupportedError(
      `Cannot convert in this browser (${describeDiscarded(unexpectedDrops) || 'invalid conversion'})`
    );
  }
}

async function execute(conversion: Conversion, signal: AbortSignal) {
  const abort = () => void conversion.cancel();
  signal.addEventListener('abort', abort, { once: true });
  try {
    await conversion.execute();
  } catch (err) {
    if (err instanceof ConversionCanceledError || signal.aborted) throw new CompressionCanceledError();
    throw err;
  } finally {
    signal.removeEventListener('abort', abort);
  }
}

const newMp4Output = () =>
  new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });

function outputName(file: File) {
  const cleanBaseName = file.name.substring(0, file.name.lastIndexOf('.')) || file.name;
  return `${cleanBaseName}_wumpressed.mp4`;
}

export type MediabunnyResult = { blob: Blob; fileName: string };

export async function compressVideoWithMediabunny({
  file,
  durationSeconds,
  trim,
  config,
  signal,
  onProgress,
  onLog,
}: MediabunnyVideoOptions): Promise<MediabunnyResult> {
  const log = (line: string) => onLog?.(`[Wumpress] ${line}`);
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  const eta = createEtaEstimator();

  try {
    onProgress(2, 'Reading video file...');

    let formatName: string;
    try {
      formatName = (await input.getFormat()).name;
    } catch {
      throw new MediabunnyUnsupportedError('Container format not supported by WebCodecs engine');
    }

    const videoTrack = await input.getPrimaryVideoTrack();
    if (!videoTrack) throw new MediabunnyUnsupportedError('No video track found');
    const videoCodec = await videoTrack.getCodec();
    if (!(await videoTrack.canDecode())) {
      throw new MediabunnyUnsupportedError(`Browser cannot decode ${videoCodec ?? 'unknown'} video`);
    }
    const audioTrack = await input.getPrimaryAudioTrack();
    const audioCodec = audioTrack ? await audioTrack.getCodec() : null;

    // The container's own duration beats the <video> element's guess (which falls back to 10s).
    const probedDuration = await input.computeDuration();
    const duration = trim ? trim.end - trim.start : probedDuration > 0 ? probedDuration : durationSeconds;
    if (!duration) throw new MediabunnyUnsupportedError('Unknown video length');
    const keptShare = trim && probedDuration > 0 ? Math.min(1, duration / probedDuration) : 1;
    const keepAudio = config.audioMode !== 'mute' && audioTrack !== null;
    const targetBytes = config.targetSizeMB * 1024 * 1024;

    const srcWidth = await videoTrack.getDisplayWidth();
    const srcHeight = await videoTrack.getDisplayHeight();
    const presetHeight = config.scaleMode in SCALE_HEIGHTS ? SCALE_HEIGHTS[config.scaleMode as keyof typeof SCALE_HEIGHTS] : null;
    const wantsDownscale = presetHeight !== null && presetHeight < Math.min(srcWidth, srcHeight);

    // Fast path: the file (or the part being kept) already fits and is H.264 (+ AAC), and no setting asks for a
    // change, so repackage it as a fast-start MP4 without re-encoding.
    if (
      file.size * keptShare <= targetBytes &&
      config.fpsMode === 'auto' &&
      !wantsDownscale &&
      videoCodec === 'avc' &&
      (!keepAudio || audioCodec === 'aac')
    ) {
      log(
        `${trim ? 'The selected part is already' : 'Already'} under ${config.targetSizeMB} MB as ` +
          `H.264${keepAudio ? ' + AAC' : ''}, ${trim ? 'trying to copy it' : 'repackaging'} without re-encoding`
      );
      const output = newMp4Output();
      const conversion = await Conversion.init({
        input,
        output,
        tracks: 'primary',
        video: { codec: 'avc' },
        audio: keepAudio ? { codec: 'aac' } : { discard: true },
        trim,
        copy: { mode: 'forced', boundaryTolerance: trim ? TRIM_COPY_TOLERANCE : undefined },
        showWarnings: false,
      });
      try {
        assertUsable(conversion);
        conversion.onProgress = (p) => onProgress(Math.min(95, Math.round(5 + p * 90)));
        onProgress(5, 'Repackaging (no re-encode needed)...');
        await execute(conversion, signal);
        const buffer = output.target.buffer;
        if (buffer && buffer.byteLength <= targetBytes) {
          onProgress(100, 'Complete');
          return { blob: new Blob([buffer], { type: 'video/mp4' }), fileName: outputName(file) };
        }
        log('Repackaged file came out over the target, re-encoding instead');
      } catch (err) {
        if (err instanceof CompressionCanceledError) throw err;
        log(`${trim ? "Couldn't copy the selected part" : 'Repackaging failed'} (${err instanceof Error ? err.message : String(err)}), re-encoding instead`);
      }
    }

    const calculation = calculateVideoBitrates(
      duration,
      config.targetSizeMB,
      keepAudio ? config.audioMode : 'mute',
      config.safetyFactor,
      getUsefulKbps(file.size, probedDuration, videoCodec)
    );
    const { width, height } = getOutputSize(srcWidth, srcHeight, config.scaleMode, calculation.recommendedScale);
    const frameRate = config.fpsMode === '30' ? 30 : config.fpsMode === '60' ? 60 : undefined;

    log(
      `WebCodecs engine: ${formatName} (${videoCodec ?? '?'}${audioCodec ? ' + ' + audioCodec : ''}), ` +
        `${srcWidth}x${srcHeight} -> ${width}x${height}, ${duration.toFixed(2)}s${trim ? ` from ${trim.start.toFixed(2)}s` : ''}, ` +
        `video ${calculation.videoBitrateKbps}k, audio ${keepAudio ? calculation.audioBitrateKbps + 'k' : 'off'}`
    );

    let audioSampleRate: number | undefined;
    if (keepAudio) {
      if (!(await ensureAacEncoder(calculation.audioBitrateKbps, onLog))) {
        throw new MediabunnyUnsupportedError('No AAC encoder available');
      }
      const srcRate = await audioTrack.getSampleRate();
      audioSampleRate = srcRate === 44100 || srcRate === 48000 ? undefined : 48000;
    }

    const audioBytes = keepAudio ? (calculation.audioBitrateKbps * 1000 * duration) / 8 : 0;
    let videoKbps = calculation.videoBitrateKbps;
    let lastSize = 0;

    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      if (signal.aborted) throw new CompressionCanceledError();

      const videoQuality = new Quality({ bitrate: videoKbps * 1000, bitrateMode: 'constant' });
      if (!(await canEncodeVideo('avc', { width, height, quality: videoQuality, frameRate }))) {
        throw new MediabunnyUnsupportedError(`Browser cannot encode H.264 at ${width}x${height}`);
      }

      let framesEncoded = 0;
      const video: ConversionVideoOptions = {
        codec: 'avc',
        quality: videoQuality,
        width,
        height,
        fit: 'fill',
        frameRate,
        forceTranscode: true,
        // Bake rotation into the pixels so width/height above are what players show.
        allowTransformationMetadata: false,
        process: (sample) => {
          framesEncoded++;
          return sample;
        },
      };
      const audio: ConversionAudioOptions = keepAudio
        ? {
            codec: 'aac',
            quality: new Quality({ bitrate: calculation.audioBitrateKbps * 1000 }),
            numberOfChannels: 2,
            sampleRate: audioSampleRate,
          }
        : { discard: true };

      const output = newMp4Output();
      const conversion = await Conversion.init({
        input,
        output,
        tracks: 'primary',
        video,
        audio,
        trim,
        showWarnings: false,
      });
      assertUsable(conversion);

      // Each pass fills the bar from 5% to 95%; a retry starts it over with its own ETA.
      const startedAt = performance.now();
      eta.reset();
      conversion.onProgress = (p, processedTime) => {
        const elapsed = (performance.now() - startedAt) / 1000;
        const stats: EncodingStats = {
          frame: framesEncoded,
          fps: elapsed > 0 ? Math.round(framesEncoded / elapsed) : undefined,
          time: formatClock(processedTime),
          speed: elapsed > 0 ? `${(processedTime / elapsed).toFixed(2)}x` : undefined,
          etaSeconds: eta.update(p),
        };
        onProgress(Math.min(95, Math.round(5 + p * 90)), undefined, stats);
      };

      onProgress(
        5,
        attempt === 1 ? 'Encoding video with WebCodecs...' : `Over target, re-encoding at ${videoKbps}k...`,
        {}
      );
      await execute(conversion, signal);

      const buffer = output.target.buffer;
      if (!buffer) throw new Error('WebCodecs engine produced no output');
      lastSize = buffer.byteLength;
      log(
        `Attempt ${attempt}: ${(lastSize / 1024 / 1024).toFixed(2)} MB at ${videoKbps}k ` +
          `(target ${config.targetSizeMB} MB) in ${((performance.now() - startedAt) / 1000).toFixed(1)}s`
      );

      if (lastSize <= targetBytes) {
        onProgress(100, 'Complete');
        return { blob: new Blob([buffer], { type: 'video/mp4' }), fileName: outputName(file) };
      }

      // Overshot: scale the video bitrate by how far off the video portion was.
      const actualVideoBytes = Math.max(1, lastSize - audioBytes);
      const wantedVideoBytes = targetBytes * config.safetyFactor * RETRY_HEADROOM - audioBytes;
      const nextKbps = Math.floor(videoKbps * (wantedVideoBytes / actualVideoBytes));
      if (nextKbps < MIN_VIDEO_KBPS) break;
      videoKbps = nextKbps;
    }

    throw new TargetSizeMissedError(
      `WebCodecs output was ${(lastSize / 1024 / 1024).toFixed(2)} MB, over the ${config.targetSizeMB} MB target`
    );
  } finally {
    input.dispose();
  }
}
