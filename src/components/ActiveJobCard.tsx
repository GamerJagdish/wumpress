'use client';

import { motion } from 'motion/react';
import { Loader2, Clock, XCircle, Eye } from 'lucide-react';
import { CompressionProgress } from '../lib/types';
import { formatDuration } from '../lib/calculator';
import ActionButton from './ActionButton';

interface ActiveJobCardProps {
  fileName: string;
  progress: CompressionProgress;
  onExpand: () => void;
  onCancel: () => void;
}

export default function ActiveJobCard({
  fileName,
  progress,
  onExpand,
  onCancel,
}: ActiveJobCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.15 }}
      className="w-full bg-[#2b2d31] border border-[#5865f2]/40 rounded-2xl p-4 sm:p-5 shadow-lg shadow-[#5865f2]/5"
    >
      <div className="flex items-center justify-between gap-3 mb-3">
        <div className="flex items-center gap-3 overflow-hidden">
          <div className="w-9 h-9 rounded-xl bg-[#5865f2]/15 border border-[#5865f2]/30 flex items-center justify-center text-[#5865f2] shrink-0">
            <Loader2 className="w-4.5 h-4.5 animate-spin" />
          </div>
          <div className="overflow-hidden">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-[#5865f2] uppercase tracking-wider">
                Compressing in Background
              </span>
            </div>
            <h4 className="text-sm font-bold text-white truncate max-w-[200px] sm:max-w-xs font-['Outfit']">
              {fileName}
            </h4>
          </div>
        </div>

        <span className="text-lg font-black text-[#5865f2] font-['Outfit'] shrink-0">
          {progress.progress}%
        </span>
      </div>

      {/* Progress Bar */}
      <div className="w-full h-2 bg-[#1e1f22] rounded-full overflow-hidden border border-[#383a40] mb-1.5">
        <div
          className="h-full bg-[#5865f2] rounded-full transition-all duration-300"
          style={{ width: `${Math.max(2, progress.progress)}%` }}
        />
      </div>

      {/* Elapsed on the left, time left on the right, same as the full progress card */}
      <div className="flex items-center justify-between text-[11px] text-[#949ba4] tabular-nums mb-3">
        <span className="flex items-center gap-1">
          <Clock className="w-3 h-3 text-[#5865f2]" />
          {formatDuration(progress.timeElapsed)}
        </span>
        {typeof progress.stats?.etaSeconds === 'number' && (
          <span>
            <span className="font-bold text-white">{formatDuration(progress.stats.etaSeconds)}</span> left
          </span>
        )}
      </div>

      <p className="text-xs text-[#949ba4] truncate mb-3">
        {progress.currentStage || 'Processing media...'}
      </p>

      <div className="flex flex-col sm:flex-row items-center gap-2.5">
        <ActionButton icon={Eye} onClick={onExpand} className="w-full sm:flex-1">
          View
        </ActionButton>
        <ActionButton variant="danger" icon={XCircle} onClick={onCancel} className="w-full sm:w-auto">
          Cancel
        </ActionButton>
      </div>
    </motion.div>
  );
}
