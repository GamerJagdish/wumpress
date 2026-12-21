/**
 * Thrown when this engine cannot handle the file in the current browser (unsupported
 * container, undecodable codec, no H.264/AAC encoder, ...). The router catches it and
 * falls back to ffmpeg.wasm.
 */
export class MediabunnyUnsupportedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MediabunnyUnsupportedError';
  }
}

/** Thrown when every attempt still produced a file larger than the target size. */
export class TargetSizeMissedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TargetSizeMissedError';
  }
}

export class CompressionCanceledError extends Error {
  constructor() {
    super('Compression canceled');
    this.name = 'CompressionCanceledError';
  }
}
