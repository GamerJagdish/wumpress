'use client';

import { useEffect, useState } from 'react';
import { Film, Image as ImageIcon } from 'lucide-react';
import { MediaType } from '../lib/types';
import { getThumbnail } from '../lib/thumbnail';

interface MediaThumbProps {
  file: Blob;
  type: MediaType;
  /** Size and corners, e.g. "w-9 h-9 rounded-xl". */
  className: string;
  iconClassName: string;
}

/** A small square picture of a file. Shows an icon until it's ready, or when there isn't one. */
export default function MediaThumb({ file, type, className, iconClassName }: MediaThumbProps) {
  const [thumbnail, setThumbnail] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    getThumbnail(file, type).then((imageUrl) => {
      if (current) setThumbnail(imageUrl);
    });
    return () => {
      current = false;
    };
  }, [file, type]);

  const Icon = type === 'video' ? Film : ImageIcon;

  return (
    <span
      className={`bg-[#313338] border border-[#3f4147] bg-cover bg-center flex items-center justify-center shrink-0 text-[#5865f2] ${className}`}
      style={thumbnail ? { backgroundImage: `url(${thumbnail})` } : undefined}
    >
      {!thumbnail && <Icon className={iconClassName} />}
    </span>
  );
}
