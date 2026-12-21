import type { CompressionConfig, EncodingStats, TrimRange } from './types';

export type WorkerRequest =
  | { type: 'start'; id: number; file: File; durationSeconds?: number; trim?: TrimRange; config: CompressionConfig }
  | { type: 'cancel'; id: number };

export type WorkerResponse =
  | { type: 'progress'; id: number; percent: number; stage?: string; stats?: EncodingStats }
  | { type: 'log'; id: number; line: string }
  | { type: 'done'; id: number; blob: Blob; fileName: string }
  | { type: 'error'; id: number; name: string; message: string };
