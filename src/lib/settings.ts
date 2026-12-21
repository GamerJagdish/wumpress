import { CompressionConfig } from './types';

const STORAGE_KEY = 'wumpress_settings';

const DEFAULT_CONFIG: CompressionConfig = {
  targetSizeMB: 20,
  safetyFactor: 0.94,
  audioMode: 'standard',
  scaleMode: 'auto',
  fpsMode: 'auto',
  imageFormat: 'auto',
  engine: 'auto',
};

const CHOICES = {
  audioMode: ['standard', 'voice', 'mute'],
  scaleMode: ['auto', 'native', '1080p', '720p', '480p'],
  fpsMode: ['auto', '30', '60'],
  imageFormat: ['auto', 'webp', 'jpeg', 'png'],
  engine: ['auto', 'webcodecs', 'ffmpeg'],
} satisfies Partial<Record<keyof CompressionConfig, string[]>>;

/** The settings used last time. Anything missing or no longer valid uses the default. */
export function loadConfig(): CompressionConfig {
  if (typeof window === 'undefined') return DEFAULT_CONFIG;
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
    const config: CompressionConfig = { ...DEFAULT_CONFIG };
    if (Number.isFinite(saved.targetSizeMB) && saved.targetSizeMB > 0) config.targetSizeMB = saved.targetSizeMB;
    for (const [key, allowed] of Object.entries(CHOICES)) {
      if (allowed.includes(saved[key])) Object.assign(config, { [key]: saved[key] });
    }
    return config;
  } catch {
    return DEFAULT_CONFIG;
  }
}

export function saveConfig(config: CompressionConfig): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Storage can be full or blocked; the settings then only last until the page closes
  }
}
