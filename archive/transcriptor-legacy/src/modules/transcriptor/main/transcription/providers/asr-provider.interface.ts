import { ASRConfig, ASRTranscriptionResult } from '../../../shared/transcription.types';

export interface ASRProvider {
  readonly name: string;
  readonly providerId: string;
  initialize(config?: Partial<ASRConfig>): Promise<void>;
  isReady(): boolean;
  transcribe(
    audioPcm16k: Float32Array,
    options?: { isPartial?: boolean; language?: string }
  ): Promise<ASRTranscriptionResult>;
  dispose(): Promise<void>;
}
