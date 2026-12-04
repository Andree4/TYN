import { SpeakerLabel, TranscriptionMode } from "./transcription.types";

export interface TranscriptionSession {
  id: string;
  mode: TranscriptionMode;
  title: string;
  createdAt: number;
  updatedAt: number;
  durationSeconds: number;
  sourceLanguage?: string;
  targetLanguage?: string | null;
  engineUsed: string;
  metadataJson?: string | null;
}

export interface StoredSegment {
  language?:string;
  targetLanguage?:string|null;
  metadataJson?:string|null;
  id: string;
  sessionId: string;
  speaker: SpeakerLabel;
  startTime: number;
  endTime: number;
  originalText: string;
  translatedText?: string | null;
  confidence?: number;
  audioOffsetMs?: number;
  createdAt: number;
}

export interface SearchFilters {
  sessionId?: string;
  speaker?: SpeakerLabel;
  mode?: TranscriptionMode;
  limit?: number;
}

export type ExportFormat = "srt" | "vtt" | "txt" | "json";
