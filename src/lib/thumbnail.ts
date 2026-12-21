import { MediaType } from './types';
import { captureFrames } from './video-frames';

const SIZE = 96;
// Files keep the same Blob while they're listed, so each one is only read once
const cache = new WeakMap<Blob, Promise<string | null>>();

async function createThumbnail(file: Blob, type: MediaType): Promise<string | null> {
  if (type === 'video') {
    let frame: string | null = null;
    await captureFrames(file, [0.1], SIZE, (_, imageUrl) => {
      frame = imageUrl;
    });
    return frame;
  }

  const image = await createImageBitmap(file);
  try {
    const scale = Math.min(1, SIZE / Math.min(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/webp', 0.7);
  } finally {
    image.close();
  }
}

/** A small picture of the file as an image URL, or null when the browser can't open it. */
export function getThumbnail(file: Blob, type: MediaType): Promise<string | null> {
  let thumbnail = cache.get(file);
  if (!thumbnail) {
    thumbnail = createThumbnail(file, type).catch(() => null);
    cache.set(file, thumbnail);
  }
  return thumbnail;
}
