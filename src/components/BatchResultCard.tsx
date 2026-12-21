'use client';

import { useState } from 'react';
import { motion } from 'motion/react';
import { Download, Film, Image as ImageIcon, Loader2, RefreshCw } from 'lucide-react';
import { HistoryItem } from '../lib/types';
import { formatBytes } from '../lib/calculator';
import { downloadBlob, zipFiles } from '../lib/download';
import SuccessBadge from './SuccessBadge';
import ActionButton from './ActionButton';

interface BatchResultCardProps {
  items: HistoryItem[];
  onOpen: (item: HistoryItem) => void;
  onReset: () => void;
}

/** Everything a queue of files produced, with one button to download it all. */
export default function BatchResultCard({ items, onOpen, onReset }: BatchResultCardProps) {
  const [isZipping, setIsZipping] = useState(false);
  const [zipFailed, setZipFailed] = useState(false);

  const originalBytes = items.reduce((sum, item) => sum + item.originalSizeBytes, 0);
  const outputBytes = items.reduce((sum, item) => sum + item.outputSizeBytes, 0);
  const savings = Math.max(0, Math.round(((originalBytes - outputBytes) / originalBytes) * 100));

  const handleDownloadAll = async () => {
    if (isZipping) return;
    setIsZipping(true);
    setZipFailed(false);
    try {
      downloadBlob(await zipFiles(items), 'wumpressed.zip');
    } catch (err) {
      console.error('Failed to zip files:', err);
      setZipFailed(true);
    } finally {
      setIsZipping(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.15 }}
      className="w-full bg-[#2b2d31] border border-[#383a40] rounded-2xl p-5 sm:p-7"
    >
      <div className="pb-5 border-b border-[#383a40] mb-5 space-y-2">
        <div className="flex items-center gap-2.5">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-white font-['Outfit']">
            Wumpressed {items.length} files
          </h2>
          <SuccessBadge />
        </div>
        <div className="flex items-center gap-2 text-sm sm:text-base font-semibold">
          <span className="line-through text-[#949ba4]">{formatBytes(originalBytes)}</span>
          <span className="text-[#5865f2]">{formatBytes(outputBytes)}</span>
          <span className="text-[#23a55a]">(-{savings}%)</span>
        </div>
      </div>

      <div className="max-h-[360px] overflow-y-auto space-y-2 mb-5">
        {items.map((item) => (
          <div
            key={item.id}
            className="bg-[#1e1f22] border border-[#383a40] hover:border-[#4e5058] rounded-xl flex items-center gap-3 pr-3 transition-colors"
          >
            <button
              type="button"
              onClick={() => onOpen(item)}
              title="Open result"
              className="flex-1 min-w-0 p-3 flex items-center gap-3 text-left cursor-pointer"
            >
              <span className="w-9 h-9 rounded-xl bg-[#313338] border border-[#3f4147] flex items-center justify-center shrink-0 text-[#5865f2]">
                {item.mediaType === 'video' ? <Film className="w-4.5 h-4.5" /> : <ImageIcon className="w-4.5 h-4.5" />}
              </span>
              <span className="min-w-0">
                <span className="block text-xs sm:text-sm font-bold text-white truncate font-['Outfit']">
                  {item.fileName}
                </span>
                <span className="flex items-center gap-2 text-[11px] pt-0.5">
                  <span className="font-semibold text-[#5865f2]">{formatBytes(item.outputSizeBytes)}</span>
                  <span className="text-[#23a55a] font-medium">(-{item.savingsPercentage}%)</span>
                </span>
              </span>
            </button>
            <button
              type="button"
              onClick={() => downloadBlob(item.blob, item.fileName)}
              title="Download"
              className="w-8 h-8 rounded-lg bg-[#313338] hover:bg-[#383a40] border border-[#3f4147] text-[#949ba4] hover:text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>

      <div className="flex flex-col sm:flex-row items-center gap-2.5">
        <ActionButton
          icon={isZipping ? Loader2 : Download}
          onClick={handleDownloadAll}
          className="w-full sm:flex-1"
        >
          {isZipping ? 'Zipping...' : 'Download All'}
        </ActionButton>
        <ActionButton variant="secondary" icon={RefreshCw} onClick={onReset} className="w-full sm:w-auto">
          Wumpress Another
        </ActionButton>
      </div>
      {zipFailed && (
        <p className="mt-3 text-xs text-[#f23f43]">
          Couldn&apos;t pack these files into a zip. Download them one by one instead.
        </p>
      )}
    </motion.div>
  );
}
