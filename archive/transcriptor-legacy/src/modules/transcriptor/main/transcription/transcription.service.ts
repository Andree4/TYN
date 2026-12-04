import { EventEmitter } from 'events';
import { AudioCaptureService } from '../audio/audio-capture.service';
import { ASRProvider } from './providers/asr-provider.interface';
import { TranslationService } from './translation.service';
import { DatabaseService } from '../database/database.service';
import { SpeechSegment } from '../../shared/audio.types';
import { TranscriptionSession } from '../../shared/database.types';
import {
  SpeakerLabel,
  TranscribedSegment,
  TranscriptionMode
} from '../../shared/transcription.types';

export interface TranscriptionStatus {
  isActive: boolean;
  mode: TranscriptionMode;
}

export interface TranscriptionServiceEvents {
  'status': (status: TranscriptionStatus) => void;
  'segment': (segment: TranscribedSegment) => void;
  'error': (error: Error) => void;
}

/**
 * TranscriptionService
 * Central coordinator for speech transcription in TYN v2.0.
 * Bridges incoming audio events (mic / system channels) from AudioCaptureService,
 * dispatches real-time speech segments to the active ASRProvider,
 * generates transcribed segments with speaker identification,
 * and coordinates concurrent translation via TranslationService.
 */
export class TranscriptionService extends EventEmitter {
  private active = false;
  private mode: TranscriptionMode = 'ghost';
  private translationService: TranslationService;
  private currentSegmentIndex = 0;
  private activeSession: TranscriptionSession | null = null;

  constructor(
    private audioCapture: AudioCaptureService,
    private asrProvider: ASRProvider,
    translationService?: TranslationService,
    private dbService?: DatabaseService
  ) {
    super();
    this.translationService = translationService ?? new TranslationService();
  }

  // Type-safe EventEmitter overloads
  public override on<K extends keyof TranscriptionServiceEvents>(
    event: K,
    listener: TranscriptionServiceEvents[K]
  ): this;
  public override on(event: string | symbol, listener: (...args: any[]) => void): this {
    return super.on(event, listener);
  }

  public override once<K extends keyof TranscriptionServiceEvents>(
    event: K,
    listener: TranscriptionServiceEvents[K]
  ): this;
  public override once(event: string | symbol, listener: (...args: any[]) => void): this {
    return super.once(event, listener);
  }

  public override emit<K extends keyof TranscriptionServiceEvents>(
    event: K,
    ...args: Parameters<TranscriptionServiceEvents[K]>
  ): boolean;
  public override emit(event: string | symbol, ...args: any[]): boolean {
    return super.emit(event, ...args);
  }

  public override removeListener<K extends keyof TranscriptionServiceEvents>(
    event: K,
    listener: TranscriptionServiceEvents[K]
  ): this;
  public override removeListener(event: string | symbol, listener: (...args: any[]) => void): this {
    return super.removeListener(event, listener);
  }

  public override off<K extends keyof TranscriptionServiceEvents>(
    event: K,
    listener: TranscriptionServiceEvents[K]
  ): this;
  public override off(event: string | symbol, listener: (...args: any[]) => void): this {
    return super.off(event, listener);
  }

  /**
   * Returns whether transcription is actively listening and processing.
   */
  public isActive(): boolean {
    return this.active;
  }

  /**
   * Returns the current transcription UI/operational mode.
   */
  public getMode(): TranscriptionMode {
    return this.mode;
  }

  /**
   * Sets the operational mode and emits the status event.
   */
  public setMode(mode: TranscriptionMode): void {
    this.mode = mode;
    this.emit('status', { isActive: this.active, mode: this.mode });
  }

  /**
   * Switches the active ASR provider.
   */
  public async setProvider(provider: ASRProvider): Promise<void> {
    this.asrProvider = provider;
  }

  /**
   * Returns the currently configured ASR provider.
   */
  public getProvider(): ASRProvider {
    return this.asrProvider;
  }

  /**
   * Returns the translation service instance.
   */
  public getTranslationService(): TranslationService {
    return this.translationService;
  }

  /**
   * Returns the current segment index counter.
   */
  public getCurrentSegmentIndex(): number {
    return this.currentSegmentIndex;
  }

  /**
   * Returns the currently active transcription session or null.
   */
  public getActiveSession(): TranscriptionSession | null {
    return this.activeSession;
  }

  /**
   * Sets the database service for persistence.
   */
  public setDatabaseService(db: DatabaseService): void {
    this.dbService = db;
  }

  /**
   * Starts transcription by attaching listeners to AudioCaptureService
   * and emitting status update.
   */
  public async start(): Promise<void> {
    if (this.active) {
      return;
    }

    this.active = true;

    if (this.dbService && !this.activeSession) {
      this.activeSession = this.dbService.createSession({
        id: `session_${Date.now()}`,
        mode: this.mode,
        title: `Sesión ${new Date().toLocaleDateString()} - ${this.mode}`,
        createdAt: Date.now(),
        engineUsed: this.asrProvider.name
      });
    }

    this.audioCapture.on('speech-chunk', this.handleSpeechChunk as any);
    this.audioCapture.on('speech-end', this.handleSpeechEnd as any);
    this.emit('status', { isActive: true, mode: this.mode });
  }

  /**
   * Stops transcription by detaching listeners from AudioCaptureService
   * and emitting status update.
   */
  public async stop(): Promise<void> {
    if (!this.active) {
      return;
    }

    this.active = false;
    this.activeSession = null;
    this.audioCapture.off('speech-chunk', this.handleSpeechChunk as any);
    this.audioCapture.off('speech-end', this.handleSpeechEnd as any);
    this.emit('status', { isActive: false, mode: this.mode });
  }

  /**
   * Stops transcription session, halts audio capture, and disposes the ASR provider.
   */
  public async dispose(): Promise<void> {
    await this.stop();

    if (this.audioCapture && typeof this.audioCapture.stopCapture === 'function') {
      await this.audioCapture.stopCapture();
    }

    if (this.asrProvider && typeof this.asrProvider.dispose === 'function') {
      await this.asrProvider.dispose();
    }

    this.removeAllListeners();
  }

  /**
   * Handles incoming partial speech audio chunks for interim real-time preview.
   */
  private handleSpeechChunk = async (
    chunk: Float32Array,
    timestamp?: any
  ): Promise<void> => {
    if (!this.active || !this.asrProvider.isReady()) {
      return;
    }

    try {
      const result = await this.asrProvider.transcribe(chunk, { isPartial: true });
      if (!result || !result.text || result.text.trim().length === 0) {
        return;
      }

      const ts = typeof timestamp === 'number' ? timestamp : Date.now();
      const segment: TranscribedSegment = {
        id: 'seg_' + this.currentSegmentIndex,
        speaker: 'TÚ',
        startTime: ts / 1000,
        endTime: (ts + 800) / 1000,
        text: result.text,
        confidence: result.confidence ?? 0.95,
        language: result.language ?? 'es',
        isPartial: true,
        timestamp: ts
      };

      this.emit('segment', segment);
    } catch (error) {
      if (this.listenerCount('error') > 0) {
        this.emit('error', error instanceof Error ? error : new Error(String(error)));
      }
    }
  };

  /**
   * Handles completed speech segment from VAD engine, computes final transcription,
   * tags speaker channel ('TÚ' for mic, 'INTERLOCUTOR' for system), emits final segment,
   * and triggers concurrent async translation.
   */
  private handleSpeechEnd = async (speechSegment: SpeechSegment): Promise<void> => {
    if (!this.active || !this.asrProvider.isReady()) {
      return;
    }

    try {
      const result = await this.asrProvider.transcribe(speechSegment.audioData, {
        isPartial: false
      });

      if (!result || !result.text || result.text.trim().length === 0) {
        return;
      }

      const speaker: SpeakerLabel =
        speechSegment.channel === 'system' ? 'INTERLOCUTOR' : 'TÚ';

      const startMs =
        typeof speechSegment.startTime === 'number'
          ? speechSegment.startTime
          : Date.now();
      const endMs =
        typeof speechSegment.endTime === 'number'
          ? speechSegment.endTime
          : startMs + 1000;

      const finalSegment: TranscribedSegment = {
        id: 'seg_' + this.currentSegmentIndex++,
        speaker,
        startTime: startMs / 1000,
        endTime: endMs / 1000,
        text: result.text,
        confidence: result.confidence ?? 0.95,
        language: result.language ?? 'es',
        isPartial: false,
        timestamp: startMs
      };

      this.emit('segment', finalSegment);

      if (this.dbService && this.activeSession) {
        this.dbService.saveSegment({
          id: finalSegment.id,
          sessionId: this.activeSession.id,
          speaker: finalSegment.speaker,
          startTime: finalSegment.startTime,
          endTime: finalSegment.endTime,
          originalText: finalSegment.text,
          confidence: finalSegment.confidence,
          createdAt: finalSegment.timestamp
        });
      }

      this.translationService
        .translate(result.text, result.language ?? 'en')
        .then((translated) => {
          if (translated) {
            this.emit('segment', { ...finalSegment, translatedText: translated });
            if (this.dbService) {
              this.dbService.updateSegmentTranslation(finalSegment.id, translated);
            }
          }
        })
        .catch(() => {});
    } catch (error) {
      if (this.listenerCount('error') > 0) {
        this.emit('error', error instanceof Error ? error : new Error(String(error)));
      }
    }
  };
}
