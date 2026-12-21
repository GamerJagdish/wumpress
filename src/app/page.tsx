'use client';

import { useState, useEffect, useRef, useSyncExternalStore, useCallback } from 'react';
import { motion, AnimatePresence, Reorder, useDragControls } from 'motion/react';
import {
  Film,
  Image as ImageIcon,
  RotateCcw,
  X,
  Layers,
  Pencil,
  Check,
  GripVertical,
  Scissors,
} from 'lucide-react';

import Header from '@/components/Header';
import Dropzone from '@/components/Dropzone';
import TargetSelector from '@/components/TargetSelector';
import AdvancedSettings from '@/components/AdvancedSettings';
import ProgressCard from '@/components/ProgressCard';
import ResultCard from '@/components/ResultCard';
import BatchResultCard from '@/components/BatchResultCard';
import ActiveJobCard from '@/components/ActiveJobCard';
import HistoryList from '@/components/HistoryList';
import ClickSpark from '@/components/ClickSpark';
import ActionButton from '@/components/ActionButton';
import VideoTrimmer from '@/components/VideoTrimmer';
import DropOverlay from '@/components/DropOverlay';
import NoticeCard, { type Notice } from '@/components/NoticeCard';

import { inspectFile, isMediaFile } from '@/lib/media-inspector';
import { usePageFiles } from '@/lib/use-page-files';
import { useTabTitle } from '@/lib/use-tab-title';
import { formatBytes, formatDuration } from '@/lib/calculator';
import {
  getDetectedCore,
  subscribeCoreChange,
  terminateFFmpeg,
} from '@/lib/ffmpeg';
import { compressVideo, cancelVideoCompression } from '@/lib/video-engine';
import { compressGif, cancelGifCompression } from '@/lib/gif-engine';
import { CompressionCanceledError } from '@/lib/engine-errors';
import { fireConfetti } from '@/lib/confetti';
import { compressImage } from '@/lib/image-compressor';
import {
  getAllHistory,
  saveHistory,
  deleteHistory,
  clearAllHistory,
} from '@/lib/storage';
import {
  MediaMetadata,
  CompressionConfig,
  CompressionProgress,
  CompressionResult,
  HistoryItem,
  QueuedCompression,
  TrimRange,
} from '@/lib/types';

const DEFAULT_CONFIG: CompressionConfig = {
  targetSizeMB: 20,
  safetyFactor: 0.94,
  audioMode: 'standard',
  scaleMode: 'auto',
  fpsMode: 'auto',
  imageFormat: 'auto',
  engine: 'auto',
};

/** Trimming needs to know how long the video is, which some formats don't tell the browser. */
const canTrim = (media: MediaMetadata) => media.type === 'video' && (media.durationSeconds ?? 0) > 1;

/** "3:02", or "0:15 of 3:02" once trimmed. */
function formatLength({ durationSeconds, trim }: MediaMetadata): string {
  const total = formatDuration(durationSeconds ?? 0);
  return trim ? `${formatDuration(trim.end - trim.start)} of ${total}` : total;
}

const toResult = (item: HistoryItem): CompressionResult => ({
  blob: item.blob,
  downloadUrl: URL.createObjectURL(item.blob),
  outputSizeBytes: item.outputSizeBytes,
  originalSizeBytes: item.originalSizeBytes,
  savingsPercentage: item.savingsPercentage,
  fileName: item.fileName,
  mediaType: item.mediaType,
  durationSeconds: item.durationSeconds,
  timeElapsed: item.timeElapsed,
  logs: item.logs,
});

type ViewMode = 'upload' | 'progress' | 'result' | 'batch';

interface QueueItemRowProps {
  item: QueuedCompression;
  index: number;
  isEditing: boolean;
  onToggleEdit: () => void;
  onRemove: () => void;
  onUpdateConfig: (updated: Partial<CompressionConfig>) => void;
  onTrimChange: (trim: TrimRange | undefined) => void;
  onCloseEdit: () => void;
}

function QueueItemRow({
  item,
  index,
  isEditing,
  onToggleEdit,
  onRemove,
  onUpdateConfig,
  onTrimChange,
  onCloseEdit,
}: QueueItemRowProps) {
  const dragControls = useDragControls();

  return (
    <Reorder.Item
      as="div"
      value={item}
      id={item.id}
      dragListener={false}
      dragControls={dragControls}
      className="bg-[#1e1f22] border border-[#383a40] rounded-xl overflow-hidden transition-colors"
      whileDrag={{
        scale: 1.02,
        boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.6), 0 8px 10px -6px rgba(0, 0, 0, 0.6)',
        borderColor: '#5865f2',
        zIndex: 50,
      }}
    >
      <div className="p-3 flex items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2 sm:gap-2.5 overflow-hidden min-w-0">
          <div
            onPointerDown={(e) => dragControls.start(e)}
            className="flex items-center gap-1.5 cursor-grab active:cursor-grabbing touch-none select-none p-1.5 -ml-1 text-[#80848e] hover:text-white active:text-[#5865f2] transition-colors shrink-0 rounded-lg"
            title="Drag to rearrange"
          >
            <GripVertical className="w-4 h-4 text-[#80848e]" />
            <span className="text-[#5865f2] font-bold font-mono text-xs">
              #{index + 1}
            </span>
          </div>

          <div className="w-7 h-7 rounded-lg bg-[#313338] border border-[#3f4147] flex items-center justify-center shrink-0 text-[#5865f2]">
            {item.metadata.type === 'video' ? (
              <Film className="w-3.5 h-3.5" />
            ) : (
              <ImageIcon className="w-3.5 h-3.5" />
            )}
          </div>
          <div className="overflow-hidden min-w-0">
            <span className="text-white font-bold truncate block font-['Outfit']">
              {item.metadata.name}
            </span>
            <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-[#949ba4] [&>span]:whitespace-nowrap">
              <span>{formatBytes(item.metadata.originalSizeBytes)}</span>
              {item.metadata.trim && <span className="text-[#80848e]">({formatLength(item.metadata)})</span>}
              <span className="text-[#5865f2] font-semibold">
                Target: {item.config.targetSizeMB} MB
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onToggleEdit}
            className={`p-1.5 rounded-lg border text-xs transition-colors cursor-pointer flex items-center gap-1 ${
              isEditing
                ? 'bg-[#5865f2] border-[#5865f2] text-white'
                : 'bg-[#313338] border-[#3f4147] text-[#949ba4] hover:text-white hover:bg-[#383a40]'
            }`}
            title={isEditing ? 'Close settings' : 'Edit compression settings'}
          >
            <Pencil className="w-3.5 h-3.5" />
            <span className="text-[11px] font-medium hidden sm:inline">
              {isEditing ? 'Close' : 'Edit'}
            </span>
          </button>

          <button
            type="button"
            onClick={onRemove}
            className="p-1.5 rounded-lg bg-[#313338] hover:bg-[#392125] border border-[#3f4147] hover:border-[#5c2d33] text-[#949ba4] hover:text-[#f23f43] transition-colors cursor-pointer"
            title="Remove from queue"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Inline Editor for Queued Item */}
      {isEditing && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          exit={{ opacity: 0, height: 0 }}
          transition={{ duration: 0.15 }}
          className="p-3.5 pt-0 border-t border-[#383a40] space-y-3 bg-[#242629]/50"
        >
          {canTrim(item.metadata) && (
            <div className="pt-3.5">
              <VideoTrimmer media={item.metadata} onChange={onTrimChange} />
            </div>
          )}

          <div className="pt-2">
            <TargetSelector
              targetMB={item.config.targetSizeMB}
              onTargetChange={(mb) => onUpdateConfig({ targetSizeMB: mb })}
            />
          </div>

          <AdvancedSettings
            config={item.config}
            onChange={(up) => onUpdateConfig(up)}
            mediaType={item.metadata.type}
          />

          <div className="pt-1">
            <ActionButton icon={Check} onClick={onCloseEdit} className="w-full">
              Done Editing
            </ActionButton>
          </div>
        </motion.div>
      )}
    </Reorder.Item>
  );
}

export default function HomePage() {
  const [selectedFiles, setSelectedFiles] = useState<MediaMetadata[]>([]);
  // Preview URL of the selected file whose trimmer is open
  const [trimmingUrl, setTrimmingUrl] = useState<string | null>(null);
  const [config, setConfig] = useState<CompressionConfig>(DEFAULT_CONFIG);
  const [progress, setProgress] = useState<CompressionProgress>({
    status: 'idle',
    progress: 0,
    currentStage: '',
    timeElapsed: 0,
    error: null,
  });
  const [logs, setLogs] = useState<string[]>([]);
  const [notices, setNotices] = useState<Notice[]>([]);
  const [result, setResult] = useState<CompressionResult | null>(null);
  // True when the result screen shows a past file opened from history, not the job that just finished
  const [resultFromHistory, setResultFromHistory] = useState(false);
  // Files finished since the queue started, shown together when there's more than one
  const [batch, setBatch] = useState<HistoryItem[]>([]);
  const [viewMode, setViewMode] = useState<ViewMode>('upload');
  const [activeFileName, setActiveFileName] = useState<string | null>(null);
  const [queue, setQueue] = useState<QueuedCompression[]>([]);
  const [editingQueueId, setEditingQueueId] = useState<string | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);

  const coreType = useSyncExternalStore(
    subscribeCoreChange,
    getDetectedCore,
    () => '@ffmpeg/core-mt'
  );

  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const queueRef = useRef<QueuedCompression[]>([]);
  const finishedRef = useRef<HistoryItem[]>([]);
  const viewModeRef = useRef<ViewMode>('upload');
  const isCancellingRef = useRef(false);
  const cancelTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const executeCompressionRef = useRef<((targetMeta: MediaMetadata, targetConfig: CompressionConfig) => Promise<void>) | null>(null);

  useEffect(() => {
    queueRef.current = queue;
  }, [queue]);

  useEffect(() => {
    viewModeRef.current = viewMode;
  }, [viewMode]);

  const isCompressing = progress.status === 'compressing';
  useTabTitle(progress, queue.length);

  // Load history from IndexedDB on initial mount
  useEffect(() => {
    getAllHistory().then((items) => {
      setHistory(items);
    });
  }, []);

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (cancelTimeoutRef.current) clearTimeout(cancelTimeoutRef.current);
    };
  }, []);

  // Protect against accidental refresh or tab close while compression is active
  useEffect(() => {
    if (!isCompressing) return;

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [isCompressing]);

  const handleClearSelectedFiles = useCallback(() => {
    selectedFiles.forEach((f) => {
      if (f.previewUrl) URL.revokeObjectURL(f.previewUrl);
    });
    setSelectedFiles([]);
  }, [selectedFiles]);

  const addNotice = useCallback((notice: Notice) => {
    setNotices((prev) => [...prev, notice]);
  }, []);

  const handleReset = useCallback(() => {
    if (cancelTimeoutRef.current) {
      clearTimeout(cancelTimeoutRef.current);
      cancelTimeoutRef.current = null;
    }
    if (result?.downloadUrl) {
      URL.revokeObjectURL(result.downloadUrl);
    }
    handleClearSelectedFiles();
    setResult(null);
    setLogs([]);
    setProgress({
      status: 'idle',
      progress: 0,
      currentStage: '',
      timeElapsed: 0,
      error: null,
    });
    setViewMode('upload');
  }, [result, handleClearSelectedFiles]);

  const handleOpenHistoryResult = useCallback(
    (item: HistoryItem) => {
      if (result?.downloadUrl) URL.revokeObjectURL(result.downloadUrl);
      setResult(toResult(item));
      setResultFromHistory(true);
      setViewMode('result');
      window.history.pushState({ step: 'result' }, '');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [result]
  );

  // Leaving a history result only goes back to uploads, so a job running in the background keeps its progress
  const handleCloseResult = useCallback(() => {
    if (!resultFromHistory) {
      handleReset();
      return;
    }
    if (result?.downloadUrl) URL.revokeObjectURL(result.downloadUrl);
    setResult(null);
    setResultFromHistory(false);
    setViewMode(batch.length > 0 ? 'batch' : 'upload');
  }, [resultFromHistory, result, batch, handleReset]);

  const handleCloseBatch = useCallback(() => {
    setBatch([]);
    setViewMode('upload');
  }, []);

  // Handle browser Back button with History API
  useEffect(() => {
    const handlePopState = () => {
      if (result) {
        handleCloseResult();
      } else if (viewModeRef.current === 'batch') {
        handleCloseBatch();
      } else if (selectedFiles.length > 0) {
        handleClearSelectedFiles();
        setViewMode('upload');
      } else if (isCompressing && viewModeRef.current === 'progress') {
        setViewMode('upload');
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, [result, selectedFiles, isCompressing, handleCloseResult, handleCloseBatch, handleClearSelectedFiles]);

  const handleFilesSelect = async (allFiles: File[]) => {
    const files = allFiles.filter(isMediaFile);
    for (const file of allFiles) {
      if (!isMediaFile(file)) addNotice({ tone: 'error', text: `${file.name} isn't a video, GIF or image.` });
    }
    if (files.length === 0) return;

    // Files can be dropped or pasted on any screen, so leave the current one to show their settings
    if (viewMode === 'result') handleCloseResult();
    setBatch([]);
    setViewMode('upload');

    try {
      const inspected = await Promise.all(files.map((file) => inspectFile(file)));
      setSelectedFiles((prev) => [...prev, ...inspected]);
      if (typeof window !== 'undefined') {
        window.history.pushState({ step: 'config' }, '');
      }
    } catch (err: unknown) {
      console.error(err);
      addNotice({ tone: 'error', text: 'Failed to inspect one or more media files. Please try again.' });
    }
  };

  const isDraggingFiles = usePageFiles(handleFilesSelect);

  const handleRemoveSelectedFile = (index: number) => {
    const fileToRemove = selectedFiles[index];
    if (fileToRemove?.previewUrl) {
      URL.revokeObjectURL(fileToRemove.previewUrl);
      if (trimmingUrl === fileToRemove.previewUrl) setTrimmingUrl(null);
    }
    setSelectedFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const toggleTrimmer = (media: MediaMetadata) => {
    setTrimmingUrl((prev) => (prev === media.previewUrl ? null : media.previewUrl));
  };

  const handleTrimChange = (previewUrl: string, trim: TrimRange | undefined) => {
    setSelectedFiles((prev) => prev.map((f) => (f.previewUrl === previewUrl ? { ...f, trim } : f)));
  };

  const handleConfigChange = (updated: Partial<CompressionConfig>) => {
    setConfig((prev) => ({ ...prev, ...updated }));
  };

  const handlePostCancellation = useCallback((targetMeta: MediaMetadata) => {
    isCancellingRef.current = false;
    if (timerRef.current) clearInterval(timerRef.current);

    if (targetMeta.previewUrl) {
      URL.revokeObjectURL(targetMeta.previewUrl);
    }

    if (queueRef.current.length > 0) {
      const nextItem = queueRef.current[0];
      queueRef.current = queueRef.current.slice(1);
      setQueue((prev) => prev.slice(1));

      setActiveFileName(nextItem.metadata.name);
      setProgress({
        status: 'compressing',
        progress: 2,
        currentStage: `Preparing ${nextItem.metadata.name}...`,
        timeElapsed: 0,
        error: null,
      });

      if (cancelTimeoutRef.current) clearTimeout(cancelTimeoutRef.current);
      cancelTimeoutRef.current = setTimeout(() => {
        executeCompressionRef.current?.(nextItem.metadata, nextItem.config);
      }, 100);
    } else {
      setActiveFileName(null);
      setProgress({
        status: 'idle',
        progress: 0,
        currentStage: '',
        timeElapsed: 0,
        error: null,
      });
      setViewMode('upload');
    }
  }, []);

  /** Starts the next queued file, if there is one. */
  const startNextInQueue = useCallback((): boolean => {
    const nextItem = queueRef.current[0];
    if (!nextItem) return false;
    queueRef.current = queueRef.current.slice(1);
    setQueue((prev) => prev.slice(1));
    executeCompressionRef.current?.(nextItem.metadata, nextItem.config);
    return true;
  }, []);

  /** Shows what the queue produced once its last file is done, unless the user is on another screen. */
  const showFinishedFiles = useCallback(() => {
    const finished = finishedRef.current;
    finishedRef.current = [];
    if (viewModeRef.current !== 'progress') return;
    if (finished.length === 0) {
      setViewMode('upload');
    } else if (finished.length === 1) {
      setResult(toResult(finished[0]));
      setResultFromHistory(false);
      setViewMode('result');
      window.history.pushState({ step: 'result' }, '');
    } else {
      setBatch(finished);
      setViewMode('batch');
      window.history.pushState({ step: 'batch' }, '');
      fireConfetti();
    }
  }, []);

  const executeCompression = useCallback(
    async (targetMeta: MediaMetadata, targetConfig: CompressionConfig) => {
      setActiveFileName(targetMeta.name);
      setProgress({
        status: 'compressing',
        progress: 2,
        currentStage: 'Preparing...',
        timeElapsed: 0,
        error: null,
      });
      setLogs([]);
      // Kept alongside the logs state so the finished job's lines can be saved to history
      const jobLogs: string[] = [];
      const addLog = (line: string) => {
        jobLogs.push(line);
        setLogs((prev) => [...prev, line]);
      };

      const startTime = Date.now();
      if (timerRef.current) clearInterval(timerRef.current);
      timerRef.current = setInterval(() => {
        setProgress((prev) => ({
          ...prev,
          timeElapsed: Math.floor((Date.now() - startTime) / 1000),
        }));
      }, 1000);

      const { trim } = targetMeta;
      const outputSeconds = trim ? trim.end - trim.start : targetMeta.durationSeconds;

      try {
        let outputBlob: Blob = targetMeta.file;
        let finalFileName: string = targetMeta.name;

        if (targetMeta.type === 'video') {
          const res = await compressVideo({
            file: targetMeta.file,
            durationSeconds: targetMeta.durationSeconds,
            videoCodec: targetMeta.videoCodec,
            trim,
            config: targetConfig,
            onProgress: (pct, stage, stats) => {
              setProgress((prev) => ({
                ...prev,
                progress: pct >= 0 ? pct : prev.progress,
                currentStage: stage || prev.currentStage,
                stats: stats || prev.stats,
              }));
            },
            onLog: addLog,
          });
          outputBlob = res.blob;
          finalFileName = res.fileName;
        } else if (targetMeta.type === 'gif') {
          const res = await compressGif({
            file: targetMeta.file,
            config: targetConfig,
            width: targetMeta.width,
            height: targetMeta.height,
            onProgress: (pct, stage) => {
              setProgress((prev) => ({
                ...prev,
                progress: pct >= 0 ? pct : prev.progress,
                currentStage: stage || prev.currentStage,
              }));
            },
            onLog: addLog,
          });
          outputBlob = res.blob;
          finalFileName = res.fileName;
        } else {
          const res = await compressImage({
            file: targetMeta.file,
            config: targetConfig,
            onProgress: (pct, stage) => {
              setProgress((prev) => ({
                ...prev,
                progress: pct,
                currentStage: stage || prev.currentStage,
              }));
            },
          });
          outputBlob = res.blob;
          finalFileName = res.fileName;
        }

        // If cancellation occurred while compression finished
        if (isCancellingRef.current) {
          handlePostCancellation(targetMeta);
          return;
        }

        if (timerRef.current) clearInterval(timerRef.current);

        const elapsedSeconds = Math.max(1, Math.floor((Date.now() - startTime) / 1000));
        const savingsPercentage = Math.max(
          0,
          Math.round(
            ((targetMeta.originalSizeBytes - outputBlob.size) / targetMeta.originalSizeBytes) * 100
          )
        );

        // Persist to IndexedDB history
        const { item: savedHistoryItem, saved, removedIds } = await saveHistory({
          fileName: finalFileName,
          originalSizeBytes: targetMeta.originalSizeBytes,
          outputSizeBytes: outputBlob.size,
          savingsPercentage,
          mediaType: finalFileName.endsWith('.mp4') ? 'video' : targetMeta.type,
          durationSeconds: outputSeconds,
          timeElapsed: elapsedSeconds,
          blob: outputBlob,
          logs: jobLogs,
        });

        finishedRef.current = [...finishedRef.current, savedHistoryItem];
        setHistory((prev) => [
          savedHistoryItem,
          ...prev.filter((item) => item.id !== savedHistoryItem.id && !removedIds.includes(item.id)),
        ]);
        if (removedIds.length > 0) {
          addNotice({
            tone: 'info',
            text: `Your browser's storage was full, so the ${removedIds.length === 1 ? 'oldest file was' : `${removedIds.length} oldest files were`} removed from history to make room.`,
          });
        }
        if (!saved) {
          addNotice({
            tone: 'info',
            text: `${finalFileName} couldn't be saved to your browser's storage. Download it before you close or refresh this page.`,
          });
        }

        // Revoke the original input preview URL to free memory
        if (targetMeta.previewUrl) {
          URL.revokeObjectURL(targetMeta.previewUrl);
        }

        // Check if more items are waiting in the queue
        if (!startNextInQueue()) {
          setActiveFileName(null);
          setProgress({
            status: 'completed',
            progress: 100,
            currentStage: 'Done',
            timeElapsed: elapsedSeconds,
            error: null,
          });

          showFinishedFiles();
        }
      } catch (err: unknown) {
        if (timerRef.current) clearInterval(timerRef.current);

        const isCancelled =
          isCancellingRef.current ||
          err instanceof CompressionCanceledError ||
          (err instanceof Error &&
            (err.message.includes('called FFmpeg.terminate') ||
              err.message.toLowerCase().includes('terminate')));

        if (isCancelled) {
          handlePostCancellation(targetMeta);
          return;
        }

        console.error('Compression failed:', err);
        const message =
          err instanceof Error ? err.message : 'Wumpressing failed due to an unexpected error.';
        addNotice({ tone: 'error', text: `${targetMeta.name}: ${message}` });
        if (targetMeta.previewUrl) URL.revokeObjectURL(targetMeta.previewUrl);

        // One bad file shouldn't hold up the rest of the queue
        if (!startNextInQueue()) {
          setActiveFileName(null);
          setProgress({
            status: 'idle',
            progress: 0,
            currentStage: '',
            timeElapsed: 0,
            error: null,
          });
          showFinishedFiles();
        }
      }
    },
    [handlePostCancellation, startNextInQueue, showFinishedFiles, addNotice]
  );

  useEffect(() => {
    executeCompressionRef.current = executeCompression;
  }, [executeCompression]);

  const startCompression = () => {
    if (selectedFiles.length === 0) return;

    if (isCompressing) {
      // Add all selected files to queue
      const queuedItems: QueuedCompression[] = selectedFiles.map((meta, idx) => ({
        id: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `queue_${Date.now()}_${idx}`,
        metadata: meta,
        config: { ...config },
      }));
      queueRef.current = [...queueRef.current, ...queuedItems];
      setQueue((prev) => [...prev, ...queuedItems]);
      setSelectedFiles([]);
      setViewMode('upload');
      return;
    }

    const first = selectedFiles[0];
    const rest = selectedFiles.slice(1);

    if (rest.length > 0) {
      const queuedItems: QueuedCompression[] = rest.map((meta, idx) => ({
        id: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `queue_${Date.now()}_${idx}`,
        metadata: meta,
        config: { ...config },
      }));
      queueRef.current = [...queueRef.current, ...queuedItems];
      setQueue((prev) => [...prev, ...queuedItems]);
    }

    setSelectedFiles([]);
    setNotices([]);
    setResult(null);
    finishedRef.current = [];
    setViewMode('progress');
    if (typeof window !== 'undefined') {
      window.history.pushState({ step: 'progress' }, '');
    }

    executeCompression(first, { ...config });
  };

  const handleUpdateQueueConfig = (id: string, updated: Partial<CompressionConfig>) => {
    queueRef.current = queueRef.current.map((item) =>
      item.id === id ? { ...item, config: { ...item.config, ...updated } } : item
    );
    setQueue((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, config: { ...item.config, ...updated } } : item
      )
    );
  };

  const handleTrimQueued = (id: string, trim: TrimRange | undefined) => {
    queueRef.current = queueRef.current.map((item) =>
      item.id === id ? { ...item, metadata: { ...item.metadata, trim } } : item
    );
    setQueue(queueRef.current);
  };

  const handleReorderQueue = (newQueue: QueuedCompression[]) => {
    queueRef.current = newQueue;
    setQueue(newQueue);
  };

  const handleCancelActiveJob = useCallback(() => {
    if (isCancellingRef.current) return;

    if (cancelTimeoutRef.current) {
      clearTimeout(cancelTimeoutRef.current);
      cancelTimeoutRef.current = null;
      if (queueRef.current.length > 0) {
        const nextItem = queueRef.current[0];
        queueRef.current = queueRef.current.slice(1);
        setQueue((prev) => prev.slice(1));
        setActiveFileName(nextItem.metadata.name);
        setProgress({
          status: 'compressing',
          progress: 2,
          currentStage: `Preparing ${nextItem.metadata.name}...`,
          timeElapsed: 0,
          error: null,
        });
        cancelTimeoutRef.current = setTimeout(() => {
          executeCompressionRef.current?.(nextItem.metadata, nextItem.config);
        }, 100);
        return;
      } else {
        setActiveFileName(null);
        setProgress({
          status: 'idle',
          progress: 0,
          currentStage: '',
          timeElapsed: 0,
          error: null,
        });
        setViewMode('upload');
        return;
      }
    }

    isCancellingRef.current = true;
    if (timerRef.current) clearInterval(timerRef.current);

    setProgress((prev) => ({
      ...prev,
      currentStage: queueRef.current.length > 0 ? 'Cancelling file, moving to next...' : 'Cancelling...',
    }));

    if (!cancelVideoCompression() && !cancelGifCompression()) terminateFFmpeg();
  }, []);

  const handleDeleteHistory = async (id: string) => {
    await deleteHistory(id);
    setHistory((prev) => prev.filter((item) => item.id !== id));
  };

  const handleClearHistory = async () => {
    await clearAllHistory();
    setHistory([]);
  };

  const handleRemoveFromQueue = (id: string) => {
    const itemToRemove = queue.find((item) => item.id === id);
    if (itemToRemove?.metadata?.previewUrl) {
      URL.revokeObjectURL(itemToRemove.metadata.previewUrl);
    }
    queueRef.current = queueRef.current.filter((item) => item.id !== id);
    setQueue((prev) => prev.filter((item) => item.id !== id));
    if (editingQueueId === id) {
      setEditingQueueId(null);
    }
  };

  const isTrimming = selectedFiles.some((f) => f.previewUrl === trimmingUrl);
  const uniqueSelectedTypes = Array.from(new Set(selectedFiles.map((f) => f.type)));
  const totalSelectedBytes = selectedFiles.reduce((acc, f) => acc + f.originalSizeBytes, 0);

  return (
    <ClickSpark sparkColor="#ffffff">
      <div className="min-h-screen flex flex-col bg-[#1e1f22] text-[#f2f3f5] select-none">
        {isDraggingFiles && <DropOverlay />}
        <Header />

        <main className="flex-1 w-full max-w-2xl mx-auto px-4 py-4 sm:py-6 flex flex-col justify-center select-text">
          <AnimatePresence>
            {notices.length > 0 && <NoticeCard notices={notices} onDismiss={() => setNotices([])} />}
          </AnimatePresence>

          {/* Main Content Area */}
          <div className="space-y-4">
            {/* Result View */}
            {result && viewMode === 'result' ? (
              <ResultCard
                result={result}
                logs={result.logs}
                celebrate={!resultFromHistory}
                closeLabel={batch.length > 0 ? 'Back to Results' : undefined}
                onReset={handleCloseResult}
              />
            ) : batch.length > 0 && viewMode === 'batch' ? (
              /* Everything a finished queue produced */
              <BatchResultCard items={batch} onOpen={handleOpenHistoryResult} onReset={handleCloseBatch} />
            ) : isCompressing && viewMode === 'progress' ? (
              /* Full Progress View */
              <ProgressCard
                progress={progress}
                logs={logs}
                onMinimize={() => setViewMode('upload')}
                onCancel={handleCancelActiveJob}
              />
            ) : selectedFiles.length > 0 ? (
              /* Settings & Config View for Selected Files */
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.15 }}
                className="space-y-4"
              >
                {selectedFiles.length === 1 ? (
                  /* Single Media File Card */
                  <div className="bg-[#2b2d31] border border-[#383a40] rounded-2xl p-4 space-y-4">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 overflow-hidden min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-[#313338] border border-[#3f4147] flex items-center justify-center shrink-0">
                          {selectedFiles[0].type === 'video' ? (
                            <Film className="w-5 h-5 text-[#5865f2]" />
                          ) : (
                            <ImageIcon className="w-5 h-5 text-[#5865f2]" />
                          )}
                        </div>
                        <div className="overflow-hidden">
                          <h3 className="text-sm font-bold text-white truncate max-w-[200px] sm:max-w-md font-['Outfit']">
                            {selectedFiles[0].name}
                          </h3>
                          <div className="flex items-center gap-2 text-xs text-[#949ba4]">
                            <span>{formatBytes(selectedFiles[0].originalSizeBytes)}</span>
                            {selectedFiles[0].durationSeconds && (
                              <span className="text-[#80848e]">
                                ({formatLength(selectedFiles[0])})
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {canTrim(selectedFiles[0]) && (
                          <motion.button
                            type="button"
                            onClick={() => toggleTrimmer(selectedFiles[0])}
                            aria-expanded={trimmingUrl === selectedFiles[0].previewUrl}
                            whileTap={{ scale: 0.95 }}
                            transition={{ type: 'spring', stiffness: 500, damping: 30 }}
                            className={`px-3 py-1.5 rounded-xl border text-xs flex items-center gap-1 transition-colors cursor-pointer ${
                              trimmingUrl === selectedFiles[0].previewUrl
                                ? 'bg-[#5865f2] border-[#5865f2] text-white'
                                : 'bg-[#313338] hover:bg-[#383a40] active:bg-[#2b2d31] border-[#3f4147] text-[#949ba4] hover:text-white'
                            }`}
                          >
                            <Scissors className="w-3.5 h-3.5" />
                            <span>Trim</span>
                          </motion.button>
                        )}
                        <motion.button
                          type="button"
                          onClick={handleClearSelectedFiles}
                          whileTap={{ scale: 0.95 }}
                          transition={{ type: 'spring', stiffness: 500, damping: 30 }}
                          className="px-3 py-1.5 rounded-xl bg-[#313338] hover:bg-[#383a40] active:bg-[#2b2d31] border border-[#3f4147] text-xs text-[#949ba4] hover:text-white flex items-center gap-1 transition-colors shrink-0 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Change</span>
                        </motion.button>
                      </div>
                    </div>

                    {trimmingUrl === selectedFiles[0].previewUrl && (
                      <VideoTrimmer
                        media={selectedFiles[0]}
                        onChange={(trim) => handleTrimChange(selectedFiles[0].previewUrl, trim)}
                      />
                    )}
                  </div>
                ) : (
                  /* Bulk Upload Summary Card */
                  <div className="bg-[#2b2d31] border border-[#383a40] rounded-2xl p-4 sm:p-5 space-y-3">
                    <div className="flex items-center justify-between gap-3 pb-2 border-b border-[#383a40]">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-[#5865f2]/15 border border-[#5865f2]/30 flex items-center justify-center text-[#5865f2] shrink-0">
                          <Layers className="w-5 h-5" />
                        </div>
                        <div>
                          <h3 className="text-sm sm:text-base font-bold text-white font-['Outfit']">
                            Bulk Upload ({selectedFiles.length} files)
                          </h3>
                          <p className="text-xs text-[#949ba4]">
                            Total size: {formatBytes(totalSelectedBytes)}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={handleClearSelectedFiles}
                        className="px-2.5 py-1 rounded-xl bg-[#313338] hover:bg-[#383a40] border border-[#3f4147] text-xs text-[#949ba4] hover:text-white transition-colors cursor-pointer"
                      >
                        Clear All
                      </button>
                    </div>

                    {/* Scrollable list of files in this batch */}
                    <div className={`overflow-y-auto space-y-1.5 pr-1 ${isTrimming ? '' : 'max-h-48'}`}>
                      {selectedFiles.map((file, idx) => (
                        <div
                          key={file.previewUrl}
                          className="bg-[#1e1f22] border border-[#383a40] rounded-xl p-2.5 space-y-2.5 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2.5">
                            <div className="flex items-center gap-2.5 overflow-hidden min-w-0">
                              <div className="w-6 h-6 rounded-lg bg-[#313338] flex items-center justify-center shrink-0 text-[#5865f2]">
                                {file.type === 'video' ? (
                                  <Film className="w-3.5 h-3.5" />
                                ) : (
                                  <ImageIcon className="w-3.5 h-3.5" />
                                )}
                              </div>
                              <div className="overflow-hidden min-w-0">
                                <span className="text-white font-bold truncate block">
                                  {file.name}
                                </span>
                                <div className="text-[11px] text-[#949ba4]">
                                  <span>{formatBytes(file.originalSizeBytes)}</span>
                                  {file.durationSeconds && (
                                    <span className="text-[#80848e] ml-1">
                                      ({formatLength(file)})
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              {canTrim(file) && (
                                <button
                                  type="button"
                                  onClick={() => toggleTrimmer(file)}
                                  aria-expanded={trimmingUrl === file.previewUrl}
                                  className={`p-1 rounded-lg transition-colors cursor-pointer ${
                                    trimmingUrl === file.previewUrl
                                      ? 'bg-[#5865f2] text-white'
                                      : 'text-[#949ba4] hover:text-white hover:bg-[#313338]'
                                  }`}
                                  title="Trim video"
                                >
                                  <Scissors className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleRemoveSelectedFile(idx)}
                                className="p-1 rounded-lg text-[#949ba4] hover:text-[#f23f43] hover:bg-[#313338] transition-colors cursor-pointer"
                                title="Remove file from batch"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {trimmingUrl === file.previewUrl && (
                            <VideoTrimmer
                              media={file}
                              onChange={(trim) => handleTrimChange(file.previewUrl, trim)}
                            />
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Target Limit Selector */}
                <TargetSelector
                  targetMB={config.targetSizeMB}
                  onTargetChange={(mb) => handleConfigChange({ targetSizeMB: mb })}
                />

                {/* Advanced Settings with support for all types in the batch */}
                <AdvancedSettings
                  config={config}
                  onChange={handleConfigChange}
                  mediaTypes={uniqueSelectedTypes}
                />

                {/* Compress / Add to Queue Button */}
                <motion.button
                  type="button"
                  onClick={startCompression}
                  whileTap={{ scale: 0.985 }}
                  transition={{ type: 'spring', stiffness: 500, damping: 30 }}
                  className="w-full py-4 px-6 rounded-2xl bg-[#5865f2] hover:bg-[#4752c4] active:bg-[#3c45a5] text-white font-bold text-base sm:text-lg tracking-wide transition-colors duration-150 font-['Outfit'] select-none cursor-pointer"
                >
                  {isCompressing
                    ? `Add ${selectedFiles.length === 1 ? 'File' : `${selectedFiles.length} Files`} to Queue (${config.targetSizeMB} MB)`
                    : selectedFiles.length === 1
                    ? `Wumpress to ${config.targetSizeMB} MB`
                    : `Wumpress ${selectedFiles.length} files to ${config.targetSizeMB} MB`}
                </motion.button>
              </motion.div>
            ) : (
              /* Upload Screen (Dropzone + Background Active Job + Queue + History) */
              <div className="space-y-4">
                <Dropzone onFilesSelect={handleFilesSelect} />

                {/* Active Background Job Card */}
                {isCompressing && activeFileName && (
                  <ActiveJobCard
                    fileName={activeFileName}
                    progress={progress}
                    onExpand={() => setViewMode('progress')}
                    onCancel={handleCancelActiveJob}
                  />
                )}

                {/* Queued Items List with Drag to Rearrange */}
                {queue.length > 0 && (
                  <div className="bg-[#2b2d31] border border-[#383a40] rounded-2xl p-4 sm:p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[#949ba4] uppercase tracking-wider font-['Outfit']">
                        Up Next in Queue ({queue.length})
                      </span>
                      <span className="text-[11px] text-[#80848e]">
                        {queue.length > 1 ? 'Drag handle to rearrange' : 'Sequential processing'}
                      </span>
                    </div>

                    <Reorder.Group
                      as="div"
                      axis="y"
                      values={queue}
                      onReorder={handleReorderQueue}
                      className="space-y-2.5"
                    >
                      {queue.map((item, idx) => (
                        <QueueItemRow
                          key={item.id}
                          item={item}
                          index={idx}
                          isEditing={editingQueueId === item.id}
                          onToggleEdit={() =>
                            setEditingQueueId(editingQueueId === item.id ? null : item.id)
                          }
                          onRemove={() => handleRemoveFromQueue(item.id)}
                          onUpdateConfig={(up) => handleUpdateQueueConfig(item.id, up)}
                          onTrimChange={(trim) => handleTrimQueued(item.id, trim)}
                          onCloseEdit={() => setEditingQueueId(null)}
                        />
                      ))}
                    </Reorder.Group>
                  </div>
                )}

                {/* Persistent History List */}
                <HistoryList
                  items={history}
                  onOpen={handleOpenHistoryResult}
                  onDelete={handleDeleteHistory}
                  onClearAll={handleClearHistory}
                />
              </div>
            )}
          </div>
        </main>

        <footer className="w-full py-6 text-center text-xs text-[#949ba4] select-none">
          <span className="inline-block select-text">
            <a
              href="https://github.com/gamerjagdish/wumpress"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#949ba4] hover:text-white underline underline-offset-2 transition-colors duration-150"
            >
              Wumpress
            </a>{' '}
            using{' '}
            <a
              href="https://mediabunny.dev"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#949ba4] hover:text-white underline underline-offset-2 transition-colors duration-150"
            >
              Mediabunny
            </a>{' '}
            +{' '}
            <a
              href="https://github.com/ffmpegwasm/ffmpeg.wasm"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#949ba4] hover:text-white underline underline-offset-2 transition-colors duration-150"
            >
              {coreType}
            </a>
          </span>
        </footer>
      </div>
    </ClickSpark>
  );
}
