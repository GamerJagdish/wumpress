'use client';

import { useRef } from 'react';
import { motion } from 'motion/react';
import { ShieldCheck, UploadCloud } from 'lucide-react';

interface DropzoneProps {
  onFilesSelect: (files: File[]) => void;
}

/** Opens the file picker. Dropped and pasted files are handled for the whole page by usePageFiles. */
export default function Dropzone({ onFilesSelect }: DropzoneProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const files = Array.from(e.target.files);
      onFilesSelect(files);
      e.target.value = '';
    }
  };

  const triggerPicker = () => fileInputRef.current?.click();

  return (
    <div className="w-full">
      <input
        ref={fileInputRef}
        type="file"
        accept="video/*,image/*,.gif,.mkv,.avi"
        className="hidden"
        onChange={handleFileChange}
        multiple
      />

      <motion.div
        onClick={triggerPicker}
        tabIndex={-1}
        whileTap={{ scale: 0.99 }}
        transition={{ duration: 0.1 }}
        className="relative w-full rounded-2xl border-2 border-dashed cursor-pointer transition-colors duration-150 p-8 sm:p-14 text-center select-none border-[#3f4147] bg-[#2b2d31] hover:border-[#5865f2] hover:bg-[#313338]"
      >
        <div className="flex flex-col items-center">
          <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl flex items-center justify-center mb-5 bg-[#313338] text-[#5865f2] border border-[#3f4147]">
            <UploadCloud className="w-9 h-9 sm:w-11 sm:h-11 stroke-[2.2]" />
          </div>

          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white mb-2 font-['Outfit']">
            Drop or paste your files
          </h2>
          <p className="text-sm sm:text-base text-[#949ba4] max-w-sm mx-auto mb-6">
            Videos or images of any format to fit Discord.
          </p>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              triggerPicker();
            }}
            className="inline-flex items-center justify-center px-6 py-3 rounded-xl bg-[#5865f2] hover:bg-[#4752c4] active:bg-[#3c45a5] text-white font-bold text-sm sm:text-base tracking-wide transition-colors duration-150 font-['Outfit'] cursor-pointer"
          >
            Choose Files
          </button>

          <p className="mt-5 flex items-center gap-1.5 text-xs text-[#949ba4]">
            <ShieldCheck className="w-4 h-4 text-[#23a55a] shrink-0" />
            Your files never leave your device
          </p>
        </div>
      </motion.div>
    </div>
  );
}
