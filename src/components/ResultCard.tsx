'use client';

import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Clock, Download, RefreshCw } from 'lucide-react';
import { CompressionResult } from '../lib/types';
import { formatBytes, formatDuration } from '../lib/calculator';
import { fireConfetti } from '../lib/confetti';
import SuccessBadge from './SuccessBadge';
import LogViewer, { LogsToggle } from './LogViewer';
import ActionButton from './ActionButton';

interface ResultCardProps {
  result: CompressionResult;
  logs?: string[];
  /** Fire confetti on mount. Off when reopening a past result from history. */
  celebrate?: boolean;
  /** Label of the button that leaves this screen. */
  closeLabel?: string;
  onReset: () => void;
}

export default function ResultCard({ result, logs = [], celebrate = true, closeLabel = 'Wumpress Another', onReset }: ResultCardProps) {
  const [showLogs, setShowLogs] = useState(false);

  useEffect(() => {
    if (!celebrate) return;
    fireConfetti();
  }, [celebrate]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.15 }}
      className="w-full bg-[#2b2d31] border border-[#383a40] rounded-2xl p-5 sm:p-7 overflow-hidden"
    >
      {/* Sleek unified header without block boxes */}
      <div className="pb-5 border-b border-[#383a40] mb-5 space-y-2">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-white font-['Outfit']">
              Wumpressed
            </h2>
            <SuccessBadge />
          </div>

          {typeof result.timeElapsed === 'number' && (
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1e1f22] border border-[#383a40] text-xs text-[#949ba4] shrink-0">
              <Clock className="w-3.5 h-3.5 text-[#5865f2]" />
              <span>{formatDuration(result.timeElapsed)}</span>
            </div>
          )}
        </div>

        <p className="text-xs sm:text-sm text-[#949ba4] font-medium truncate max-w-full">
          {result.fileName}
        </p>

        <div className="flex items-center gap-2 text-sm sm:text-base font-semibold pt-0.5">
          <span className="line-through text-[#949ba4]">
            {formatBytes(result.originalSizeBytes)}
          </span>
          <span className="text-[#5865f2]">
            {formatBytes(result.outputSizeBytes)}
          </span>
          <span className="text-[#23a55a]">
            (-{result.savingsPercentage}%)
          </span>
        </div>
      </div>

      {/* Media Preview */}
      <div className="w-full bg-[#1e1f22] border border-[#383a40] rounded-xl overflow-hidden mb-5 flex items-center justify-center max-h-[320px]">
        {result.mediaType === 'video' && result.downloadUrl ? (
          <video
            src={result.downloadUrl}
            controls
            playsInline
            className="w-full max-h-[320px] object-contain"
          />
        ) : result.downloadUrl ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={result.downloadUrl}
            alt="Wumpressed result"
            className="max-h-[320px] w-auto object-contain"
          />
        ) : null}
      </div>

      {/* Actions */}
      <div className="flex flex-col sm:flex-row items-center gap-2.5">
        <ActionButton
          icon={Download}
          href={result.downloadUrl}
          download={result.fileName}
          className="w-full sm:flex-1"
        >
          Download
        </ActionButton>

        <ActionButton variant="secondary" icon={RefreshCw} onClick={onReset} className="w-full sm:w-auto">
          {closeLabel}
        </ActionButton>
      </div>

      {logs.length > 0 && (
        <div className="mt-4">
          <LogsToggle count={logs.length} open={showLogs} onToggle={() => setShowLogs((v) => !v)} />
          {showLogs && <LogViewer logs={logs} />}
        </div>
      )}
    </motion.div>
  );
}
