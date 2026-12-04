export interface AudioFrame {
  pcmData: Float32Array;
  sampleRate: number;
  timestamp: number;
  channel?: 'mic' | 'system' | 'stereo';
}

export interface VADConfig {
  threshold?: number;
  minSilenceDurationMs?: number;
  minSpeechDurationMs?: number;
  speechPadMs?: number;
  sampleRate?: number;
  frameSize?: number;
  maxSegmentDurationMs?: number;
  overlapDurationMs?: number;
}

export interface VADResult {
  isSpeech: boolean;
  probability: number;
  frameIndex: number;
  timestamp: number;
}

export interface SpeechSegment {
  id: string;
  startTime: number;
  endTime: number;
  audioData: Float32Array;
  isComplete: boolean;
  channel?: 'mic' | 'system';
}

export interface VADEventHandler {
  onSpeechStart?: (timestamp: number) => void;
  onSpeechChunk?: (chunk: Float32Array, timestamp: number) => void;
  onSpeechEnd?: (segment: SpeechSegment) => void;
}

export interface AudioTelemetry {
  micLevel: number;
  systemLevel: number;
  isSpeaking: boolean;
  timestamp: number;
}

export interface AudioCaptureConfig {
  enableMic?: boolean;
  enableSystem?: boolean;
  sampleRate?: number;
}

