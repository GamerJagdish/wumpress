import { AudioMode, ScaleMode } from './types';

export interface BitrateCalculation {
  totalBitrateKbps: number;
  videoBitrateKbps: number;
  audioBitrateKbps: number;
  targetSizeBytes: number;
  maxRateKbps: number;
  bufSizeKbps: number;
  recommendedScale: string;
}

export function getAudioBitrateKbps(mode: AudioMode): number {
  switch (mode) {
    case 'standard':
      return 128;
    case 'voice':
      return 64;
    case 'mute':
      return 0;
    default:
      return 128;
  }
}

/**
 * The most H.264 bitrate worth spending on a file: a bit more than it already has, or twice as
 * much for newer codecs that need fewer bits. Undefined when the duration is unknown.
 */
export function getUsefulKbps(
  fileSizeBytes: number,
  durationSec?: number,
  videoCodec?: string | null
): number | undefined {
  if (!durationSec || durationSec <= 0) return undefined;
  const averageKbps = (fileSizeBytes * 8) / 1000 / durationSec;
  return Math.ceil(averageKbps * (videoCodec === 'avc' ? 1.25 : 2));
}

export function calculateVideoBitrates(
  durationSec: number,
  targetMB: number,
  audioMode: AudioMode = 'standard',
  safetyFactor = 0.94,
  usefulKbps?: number
): BitrateCalculation {
  // Enforce minimum duration of 1 second for calculation stability
  const safeDuration = Math.max(1, durationSec);
  const audioBitrateKbps = getAudioBitrateKbps(audioMode);

  // Target size in bytes and kilobits with container safety padding
  const targetSizeBytes = targetMB * 1024 * 1024;
  const targetKilobits = (targetSizeBytes * 8 * safetyFactor) / 1000;

  // Total bitrate budget across video and audio
  const totalBitrateKbps = Math.floor(targetKilobits / safeDuration);

  // Video bitrate is remaining budget after audio
  let videoBitrateKbps = totalBitrateKbps - audioBitrateKbps;

  // Minimum floor so video encoder does not fail
  if (videoBitrateKbps < 64) {
    videoBitrateKbps = 64;
  }

  // Recommend optimal scale to preserve quality when bitrate is low
  let recommendedScale = 'native';
  if (videoBitrateKbps < 500) {
    recommendedScale = '480p';
  } else if (videoBitrateKbps < 1200) {
    recommendedScale = '720p';
  } else if (videoBitrateKbps < 3500) {
    recommendedScale = '1080p';
  }

  // Filling a big budget for a short clip would only make the file larger, not better
  if (usefulKbps) {
    videoBitrateKbps = Math.max(64, Math.min(videoBitrateKbps, usefulKbps));
  }

  // Constrained VBR parameters to keep within target without buffer overflow
  const maxRateKbps = Math.floor(videoBitrateKbps * 1.2);
  const bufSizeKbps = Math.floor(videoBitrateKbps * 2.0);

  return {
    totalBitrateKbps,
    videoBitrateKbps,
    audioBitrateKbps,
    targetSizeBytes,
    maxRateKbps,
    bufSizeKbps,
    recommendedScale,
  };
}

export function formatBytes(bytes: number, decimals = 1): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`;
}

export function formatDuration(seconds: number): string {
  if (!seconds || isNaN(seconds)) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

/** Like formatDuration, but with tenths of a second: 83.42 -> "1:23.4". */
export function formatTimecode(seconds: number): string {
  const tenths = Math.max(0, Math.round(seconds * 10));
  const mins = Math.floor(tenths / 600);
  return `${mins}:${((tenths % 600) / 10).toFixed(1).padStart(4, '0')}`;
}

/** Reads "83.4", "1:23.4" or "1:02:03" as seconds. Returns null for anything else. */
export function parseTimecode(text: string): number | null {
  const trimmed = text.trim();
  if (!/^(\d+:){0,2}\d+(\.\d+)?$/.test(trimmed)) return null;
  return trimmed.split(':').reduce((total, part) => total * 60 + parseFloat(part), 0);
}

export function formatBitrate(kbps: number): string {
  if (kbps >= 1000) {
    return `${(kbps / 1000).toFixed(2)} Mbps`;
  }
  return `${Math.round(kbps)} kbps`;
}

const PRESET_SHORT_SIDE: Partial<Record<ScaleMode, number>> = { '1080p': 1080, '720p': 720, '480p': 480 };

/** Scale that brings the short side down to a resolution preset, or 1 when not needed or unknown. */
export function getPresetScale(scaleMode: ScaleMode, width?: number, height?: number): number {
  const limit = PRESET_SHORT_SIDE[scaleMode];
  if (!limit || !width || !height) return 1;
  return Math.min(1, limit / Math.min(width, height));
}

export function getResolutionFilter(
  scaleMode: ScaleMode,
  recommendedScale: string
): string | null {
  const effectiveMode = scaleMode === 'auto' ? recommendedScale : scaleMode;

  switch (effectiveMode) {
    case '480p':
      return 'scale=-2:480';
    case '720p':
      return 'scale=-2:720';
    case '1080p':
      return 'scale=-2:1080';
    case 'native':
    default:
      // Even dimensions required for H.264 (yuv420p)
      return 'scale=trunc(iw/2)*2:trunc(ih/2)*2';
  }
}
