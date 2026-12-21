import { useEffect } from 'react';
import { CompressionProgress } from './types';

const APP_TITLE = 'Wumpress';

/** Shows progress in the tab title, so it can be followed from another tab. */
export function useTabTitle({ status, progress }: CompressionProgress, queuedCount: number) {
  useEffect(() => {
    if (status === 'compressing') {
      document.title = `${progress}% Wumpressing${queuedCount > 0 ? ` (${queuedCount} more)` : ''}`;
      return;
    }
    if (status === 'completed' && document.hidden) {
      document.title = 'Done! Wumpress';
      const reset = () => {
        document.title = APP_TITLE;
      };
      document.addEventListener('visibilitychange', reset, { once: true });
      return () => document.removeEventListener('visibilitychange', reset);
    }
    document.title = APP_TITLE;
  }, [status, progress, queuedCount]);
}
