import { formatBytes } from '../lib/calculator';

interface SizeChangeProps {
  originalBytes: number;
  outputBytes: number;
  /** Leaves out the original size, for narrow rows. */
  compact?: boolean;
}

/** "43.4 MB  10.8 MB  (-75%)", or "775 KB  Already fits" for a file that was kept as it was. */
export default function SizeChange({ originalBytes, outputBytes, compact = false }: SizeChangeProps) {
  const savings = Math.round(((originalBytes - outputBytes) / originalBytes) * 100);

  return (
    <>
      {!compact && savings !== 0 && (
        <span className="line-through text-[#949ba4]">{formatBytes(originalBytes)}</span>
      )}
      <span className="font-semibold text-[#5865f2]">{formatBytes(outputBytes)}</span>
      {savings > 0 ? (
        <span className="font-medium text-[#23a55a]">(-{savings}%)</span>
      ) : savings < 0 ? (
        <span className="font-medium text-[#949ba4]">(+{-savings}%)</span>
      ) : (
        <span className="font-medium text-[#23a55a]">Already fits</span>
      )}
    </>
  );
}
