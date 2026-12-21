'use client';

import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ChevronDown, Trash2, Clock, Eye, Download, X } from 'lucide-react';
import { HistoryItem } from '../lib/types';
import { formatBytes, formatDuration } from '../lib/calculator';
import { downloadBlob } from '../lib/download';
import MediaThumb from './MediaThumb';
import SizeChange from './SizeChange';
import ActionButton from './ActionButton';

/** Files listed before "Show all" is pressed. */
const COLLAPSED_COUNT = 5;

interface HistoryListProps {
  items: HistoryItem[];
  onOpen: (item: HistoryItem) => void;
  onDelete: (id: string) => void;
  onClearAll: () => void;
}

function formatRelativeTime(timestamp: number): string {
  const seconds = Math.floor((Date.now() - timestamp) / 1000);
  if (seconds < 60) return 'Just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(timestamp).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export default function HistoryList({ items, onOpen, onDelete, onClearAll }: HistoryListProps) {
  const [preview, setPreview] = useState<{ item: HistoryItem; url: string } | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  // Whether the current press started on the backdrop, so a drag that ends outside doesn't close the preview
  const pressStartedOnBackdropRef = useRef(false);

  const handleOpenPreview = (item: HistoryItem) => {
    if (preview?.url) {
      URL.revokeObjectURL(preview.url);
    }
    const url = URL.createObjectURL(item.blob);
    setPreview({ item, url });
  };

  const handleClosePreview = () => {
    if (preview?.url) {
      URL.revokeObjectURL(preview.url);
    }
    setPreview(null);
  };

  useEffect(() => {
    return () => {
      if (preview?.url) {
        URL.revokeObjectURL(preview.url);
      }
    };
  }, [preview?.url]);

  if (items.length === 0) {
    return null;
  }

  const visibleItems = showAll ? items : items.slice(0, COLLAPSED_COUNT);
  const totalBytes = items.reduce((acc, curr) => acc + (curr.outputSizeBytes || curr.blob.size || 0), 0);

  const handleDownload = (item: HistoryItem) => downloadBlob(item.blob, item.fileName);

  return (
    <div className="w-full mt-6 space-y-3">
      {/* Header */}
      <div className="flex items-center justify-between px-1">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-bold text-white font-['Outfit']">
            Recent Compressions
          </h3>
          <span className="text-xs text-[#949ba4] font-medium">
            ({items.length} {items.length === 1 ? 'file' : 'files'}, {formatBytes(totalBytes)})
          </span>
        </div>

        {confirmClear ? (
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-[#f23f43]">Delete all?</span>
            <button
              type="button"
              onClick={() => {
                onClearAll();
                setConfirmClear(false);
              }}
              className="px-2 py-0.5 rounded bg-[#f23f43] hover:bg-[#da373c] text-white text-[11px] font-bold transition-colors cursor-pointer"
            >
              Yes
            </button>
            <button
              type="button"
              onClick={() => setConfirmClear(false)}
              className="px-2 py-0.5 rounded bg-[#313338] hover:bg-[#383a40] text-[#dbdee1] text-[11px] transition-colors cursor-pointer"
            >
              No
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmClear(true)}
            className="text-xs text-[#949ba4] hover:text-[#f23f43] transition-colors cursor-pointer flex items-center gap-1 font-medium"
          >
            <Trash2 className="w-3 h-3" />
            <span>Clear All</span>
          </button>
        )}
      </div>

      {/* History Items Cards */}
      <div className="space-y-2">
        <AnimatePresence initial={false}>
          {visibleItems.map((item) => (
            <motion.div
              key={item.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, x: -10 }}
              transition={{ duration: 0.15 }}
              role="button"
              tabIndex={0}
              title="Open result"
              onClick={() => onOpen(item)}
              onKeyDown={(e) => {
                if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                  e.preventDefault();
                  onOpen(item);
                }
              }}
              className="bg-[#2b2d31] border border-[#383a40] hover:border-[#474a52] rounded-xl p-3 sm:p-3.5 flex items-center justify-between gap-3 transition-colors group cursor-pointer"
            >
              <div className="flex items-center gap-3 overflow-hidden min-w-0">
                <MediaThumb
                  file={item.blob}
                  type={item.mediaType}
                  className="w-10 h-10 rounded-xl"
                  iconClassName="w-4.5 h-4.5"
                />

                <div className="overflow-hidden min-w-0">
                  <h4 className="text-xs sm:text-sm font-bold text-white truncate max-w-[160px] sm:max-w-xs font-['Outfit']">
                    {item.fileName}
                  </h4>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#949ba4] pt-0.5">
                    <SizeChange originalBytes={item.originalSizeBytes} outputBytes={item.outputSizeBytes} compact />
                    <span className="text-[#80848e]">
                      {formatRelativeTime(item.timestamp)}
                    </span>
                    {typeof item.timeElapsed === 'number' && (
                      <span className="inline-flex items-center gap-1 text-[#80848e]">
                        <Clock className="w-3 h-3 text-[#5865f2]" />
                        <span>{formatDuration(item.timeElapsed)}</span>
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Action Buttons (clicks here don't open the result) */}
              <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  onClick={() => handleOpenPreview(item)}
                  title="Preview"
                  className="w-8 h-8 rounded-lg bg-[#313338] hover:bg-[#383a40] text-[#949ba4] hover:text-white flex items-center justify-center transition-colors cursor-pointer border border-[#3f4147]"
                >
                  <Eye className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => handleDownload(item)}
                  title="Download"
                  className="w-8 h-8 rounded-lg bg-[#5865f2] hover:bg-[#4752c4] active:bg-[#3c45a5] text-white flex items-center justify-center transition-colors cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => onDelete(item.id)}
                  title="Delete from history"
                  className="w-8 h-8 rounded-lg bg-[#313338] hover:bg-[#392125] text-[#949ba4] hover:text-[#f23f43] flex items-center justify-center transition-colors cursor-pointer border border-[#3f4147] hover:border-[#5c2d33]"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {items.length > COLLAPSED_COUNT && (
        <button
          type="button"
          onClick={() => setShowAll((v) => !v)}
          aria-expanded={showAll}
          className="w-full py-2.5 rounded-xl text-xs font-bold text-[#949ba4] hover:text-white hover:bg-[#2b2d31] flex items-center justify-center gap-1.5 transition-colors cursor-pointer font-['Outfit']"
        >
          <ChevronDown className={`w-4 h-4 transition-transform ${showAll ? 'rotate-180' : ''}`} />
          {showAll ? 'Show less' : `Show all ${items.length} files`}
        </button>
      )}

      {/* Preview Modal */}
      <AnimatePresence>
        {preview && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs select-none"
            onMouseDown={(e) => {
              pressStartedOnBackdropRef.current = e.target === e.currentTarget;
            }}
            onClick={(e) => {
              if (pressStartedOnBackdropRef.current && e.target === e.currentTarget) handleClosePreview();
            }}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.15 }}
              className="w-full max-w-lg bg-[#2b2d31] border border-[#383a40] rounded-2xl p-5 sm:p-6 space-y-4 shadow-2xl select-text"
            >
              <div className="overflow-hidden">
                <h3 className="text-base sm:text-lg font-bold text-white truncate font-['Outfit']">
                  {preview.item.fileName}
                </h3>
                <div className="flex items-center gap-2 text-xs text-[#949ba4]">
                  <SizeChange
                    originalBytes={preview.item.originalSizeBytes}
                    outputBytes={preview.item.outputSizeBytes}
                  />
                </div>
              </div>

              {/* Media viewer */}
              <div className="w-full bg-[#1e1f22] border border-[#383a40] rounded-xl overflow-hidden max-h-[360px] flex items-center justify-center">
                {preview.item.mediaType === 'video' ? (
                  <video
                    src={preview.url}
                    controls
                    autoPlay
                    playsInline
                    className="w-full max-h-[360px] object-contain"
                  />
                ) : (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={preview.url}
                    alt={preview.item.fileName}
                    className="w-full max-h-[360px] object-contain"
                  />
                )}
              </div>

              {/* Actions */}
              <div className="flex flex-col sm:flex-row items-center gap-2.5 pt-1">
                <ActionButton icon={Download} onClick={() => handleDownload(preview.item)} className="w-full sm:flex-1">
                  Download
                </ActionButton>
                <ActionButton variant="secondary" icon={X} onClick={handleClosePreview} className="w-full sm:w-auto">
                  Close
                </ActionButton>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
