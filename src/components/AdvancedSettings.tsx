'use client';

import { motion } from 'motion/react';
import { CompressionConfig, EngineMode, FpsMode, MediaType } from '../lib/types';

interface AdvancedSettingsProps {
  config: CompressionConfig;
  onChange: (updated: Partial<CompressionConfig>) => void;
  mediaType?: MediaType;
  mediaTypes?: MediaType[];
  disabled?: boolean;
}

export default function AdvancedSettings({
  config,
  onChange,
  mediaType,
  mediaTypes,
  disabled = false,
}: AdvancedSettingsProps) {
  const types =
    mediaTypes && mediaTypes.length > 0
      ? new Set(mediaTypes)
      : new Set([mediaType || 'video']);

  const hasImage = types.has('image');
  const hasVideo = types.has('video');
  const hasGif = types.has('gif');

  const selectedFormat = config.imageFormat === 'auto' ? 'webp' : config.imageFormat;
  const isAutoActive = config.imageFormat === 'auto' || config.imageFormat === 'webp';

  // If only images in batch
  if (hasImage && !hasVideo && !hasGif) {
    return (
      <div className="w-full bg-[#2b2d31] border border-[#383a40] rounded-2xl p-4 sm:p-5">
        <label className="text-xs uppercase tracking-wider text-[#949ba4] font-bold font-['Outfit'] block mb-2.5">
          Image Format
        </label>
        <div className="grid grid-cols-3 gap-2">
          {/* WebP */}
          <motion.button
            type="button"
            disabled={disabled}
            onClick={() => onChange({ imageFormat: 'webp' })}
            whileTap={disabled ? {} : { scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 500, damping: 30 }}
            className={`py-2 px-3 rounded-xl border text-xs font-bold transition-colors select-none font-['Outfit'] ${
              selectedFormat === 'webp'
                ? 'border-[#5865f2] bg-[#5865f2] text-white'
                : 'border-[#383a40] bg-[#313338] text-[#dbdee1] hover:border-[#4e5058]'
            }`}
          >
            {isAutoActive ? 'WebP (Auto)' : 'WebP'}
          </motion.button>

          {/* JPEG */}
          <motion.button
            type="button"
            disabled={disabled}
            onClick={() => onChange({ imageFormat: 'jpeg' })}
            whileTap={disabled ? {} : { scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 500, damping: 30 }}
            className={`py-2 px-3 rounded-xl border text-xs font-bold transition-colors select-none font-['Outfit'] ${
              selectedFormat === 'jpeg'
                ? 'border-[#5865f2] bg-[#5865f2] text-white'
                : 'border-[#383a40] bg-[#313338] text-[#dbdee1] hover:border-[#4e5058]'
            }`}
          >
            JPEG
          </motion.button>

          {/* PNG */}
          <motion.button
            type="button"
            disabled={disabled}
            onClick={() => onChange({ imageFormat: 'png' })}
            whileTap={disabled ? {} : { scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 500, damping: 30 }}
            className={`py-2 px-3 rounded-xl border text-xs font-bold transition-colors select-none font-['Outfit'] ${
              selectedFormat === 'png'
                ? 'border-[#5865f2] bg-[#5865f2] text-white'
                : 'border-[#383a40] bg-[#313338] text-[#dbdee1] hover:border-[#4e5058]'
            }`}
          >
            PNG
          </motion.button>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full bg-[#2b2d31] border border-[#383a40] rounded-2xl p-4 sm:p-5 space-y-4">
      <label className="text-xs uppercase tracking-wider text-[#949ba4] font-bold font-['Outfit'] block">
        {hasVideo ? 'Audio, Resolution, Framerate & Engine' : hasGif ? 'Resolution' : 'Advanced Settings'}
      </label>

      {/* Audio Profile for Video */}
      {hasVideo && (
        <div>
          <span className="text-xs text-[#949ba4] font-bold block mb-2 font-['Outfit']">
            Audio
          </span>
          <div className="grid grid-cols-3 gap-2">
            <motion.button
              type="button"
              disabled={disabled}
              onClick={() => onChange({ audioMode: 'standard' })}
              whileTap={disabled ? {} : { scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 500, damping: 30 }}
              className={`flex flex-col items-center justify-center p-2.5 rounded-xl border text-xs font-bold transition-colors select-none font-['Outfit'] ${
                config.audioMode === 'standard'
                  ? 'border-[#5865f2] bg-[#5865f2] text-white'
                  : 'border-[#383a40] bg-[#313338] text-[#dbdee1] hover:border-[#4e5058]'
              }`}
            >
              <span>Standard</span>
              <span className="text-[10px] opacity-75 font-normal mt-0.5">128 kbps</span>
            </motion.button>

            <motion.button
              type="button"
              disabled={disabled}
              onClick={() => onChange({ audioMode: 'voice' })}
              whileTap={disabled ? {} : { scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 500, damping: 30 }}
              className={`flex flex-col items-center justify-center p-2.5 rounded-xl border text-xs font-bold transition-colors select-none font-['Outfit'] ${
                config.audioMode === 'voice'
                  ? 'border-[#5865f2] bg-[#5865f2] text-white'
                  : 'border-[#383a40] bg-[#313338] text-[#dbdee1] hover:border-[#4e5058]'
              }`}
            >
              <span>Voice Only</span>
              <span className="text-[10px] opacity-75 font-normal mt-0.5">64 kbps</span>
            </motion.button>

            <motion.button
              type="button"
              disabled={disabled}
              onClick={() => onChange({ audioMode: 'mute' })}
              whileTap={disabled ? {} : { scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 500, damping: 30 }}
              className={`flex flex-col items-center justify-center p-2.5 rounded-xl border text-xs font-bold transition-colors select-none font-['Outfit'] ${
                config.audioMode === 'mute'
                  ? 'border-[#5865f2] bg-[#5865f2] text-white'
                  : 'border-[#383a40] bg-[#313338] text-[#dbdee1] hover:border-[#4e5058]'
              }`}
            >
              <span>Mute</span>
              <span className="text-[10px] opacity-75 font-normal mt-0.5">0 kbps</span>
            </motion.button>
          </div>
        </div>
      )}

      {/* Resolution Scaling for Video or GIF */}
      {(hasVideo || hasGif) && (
        <div>
          <span className="text-xs text-[#949ba4] font-bold block mb-2 font-['Outfit']">
            Resolution
          </span>
          <div className="grid grid-cols-4 gap-2">
            {(['auto', 'native', '720p', '480p'] as const).map((mode) => {
              const isSelected = config.scaleMode === mode;
              return (
                <motion.button
                  key={mode}
                  type="button"
                  disabled={disabled}
                  onClick={() => onChange({ scaleMode: mode })}
                  whileTap={disabled ? {} : { scale: 0.96 }}
                  transition={{ type: 'spring', stiffness: 500, damping: 30 }}
                  className={`py-2 px-2 text-center rounded-xl border text-xs uppercase font-bold transition-colors select-none font-['Outfit'] ${
                    isSelected
                      ? 'border-[#5865f2] bg-[#5865f2] text-white'
                      : 'border-[#383a40] bg-[#313338] text-[#dbdee1] hover:border-[#4e5058]'
                  }`}
                >
                  {mode}
                </motion.button>
              );
            })}
          </div>
        </div>
      )}

      {/* Frame Rate for Video */}
      {hasVideo && (
        <div>
          <span className="text-xs text-[#949ba4] font-bold block mb-2 font-['Outfit']">
            Frame Rate
          </span>
          <div className="grid grid-cols-3 gap-2">
            {[
              { mode: 'auto', label: 'Auto (VFR)', desc: 'Preserve timing' },
              { mode: '60', label: '60 FPS', desc: 'Smooth CFR' },
              { mode: '30', label: '30 FPS', desc: 'Smaller file' },
            ].map(({ mode, label, desc }) => {
              const isSelected = config.fpsMode === mode;
              return (
                <motion.button
                  key={mode}
                  type="button"
                  disabled={disabled}
                  onClick={() => onChange({ fpsMode: mode as FpsMode })}
                  whileTap={disabled ? {} : { scale: 0.96 }}
                  transition={{ type: 'spring', stiffness: 500, damping: 30 }}
                  className={`flex flex-col items-center justify-center p-2.5 rounded-xl border text-xs font-bold transition-colors select-none font-['Outfit'] ${
                    isSelected
                      ? 'border-[#5865f2] bg-[#5865f2] text-white'
                      : 'border-[#383a40] bg-[#313338] text-[#dbdee1] hover:border-[#4e5058]'
                  }`}
                >
                  <span>{label}</span>
                  <span className="text-[10px] opacity-75 font-normal mt-0.5">{desc}</span>
                </motion.button>
              );
            })}
          </div>
        </div>
      )}

      {/* Video engine */}
      {hasVideo && (
        <div>
          <span className="text-xs text-[#949ba4] font-bold block mb-2 font-['Outfit']">
            Engine
          </span>
          <div className="grid grid-cols-3 gap-2">
            {[
              { mode: 'auto', label: 'Auto', desc: 'Fastest, with fallback' },
              { mode: 'webcodecs', label: 'WebCodecs', desc: 'No fallback' },
              { mode: 'ffmpeg', label: 'FFmpeg', desc: 'Slower, any format' },
            ].map(({ mode, label, desc }) => {
              const isSelected = (config.engine ?? 'auto') === mode;
              return (
                <motion.button
                  key={mode}
                  type="button"
                  disabled={disabled}
                  onClick={() => onChange({ engine: mode as EngineMode })}
                  whileTap={disabled ? {} : { scale: 0.96 }}
                  transition={{ type: 'spring', stiffness: 500, damping: 30 }}
                  className={`flex flex-col items-center justify-center p-2.5 rounded-xl border text-xs font-bold transition-colors select-none font-['Outfit'] ${
                    isSelected
                      ? 'border-[#5865f2] bg-[#5865f2] text-white'
                      : 'border-[#383a40] bg-[#313338] text-[#dbdee1] hover:border-[#4e5058]'
                  }`}
                >
                  <span>{label}</span>
                  <span className="text-[10px] opacity-75 font-normal mt-0.5">{desc}</span>
                </motion.button>
              );
            })}
          </div>
        </div>
      )}

      {/* Image Format if mixed batch includes images */}
      {hasImage && (
        <div className="pt-2 border-t border-[#383a40]">
          <span className="text-xs text-[#949ba4] font-bold block mb-2 font-['Outfit']">
            Image Format (for images in bulk)
          </span>
          <div className="grid grid-cols-3 gap-2">
            <motion.button
              type="button"
              disabled={disabled}
              onClick={() => onChange({ imageFormat: 'webp' })}
              whileTap={disabled ? {} : { scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 500, damping: 30 }}
              className={`py-2 px-3 rounded-xl border text-xs font-bold transition-colors select-none font-['Outfit'] ${
                selectedFormat === 'webp'
                  ? 'border-[#5865f2] bg-[#5865f2] text-white'
                  : 'border-[#383a40] bg-[#313338] text-[#dbdee1] hover:border-[#4e5058]'
              }`}
            >
              {isAutoActive ? 'WebP (Auto)' : 'WebP'}
            </motion.button>

            <motion.button
              type="button"
              disabled={disabled}
              onClick={() => onChange({ imageFormat: 'jpeg' })}
              whileTap={disabled ? {} : { scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 500, damping: 30 }}
              className={`py-2 px-3 rounded-xl border text-xs font-bold transition-colors select-none font-['Outfit'] ${
                selectedFormat === 'jpeg'
                  ? 'border-[#5865f2] bg-[#5865f2] text-white'
                  : 'border-[#383a40] bg-[#313338] text-[#dbdee1] hover:border-[#4e5058]'
              }`}
            >
              JPEG
            </motion.button>

            <motion.button
              type="button"
              disabled={disabled}
              onClick={() => onChange({ imageFormat: 'png' })}
              whileTap={disabled ? {} : { scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 500, damping: 30 }}
              className={`py-2 px-3 rounded-xl border text-xs font-bold transition-colors select-none font-['Outfit'] ${
                selectedFormat === 'png'
                  ? 'border-[#5865f2] bg-[#5865f2] text-white'
                  : 'border-[#383a40] bg-[#313338] text-[#dbdee1] hover:border-[#4e5058]'
              }`}
            >
              PNG
            </motion.button>
          </div>
        </div>
      )}
    </div>
  );
}
