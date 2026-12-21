import { MediaMetadata, MediaType } from './types';

type VideoProbe = Pick<
  MediaMetadata,
  'width' | 'height' | 'durationSeconds' | 'container' | 'videoCodec' | 'audioCodec'
>;

/**
 * Reads duration, display size and codecs straight from the container with Mediabunny.
 * Returns null for files it can't read (AVI, FLV, ...), which then use the <video> probe.
 */
async function probeWithMediabunny(file: File): Promise<VideoProbe | null> {
  try {
    const { Input, BlobSource, ALL_FORMATS } = await import('mediabunny');
    const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
    try {
      const format = await input.getFormat();
      const videoTrack = await input.getPrimaryVideoTrack();
      if (!videoTrack) return null;
      const audioTrack = await input.getPrimaryAudioTrack();
      const durationSeconds = await input.computeDuration();
      if (!(durationSeconds > 0)) return null;
      return {
        container: format.name,
        width: await videoTrack.getDisplayWidth(),
        height: await videoTrack.getDisplayHeight(),
        durationSeconds,
        videoCodec: await videoTrack.getCodec(),
        audioCodec: audioTrack ? await audioTrack.getCodec() : null,
      };
    } finally {
      input.dispose();
    }
  } catch {
    return null;
  }
}

const VIDEO_EXTENSIONS = /\.(mp4|mov|webm|mkv|avi|m4v|flv|wmv)$/i;
const IMAGE_EXTENSIONS = /\.(png|jpe?g|webp|gif|avif|bmp|heic|heif|svg|tiff?)$/i;

export function isMediaFile(file: File): boolean {
  return /^(video|image)\//.test(file.type) || VIDEO_EXTENSIONS.test(file.name) || IMAGE_EXTENSIONS.test(file.name);
}

export async function inspectFile(file: File): Promise<MediaMetadata> {
  const mime = file.type.toLowerCase();
  const name = file.name.toLowerCase();

  let type: MediaType = 'image';
  if (mime.includes('video') || VIDEO_EXTENSIONS.test(name)) {
    type = 'video';
  } else if (mime.includes('gif') || name.endsWith('.gif')) {
    type = 'gif';
  }

  const previewUrl = URL.createObjectURL(file);

  if (type === 'video') {
    const probe = await probeWithMediabunny(file);
    if (probe) {
      return {
        file,
        name: file.name,
        type: 'video',
        originalSizeBytes: file.size,
        mimeType: file.type || 'video/mp4',
        previewUrl,
        ...probe,
      };
    }

    return new Promise((resolve) => {
      const video = document.createElement('video');
      video.preload = 'metadata';
      video.muted = true;
      video.playsInline = true;

      const cleanUp = () => {
        video.onloadedmetadata = null;
        video.onerror = null;
        video.removeAttribute('src');
        video.load();
      };

      video.onloadedmetadata = () => {
        const durationSeconds = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : undefined;
        const width = video.videoWidth || 1920;
        const height = video.videoHeight || 1080;
        cleanUp();
        resolve({
          file,
          name: file.name,
          type: 'video',
          originalSizeBytes: file.size,
          mimeType: file.type || 'video/mp4',
          width,
          height,
          durationSeconds,
          previewUrl,
        });
      };

      video.onerror = () => {
        cleanUp();
        // The browser can't read this format, so size and duration stay unknown
        resolve({
          file,
          name: file.name,
          type: 'video',
          originalSizeBytes: file.size,
          mimeType: file.type || 'video/mp4',
          previewUrl,
        });
      };

      video.src = previewUrl;
    });
  }

  if (type === 'image' || type === 'gif') {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        img.onload = null;
        img.onerror = null;
        resolve({
          file,
          name: file.name,
          type,
          originalSizeBytes: file.size,
          mimeType: file.type || 'image/png',
          width: img.naturalWidth,
          height: img.naturalHeight,
          previewUrl,
        });
      };
      img.onerror = () => {
        img.onload = null;
        img.onerror = null;
        resolve({
          file,
          name: file.name,
          type,
          originalSizeBytes: file.size,
          mimeType: file.type || 'image/png',
          previewUrl,
        });
      };
      img.src = previewUrl;
    });
  }

  return {
    file,
    name: file.name,
    type,
    originalSizeBytes: file.size,
    mimeType: file.type,
    previewUrl,
  };
}
