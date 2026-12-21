import { useEffect, useEffectEvent, useState } from 'react';

const hasFiles = (data: DataTransfer | null) => data !== null && Array.from(data.types).includes('Files');

/**
 * Takes files dropped anywhere on the page or pasted with Ctrl+V.
 * Returns true while files are being dragged over the page.
 */
export function usePageFiles(onFiles: (files: File[]) => void): boolean {
  const [isDragging, setIsDragging] = useState(false);
  const handleFiles = useEffectEvent(onFiles);

  useEffect(() => {
    // Dragging the page's own images also counts as dragging a file, so ignore drags that start here
    let startedOnPage = false;

    const onDragStart = () => {
      startedOnPage = true;
    };
    const onDragEnd = () => {
      startedOnPage = false;
    };
    const onDragOver = (e: DragEvent) => {
      if (startedOnPage || !hasFiles(e.dataTransfer)) return;
      e.preventDefault();
      setIsDragging(true);
    };
    const onDragLeave = (e: DragEvent) => {
      // No related target means the pointer left the window
      if (!e.relatedTarget) setIsDragging(false);
    };
    const onDrop = (e: DragEvent) => {
      setIsDragging(false);
      if (startedOnPage || !hasFiles(e.dataTransfer)) return;
      e.preventDefault();
      const files = Array.from(e.dataTransfer?.files ?? []);
      if (files.length > 0) handleFiles(files);
    };
    const onPaste = (e: ClipboardEvent) => {
      const files = Array.from(e.clipboardData?.files ?? []);
      if (files.length === 0) return;
      e.preventDefault();
      handleFiles(files);
    };

    window.addEventListener('dragstart', onDragStart);
    window.addEventListener('dragend', onDragEnd);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    window.addEventListener('paste', onPaste);
    return () => {
      window.removeEventListener('dragstart', onDragStart);
      window.removeEventListener('dragend', onDragEnd);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
      window.removeEventListener('paste', onPaste);
    };
  }, []);

  return isDragging;
}
