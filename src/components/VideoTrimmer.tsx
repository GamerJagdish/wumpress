'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { MediaMetadata, TrimRange } from '../lib/types';
import { formatTimecode, parseTimecode } from '../lib/calculator';
import { captureFrames } from '../lib/video-frames';

interface VideoTrimmerProps {
  media: MediaMetadata;
  /** Called with undefined when the whole video is kept. */
  onChange: (trim: TrimRange | undefined) => void;
}

const FRAME_COUNT = 10;
const FRAME_HEIGHT = 56;
/** Shortest clip that can be selected, in seconds. */
const MIN_CLIP = 1;
const KEY_STEP = 0.1;
const KEY_STEP_LARGE = 1;

type Handle = 'start' | 'end';

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

interface TimeFieldProps {
  label: string;
  value: number;
  onCommit: (seconds: number) => void;
}

function TimeField({ label, value, onCommit }: TimeFieldProps) {
  // Only holds text while the field is being edited
  const [draft, setDraft] = useState<string | null>(null);

  const commit = () => {
    const seconds = draft === null ? null : parseTimecode(draft);
    if (seconds !== null) onCommit(seconds);
    setDraft(null);
  };

  return (
    <label className="flex items-center gap-2 text-xs text-[#949ba4] font-bold font-['Outfit']">
      {label}
      <input
        type="text"
        value={draft ?? formatTimecode(value)}
        onFocus={(e) => e.target.select()}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit();
          if (e.key === 'Escape') setDraft(null);
        }}
        className="w-16 bg-[#1e1f22] border border-[#383a40] hover:border-[#4e5058] focus:border-[#5865f2] rounded-xl px-2 py-1.5 text-center text-white tabular-nums focus:outline-none transition-colors"
      />
    </label>
  );
}

export default function VideoTrimmer({ media, onChange }: VideoTrimmerProps) {
  const duration = media.durationSeconds ?? 0;
  const { start, end } = media.trim ?? { start: 0, end: duration };
  const minClip = Math.min(MIN_CLIP, duration);

  const videoRef = useRef<HTMLVideoElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef<Handle | 'playhead' | null>(null);
  const [frames, setFrames] = useState<string[]>([]);
  const [playhead, setPlayhead] = useState(start);
  const [playing, setPlaying] = useState(false);
  const [canPreview, setCanPreview] = useState(true);

  // Fill the timeline with frames from the video
  useEffect(() => {
    const controller = new AbortController();
    const times = Array.from({ length: FRAME_COUNT }, (_, i) => ((i + 0.5) / FRAME_COUNT) * duration);
    captureFrames(
      media.file,
      times,
      FRAME_HEIGHT * 2,
      (index, imageUrl) =>
        setFrames((prev) => {
          const next = index === 0 ? [] : [...prev];
          next[index] = imageUrl;
          return next;
        }),
      controller.signal
    ).catch(() => {
      // The timeline works without pictures
    });
    return () => controller.abort();
  }, [media.file, duration]);

  // Follow the video while it plays, and stop at the end of the selection
  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    const tick = () => {
      const video = videoRef.current;
      if (!video) return;
      if (video.currentTime >= end) {
        video.pause();
        video.currentTime = start;
        setPlayhead(start);
        return;
      }
      setPlayhead(video.currentTime);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, start, end]);

  const seek = useCallback((time: number) => {
    setPlayhead(time);
    if (videoRef.current) videoRef.current.currentTime = time;
  }, []);

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (!video.paused) {
      video.pause();
      return;
    }
    if (video.currentTime < start || video.currentTime >= end - 0.05) seek(start);
    video.play().catch(() => setCanPreview(false));
  };

  const moveHandle = (handle: Handle, time: number) => {
    const next =
      handle === 'start'
        ? { start: clamp(time, 0, end - minClip), end }
        : { start, end: clamp(time, start + minClip, duration) };
    onChange(next.start <= 0 && next.end >= duration ? undefined : next);
    videoRef.current?.pause();
    seek(next[handle]);
  };

  const timeAt = (clientX: number) => {
    const rect = trackRef.current!.getBoundingClientRect();
    return clamp((clientX - rect.left) / rect.width, 0, 1) * duration;
  };

  const drag = (clientX: number) => {
    const time = timeAt(clientX);
    if (draggingRef.current === 'playhead') seek(clamp(time, start, end));
    else if (draggingRef.current) moveHandle(draggingRef.current, time);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const handle = (e.target as HTMLElement).closest<HTMLElement>('[data-handle]')?.dataset.handle as Handle | undefined;
    e.currentTarget.setPointerCapture(e.pointerId);
    draggingRef.current = handle ?? 'playhead';
    if (!handle) drag(e.clientX);
  };

  const handleKeyDown = (handle: Handle) => (e: React.KeyboardEvent) => {
    const direction = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    if (!direction) return;
    e.preventDefault();
    moveHandle(handle, (handle === 'start' ? start : end) + direction * (e.shiftKey ? KEY_STEP_LARGE : KEY_STEP));
  };

  const percent = (time: number) => `${(time / duration) * 100}%`;

  const renderHandle = (handle: Handle) => (
    <div
      data-handle={handle}
      role="slider"
      tabIndex={0}
      aria-label={handle === 'start' ? 'Start of clip' : 'End of clip'}
      aria-valuemin={0}
      aria-valuemax={duration}
      aria-valuenow={handle === 'start' ? start : end}
      aria-valuetext={formatTimecode(handle === 'start' ? start : end)}
      onKeyDown={handleKeyDown(handle)}
      className={`absolute inset-y-0 w-4 bg-[#5865f2] hover:bg-[#4752c4] flex items-center justify-center cursor-ew-resize focus:outline-none focus-visible:ring-2 focus-visible:ring-white ${
        handle === 'start' ? 'rounded-l-xl' : 'rounded-r-xl -translate-x-full'
      }`}
      style={{ left: percent(handle === 'start' ? start : end) }}
    >
      <span className="w-0.5 h-5 rounded-full bg-white" />
    </div>
  );

  return (
    <div className="space-y-3">
      {canPreview ? (
        <button
          type="button"
          onClick={togglePlay}
          title={playing ? 'Pause' : 'Play the selected part'}
          className="group relative w-full bg-[#1e1f22] border border-[#383a40] rounded-xl overflow-hidden flex items-center justify-center cursor-pointer"
        >
          <video
            ref={videoRef}
            src={media.previewUrl}
            playsInline
            preload="auto"
            onLoadedMetadata={() => seek(start)}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onError={() => setCanPreview(false)}
            className="w-full h-[200px] sm:h-[280px] object-contain"
          />
          <span
            className={`absolute w-14 h-14 rounded-full bg-black/60 text-white flex items-center justify-center transition-opacity ${
              playing ? 'opacity-0 group-hover:opacity-100' : ''
            }`}
          >
            {playing ? <Pause className="w-6 h-6 fill-current" /> : <Play className="w-6 h-6 fill-current ml-0.5" />}
          </span>
        </button>
      ) : (
        <p className="text-xs text-[#949ba4]">
          Your browser can&apos;t preview this video, but you can still trim it.
        </p>
      )}

      {/* Timeline */}
      <div
        ref={trackRef}
        onPointerDown={handlePointerDown}
        onPointerMove={(e) => draggingRef.current && drag(e.clientX)}
        onPointerUp={() => (draggingRef.current = null)}
        onPointerCancel={() => (draggingRef.current = null)}
        className="relative h-14 rounded-xl bg-[#1e1f22] cursor-pointer touch-none select-none"
      >
        <div className="absolute inset-0 rounded-xl overflow-hidden flex">
          {Array.from({ length: FRAME_COUNT }, (_, i) => (
            <div
              key={i}
              className="flex-1 bg-cover bg-center"
              style={frames[i] ? { backgroundImage: `url(${frames[i]})` } : undefined}
            />
          ))}
        </div>

        {/* Dim the parts that will be cut */}
        {start > 0 && (
          <div
            className="absolute inset-y-0 left-0 bg-[#1e1f22]/80 rounded-l-xl"
            style={{ width: `calc(${percent(start)} + 0.5rem)` }}
          />
        )}
        {end < duration && (
          <div
            className="absolute inset-y-0 right-0 bg-[#1e1f22]/80 rounded-r-xl"
            style={{ width: `calc(${percent(duration - end)} + 0.5rem)` }}
          />
        )}

        <div
          className="absolute inset-y-0 border-y-2 border-[#5865f2] rounded-xl pointer-events-none"
          style={{ left: percent(start), width: percent(end - start) }}
        />
        {playhead > start && playhead < end && (
          <div
            className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-white pointer-events-none"
            style={{ left: percent(playhead) }}
          />
        )}
        {renderHandle('start')}
        {renderHandle('end')}
      </div>

      <div className="flex items-center justify-between gap-2">
        <TimeField label="Start" value={start} onCommit={(seconds) => moveHandle('start', seconds)} />
        {media.trim ? (
          <button
            type="button"
            onClick={() => {
              onChange(undefined);
              seek(0);
            }}
            title="Keep the whole video"
            className="text-xs text-[#949ba4] hover:text-white flex items-center gap-1.5 transition-colors cursor-pointer tabular-nums"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
        ) : (
          <span className="text-xs text-[#80848e] text-center">Drag the ends to trim</span>
        )}
        <TimeField label="End" value={end} onCommit={(seconds) => moveHandle('end', seconds)} />
      </div>
    </div>
  );
}
