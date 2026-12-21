'use client';

import { useState } from 'react';
import { Loader2, Clock, XCircle, ArrowLeft } from 'lucide-react';
import LogViewer, { LogsToggle } from './LogViewer';
import ActionButton from './ActionButton';
import { CompressionProgress } from '../lib/types';
import { formatDuration } from '../lib/calculator';

interface ProgressCardProps {
  progress: CompressionProgress;
  logs: string[];
  onMinimize?: () => void;
  onCancel?: () => void;
}

export default function ProgressCard({
  progress,
  logs,
  onMinimize,
  onCancel,
}: ProgressCardProps) {
  const [showLogs, setShowLogs] = useState(false);
  const stats = progress.stats;

  return (
    <div className="w-full bg-[#2b2d31] border border-[#383a40] rounded-2xl p-6 sm:p-8">
      <div className="flex items-start sm:items-center justify-between gap-3 mb-5">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[#313338] border border-[#3f4147] flex items-center justify-center text-[#5865f2] shrink-0">
            <Loader2 className="w-5 h-5 text-[#5865f2] animate-spin" />
          </div>
          <div className="min-w-0">
            <h3 className="text-xl sm:text-2xl font-bold text-white font-['Outfit'] truncate">
              Wumpressing
            </h3>
            <p className="text-xs text-[#949ba4] mt-0.5 truncate">
              {progress.currentStage || 'Working...'}
            </p>
          </div>
        </div>

        <div className="text-2xl sm:text-3xl font-black text-[#5865f2] leading-none shrink-0">
          {progress.progress}%
        </div>
      </div>

      {/* Solid Discord blurple progress bar */}
      <div className="w-full h-3 bg-[#1e1f22] rounded-full overflow-hidden border border-[#383a40] mb-2">
        <div
          className="h-full bg-[#5865f2] rounded-full transition-all duration-300"
          style={{ width: `${Math.max(2, progress.progress)}%` }}
        />
      </div>

      {/* Elapsed on the left, time left on the right, like the two ends of the bar */}
      <div className="flex items-center justify-between text-xs text-[#949ba4] tabular-nums mb-4">
        <span className="flex items-center gap-1.5">
          <Clock className="w-3.5 h-3.5 text-[#5865f2]" />
          {formatDuration(progress.timeElapsed)}
        </span>
        {typeof stats?.etaSeconds === 'number' && (
          <span>
            <span className="font-bold text-white">{formatDuration(stats.etaSeconds)}</span> left
          </span>
        )}
      </div>

      {/* Simplified live frame / fps stats for users who don't expand the log */}
      {stats && (stats.frame || stats.time) && (
        <div className="p-3 rounded-xl bg-[#1e1f22] border border-[#383a40] grid grid-cols-2 sm:flex sm:items-center sm:justify-between gap-y-2.5 gap-x-4 sm:gap-2 text-xs text-[#dbdee1] mb-4">
          <div className="flex items-center gap-2">
            <span className="text-[#949ba4]">Frame:</span>
            <span className="font-bold text-white">{stats.frame ?? 'n/a'}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[#949ba4]">Speed:</span>
            <span className="font-bold text-white">{stats.fps ? `${stats.fps} fps` : 'n/a'}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[#949ba4]">Rate:</span>
            <span className="font-bold text-[#5865f2]">{stats.speed ?? 'n/a'}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[#949ba4]">Encoded:</span>
            <span className="font-bold text-white">{stats.time ?? '00:00:00'}</span>
          </div>
        </div>
      )}

      {/* Actions */}
      {(onMinimize || onCancel) && (
        <div className="flex flex-col sm:flex-row items-center gap-2.5">
          {onMinimize && (
            <ActionButton icon={ArrowLeft} onClick={onMinimize} className="w-full sm:flex-1">
              Upload More
            </ActionButton>
          )}
          {onCancel && (
            <ActionButton variant="danger" icon={XCircle} onClick={onCancel} className="w-full sm:w-auto">
              Cancel
            </ActionButton>
          )}
        </div>
      )}

      <div className="mt-4">
        <LogsToggle count={logs.length} open={showLogs} onToggle={() => setShowLogs((v) => !v)} />
        {showLogs && <LogViewer logs={logs} />}
      </div>
    </div>
  );
}
