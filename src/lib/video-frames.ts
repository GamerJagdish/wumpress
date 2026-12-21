const LOAD_TIMEOUT_MS = 8000;

function waitFor(video: HTMLVideoElement, event: 'loadeddata' | 'seeked'): Promise<void> {
  return new Promise((resolve, reject) => {
    const finish = (settle: () => void) => {
      clearTimeout(timer);
      video.removeEventListener(event, onEvent);
      video.removeEventListener('error', onError);
      settle();
    };
    const onEvent = () => finish(resolve);
    const onError = () => finish(() => reject(new Error("The browser can't play this video")));
    const timer = setTimeout(onError, LOAD_TIMEOUT_MS);
    video.addEventListener(event, onEvent);
    video.addEventListener('error', onError);
  });
}

/**
 * Grabs small still frames from a video, one after the other, and hands each one over as an
 * image URL as soon as it's ready. Rejects when the browser can't play the video.
 */
export async function captureFrames(
  file: Blob,
  times: number[],
  height: number,
  onFrame: (index: number, imageUrl: string) => void,
  signal?: AbortSignal
): Promise<void> {
  const url = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';

  try {
    const loaded = waitFor(video, 'loadeddata');
    video.src = url;
    await loaded;

    const canvas = document.createElement('canvas');
    canvas.height = height;
    canvas.width = Math.max(1, Math.round((height * video.videoWidth) / video.videoHeight));
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    for (const [index, time] of times.entries()) {
      if (signal?.aborted) return;
      const seeked = waitFor(video, 'seeked');
      video.currentTime = time;
      await seeked;
      if (signal?.aborted) return;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      onFrame(index, canvas.toDataURL('image/webp', 0.7));
    }
  } finally {
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(url);
  }
}
