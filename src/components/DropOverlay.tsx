import { UploadCloud } from 'lucide-react';

/** Covers the page while files are dragged over it. Lets the drop event through to the window. */
export default function DropOverlay() {
  return (
    <div className="fixed inset-0 z-[90] p-4 bg-[#1e1f22]/90 pointer-events-none select-none">
      <div className="w-full h-full rounded-2xl border-2 border-dashed border-[#5865f2] flex flex-col items-center justify-center gap-5">
        <div className="w-20 h-20 rounded-2xl bg-[#5865f2] text-white flex items-center justify-center">
          <UploadCloud className="w-11 h-11 stroke-[2.2]" />
        </div>
        <p className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white font-['Outfit']">
          Drop to add your files
        </p>
      </div>
    </div>
  );
}
