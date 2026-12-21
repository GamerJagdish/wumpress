'use client';

import { motion } from 'motion/react';
import { AlertCircle, Info } from 'lucide-react';

export interface Notice {
  tone: 'error' | 'info';
  text: string;
}

interface NoticeCardProps {
  notices: Notice[];
  onDismiss: () => void;
}

/** Messages shown above the page content. Red when something failed, grey when it's only information. */
export default function NoticeCard({ notices, onDismiss }: NoticeCardProps) {
  const hasError = notices.some((n) => n.tone === 'error');

  return (
    <motion.div
      role="alert"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.15 }}
      className={`mb-4 p-4 rounded-xl border flex items-center justify-between gap-3 text-xs ${
        hasError ? 'bg-[#392125] border-[#5c2d33]' : 'bg-[#2b2d31] border-[#383a40]'
      }`}
    >
      <ul className="space-y-1.5 min-w-0">
        {notices.map(({ tone, text }, i) => {
          const Icon = tone === 'error' ? AlertCircle : Info;
          return (
            <li
              key={i}
              className={`flex items-start gap-2 ${tone === 'error' ? 'text-[#f23f43]' : 'text-[#dbdee1]'}`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="min-w-0 break-words">{text}</span>
            </li>
          );
        })}
      </ul>
      <button
        type="button"
        onClick={onDismiss}
        className={`px-2.5 py-1 rounded text-white font-bold transition-colors cursor-pointer shrink-0 ${
          hasError ? 'bg-[#4e272d] hover:bg-[#5c2d33]' : 'bg-[#313338] hover:bg-[#383a40]'
        }`}
      >
        Dismiss
      </button>
    </motion.div>
  );
}
