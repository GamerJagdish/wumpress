'use client';

import { useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { ChevronDown, Terminal } from 'lucide-react';

interface LogsToggleProps {
  count: number;
  open: boolean;
  onToggle: () => void;
}

export function LogsToggle({ count, open, onToggle }: LogsToggleProps) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className="flex items-center gap-2 text-xs text-[#949ba4] hover:text-white transition-colors cursor-pointer"
    >
      <Terminal className="w-3.5 h-3.5 text-[#5865f2]" />
      <span>Raw Logs ({count})</span>
      <ChevronDown className={`w-4 h-4 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
    </button>
  );
}

export default function LogViewer({ logs }: { logs: string[] }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const isUserScrolledUpRef = useRef(false);

  // Auto-scroll to bottom only if the user hasn't scrolled up to read earlier logs
  useEffect(() => {
    if (containerRef.current && !isUserScrolledUpRef.current) {
      containerRef.current.scrollTop = containerRef.current.scrollHeight;
    }
  }, [logs.length]);

  const handleScroll = () => {
    const el = containerRef.current;
    if (!el) return;
    // If user is within 25px of the bottom, resume auto-scrolling
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    isUserScrolledUpRef.current = distanceFromBottom > 25;
  };

  return (
    <motion.div
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: 'auto' }}
      ref={containerRef}
      onScroll={handleScroll}
      className="mt-3 p-3 rounded-xl bg-[#1e1f22] border border-[#383a40] font-mono text-[11px] max-h-60 overflow-y-auto space-y-1"
    >
      {logs.length === 0 ? (
        <p className="text-[#949ba4]">Waiting for output...</p>
      ) : (
        logs.map((log, idx) => (
          <div key={idx} className="whitespace-pre-wrap break-all leading-relaxed text-[#f2f3f5]">
            {log}
          </div>
        ))
      )}
    </motion.div>
  );
}
