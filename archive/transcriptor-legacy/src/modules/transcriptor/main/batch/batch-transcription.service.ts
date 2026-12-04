import * as path from 'path';
import { EventEmitter } from 'events';
import type { DatabaseService } from '../database/database.service';
import { MediaDecoderService } from './media-decoder.service';
import type { TranslationService } from '../transcription/translation.service';
import type { ASRProvider } from '../transcription/providers/asr-provider.interface';
import type {
  BatchFileJob,
  BatchJobStatus,
  BatchOptions,
  BatchProgressPayload
} from '../../shared/batch.types';
import type { StoredSegment } from '../../shared/database.types';

export interface BatchServiceConfig {
  dbService?: DatabaseService;
  defaultProvider?: ASRProvider;
  mediaDecoder?: MediaDecoderService;
  translationService?: TranslationService;
  nativeBridge?: any;
}

export class BatchTranscriptionService extends EventEmitter {
  private queue: BatchFileJob[] = [];
  private isProcessing = false;
  private dbService?: DatabaseService;
  private defaultProvider?: ASRProvider;
  private mediaDecoder: MediaDecoderService;
  private translationService?: TranslationService;
  private nativeBridge?: any;

  constructor(config: BatchServiceConfig = {}) {
    super();
    this.dbService = config.dbService;
    this.defaultProvider = config.defaultProvider;
    this.mediaDecoder = config.mediaDecoder ?? new MediaDecoderService();
    this.translationService = config.translationService;
    this.nativeBridge = config.nativeBridge;
  }

  public getQueue(): BatchFileJob[] {
    return [...this.queue];
  }

  public getJob(id: string): BatchFileJob | undefined {
    return this.queue.find((j) => j.id === id);
  }

  public addFile(filePath: string, fileSize: number): BatchFileJob {
    const job: BatchFileJob = {
      id: `batch_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      filePath,
      fileName: path.basename(filePath),
      fileSize,
      durationSeconds: 0,
      status: 'pending',
      progress: 0,
      processedSeconds: 0,
      segments: [],
      createdAt: Date.now()
    };

    this.queue.push(job);
    this.emit('queue-changed', this.getQueue());
    return job;
  }

  public removeJob(id: string): boolean {
    const index = this.queue.findIndex((j) => j.id === id);
    if (index === -1) {
      return false;
    }
    this.queue.splice(index, 1);
    this.emit('queue-changed', this.getQueue());
    return true;
  }

  public clearQueue(): void {
    this.queue = this.queue.filter(
      (job) => job.status === 'decoding' || job.status === 'transcribing'
    );
    this.emit('queue-changed', this.getQueue());
  }

  public cancelJob(id: string): boolean {
    const job = this.getJob(id);
    if (!job) {
      return false;
    }
    job.status = 'cancelled';
    this.emit('queue-changed', this.getQueue());
    return true;
  }

  public calculateETA(secondsRemaining: number): string {
    if (
      typeof secondsRemaining !== 'number' ||
      isNaN(secondsRemaining) ||
      !isFinite(secondsRemaining) ||
      secondsRemaining <= 0
    ) {
      return '00:00:00';
    }

    const totalSeconds = Math.round(secondsRemaining);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    const hh = String(hours).padStart(2, '0');
    const mm = String(minutes).padStart(2, '0');
    const ss = String(seconds).padStart(2, '0');

    return `${hh}:${mm}:${ss}`;
  }

  public finalizeJob(
    jobId: string,
    segments: StoredSegment[],
    durationSeconds: number
  ): BatchFileJob | undefined {
    const job = this.getJob(jobId);
    if (!job) {
      return undefined;
    }

    job.status = 'completed';
    job.progress = 100;
    job.durationSeconds = durationSeconds;
    job.processedSeconds = durationSeconds;
    job.completedAt = Date.now();
    job.segments = segments;

    if (this.dbService) {
      const session = this.dbService.createSession({
        id: job.id,
        mode: 'batch_files',
        title: `Lote: ${job.fileName}`,
        createdAt: job.createdAt,
        engineUsed: this.defaultProvider?.name || 'batch_engine'
      });

      for (const seg of segments) {
        this.dbService.saveSegment({
          ...seg,
          sessionId: session.id
        });
      }
    }

    this.emit('job-completed', job);
    this.emit('queue-changed', this.getQueue());
    return job;
  }

  private isJobCancelled(job: BatchFileJob): boolean {
    return (job.status as BatchJobStatus) === 'cancelled';
  }

  public async startBatch(options?: BatchOptions): Promise<boolean> {
    if (this.isProcessing) {
      return false;
    }

    this.isProcessing = true;

    try {
      for (const job of this.queue) {
        if (job.status !== 'pending') {
          continue;
        }

        if (this.isJobCancelled(job)) {
          continue;
        }

        try {
          // 1. DECODING PHASE
          job.status = 'decoding';
          this.emit('queue-changed', this.getQueue());

          const decoded = await this.mediaDecoder.decodeToMemory(
            job.filePath,
            (percent, processedSeconds) => {
              if (this.isJobCancelled(job)) return;
              job.processedSeconds = processedSeconds;
              job.progress = Math.min(30, Math.round(percent * 0.3));
              const remainingSec = Math.max(0, (decoded ? decoded.duration : 0) - processedSeconds);
              job.etaString = this.calculateETA(remainingSec);

              const payload: BatchProgressPayload = {
                id: job.id,
                progress: job.progress,
                eta: job.etaString,
                processedSeconds
              };
              this.emit('job-progress', payload);
            }
          );

          if (this.isJobCancelled(job)) {
            continue;
          }

          job.durationSeconds = decoded.duration;

          // 2. TRANSCRIBING PHASE
          job.status = 'transcribing';
          this.emit('queue-changed', this.getQueue());

          let segments: StoredSegment[] = [];

          if (this.nativeBridge) {
            try {
              const whisperResult = await new Promise<{ segments: any[]; detectedLanguage: string; duration: number }>((resolve, reject) => {
                const timeout = setTimeout(() => {
                  cleanup();
                  reject(new Error('Whisper timeout'));
                }, 120000);

                const onCompleted = (msg: any) => {
                  if (msg.jobId === job.id) {
                    cleanup();
                    resolve({
                      segments: msg.segments || [],
                      detectedLanguage: msg.detectedLanguage || 'es',
                      duration: msg.duration || decoded.duration
                    });
                  }
                };
                const onError = (msg: any) => {
                  if (msg.jobId === job.id) {
                    cleanup();
                    reject(new Error(msg.error || 'Error en transcripción Whisper'));
                  }
                };
                const cleanup = () => {
                  clearTimeout(timeout);
                  this.nativeBridge.off('batch_completed', onCompleted);
                  this.nativeBridge.off('batch_error', onError);
                };
                this.nativeBridge.on('batch_completed', onCompleted);
                this.nativeBridge.on('batch_error', onError);
                this.nativeBridge.transcribeFile(job.filePath, job.id, options?.sourceLanguage || 'auto', options?.targetLanguage || 'es');
              });

              segments = whisperResult.segments.map((s: any, idx: number) => ({
                id: `seg_${job.id}_${idx}`,
                sessionId: job.id,
                speaker: 'BATCH',
                startTime: s.start,
                endTime: s.end,
                originalText: s.text,
                translatedText: null,
                confidence: 0.95,
                createdAt: Date.now()
              }));
              job.progress = 100;
            } catch {
              // Fallback to slices if bridge fails
            }
          }

          if (segments.length === 0) {
            const slices = this.mediaDecoder.sliceAudioIntoFrames(decoded.audio);
            const totalSlices = slices.length;
            for (let i = 0; i < totalSlices; i++) {
              if (this.isJobCancelled(job)) {
                break;
              }

              const slice = slices[i];
              let transcribeResult = { text: '', confidence: 0.95, language: options?.sourceLanguage || 'es' };

              if (this.defaultProvider) {
                const res = await this.defaultProvider.transcribe(slice.audioData, {
                  language: options?.sourceLanguage
                });
                transcribeResult = {
                  text: res.text,
                  confidence: res.confidence ?? 0.95,
                  language: res.language || options?.sourceLanguage || 'es'
                };
              }

              let translatedText: string | null = null;
              if (this.translationService && options?.targetLanguage && transcribeResult.text.trim()) {
                translatedText = await this.translationService.translate(
                  transcribeResult.text,
                  transcribeResult.language,
                  options.targetLanguage
                );
              }

              const segment: StoredSegment = {
                id: `seg_${job.id}_${i}`,
                sessionId: job.id,
                speaker: 'BATCH',
                startTime: slice.startTime,
                endTime: slice.endTime,
                originalText: transcribeResult.text,
                translatedText,
                confidence: transcribeResult.confidence,
                createdAt: Date.now()
              };
              segments.push(segment);

              // Progress between 30% and 99%
              const sliceProgressRatio = (i + 1) / totalSlices;
              job.progress = Math.min(99, Math.round(30 + sliceProgressRatio * 69));
              job.processedSeconds = slice.endTime;

              const remainingSlices = totalSlices - (i + 1);
              const sliceDuration = slice.endTime - slice.startTime;
              job.etaString = this.calculateETA(remainingSlices * sliceDuration);

              const payload: BatchProgressPayload = {
                id: job.id,
                progress: job.progress,
                eta: job.etaString,
                processedSeconds: job.processedSeconds
              };
              this.emit('job-progress', payload);
            }
          }

          if (this.isJobCancelled(job)) {
            continue;
          }

          // 3. FINALIZE JOB
          this.finalizeJob(job.id, segments, decoded.duration);
        } catch (jobError: unknown) {
          job.status = 'error';
          job.error = jobError instanceof Error ? jobError.message : String(jobError);
          this.emit('queue-changed', this.getQueue());
        }
      }
    } finally {
      this.isProcessing = false;
      this.emit('batch-finished');
    }

    return true;
  }
}
