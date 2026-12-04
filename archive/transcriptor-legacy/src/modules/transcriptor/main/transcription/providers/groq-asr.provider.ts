import { ASRProvider } from './asr-provider.interface';
import { ASRConfig, ASRTranscriptionResult } from '../../../shared/transcription.types';
import { pcmToWavBuffer } from '../wav-encoder.service';

export class GroqASRProvider implements ASRProvider {
  readonly name = 'Groq Cloud (Whisper Large-v3 Turbo)';
  readonly providerId = 'groq_cloud';

  private apiKey: string | null = null;
  private modelName = 'whisper-large-v3-turbo';
  private defaultLanguage = 'auto';
  private endpoint = 'https://api.groq.com/openai/v1/audio/transcriptions';

  async initialize(config?: Partial<ASRConfig>): Promise<void> {
    if (config?.apiKey && config.apiKey.trim().length > 0) {
      this.apiKey = config.apiKey.trim();
    } else {
      this.apiKey = null;
    }
    if (config?.modelName) {
      this.modelName = config.modelName;
    }
    if (config?.language) {
      this.defaultLanguage = config.language;
    }
  }

  isReady(): boolean {
    return typeof this.apiKey === 'string' && this.apiKey.trim().length > 0;
  }

  async transcribe(
    audioPcm16k: Float32Array,
    options?: { isPartial?: boolean; language?: string }
  ): Promise<ASRTranscriptionResult> {
    if (!this.isReady()) {
      throw new Error('GroqASRProvider: API key no configurada o vacía.');
    }

    if (!audioPcm16k || audioPcm16k.length === 0) {
      return { text: '', confidence: 1.0 };
    }

    const wavBuffer = pcmToWavBuffer(audioPcm16k, 16000);
    const audioBlob = new Blob([new Uint8Array(wavBuffer)], { type: 'audio/wav' });

    const formData = new FormData();
    formData.append('file', audioBlob, 'audio.wav');
    formData.append('model', this.modelName);
    formData.append('response_format', 'json');

    const lang = options?.language || this.defaultLanguage;
    if (lang && lang !== 'auto') {
      formData.append('language', lang);
    }

    const startTime = Date.now();

    const response = await fetch(this.endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.apiKey}`
      },
      body: formData,
      signal: AbortSignal.timeout(10000)
    });

    const durationMs = Date.now() - startTime;

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(
        `GroqASRProvider error (${response.status} ${response.statusText}): ${errorText}`
      );
    }

    const json = (await response.json()) as { text?: string };
    const text = (json.text || '').trim();

    return {
      text,
      language: lang,
      confidence: 0.98,
      durationMs
    };
  }

  async dispose(): Promise<void> {
    this.apiKey = null;
  }
}
