import type { StoredSegment } from './database.types';
import type { ASRProviderType } from './transcription.types';

export type BatchJobStatus = 'pending' | 'decoding' | 'transcribing' | 'completed' | 'error' | 'cancelled';

export interface BatchFileJob {
  id: string;
  filePath: string;
  fileName: string;
  fileSize: number;
  durationSeconds: number;
  status: BatchJobStatus;
  progress: number; // 0 - 100
  processedSeconds: number;
  etaString?: string;
  segments: StoredSegment[];
  error?: string;
  createdAt: number;
  completedAt?: number;
}

export interface BatchOptions {
  provider?: ASRProviderType;
  sourceLanguage?: string;
  targetLanguage?: string | null;
}

export interface BatchProgressPayload {
  id: string;
  progress: number;
  eta: string;
  processedSeconds?: number;
}
