import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import type { ModuleContext } from '../../../platform/contracts/module';
import type { TranscribedSegment, TranscriptionMode } from '../shared/transcription.types';
import { AudioCaptureService } from './audio/audio-capture.service';
import { NativeAudioBridgeService } from './audio/native-audio-bridge.service';
import { WindowsPermissionService } from './services/windows-permission.service';
import { TranscriptionService } from './transcription/transcription.service';
import { ASRProviderFactory } from './transcription/providers/asr-factory.service';
import { DatabaseService } from './database/database.service';
import { BatchTranscriptionService } from './batch/batch-transcription.service';
import { OverlayWindowManager } from './windows/overlay-window';

/** Transitional runtime. Owns the existing services, not the future Nemotron integration. */
export class TranscriptorRuntime {
  readonly audio = new AudioCaptureService();
  readonly bridge = new NativeAudioBridgeService();
  readonly permissions = new WindowsPermissionService();
  readonly overlay = new OverlayWindowManager();
  readonly database: DatabaseService;
  readonly batch: BatchTranscriptionService;
  transcription?: TranscriptionService;
  mode: TranscriptionMode = 'ghost';
  private initializing?: Promise<TranscriptionService>;
  private disposed = false;
  private sessionId?: string;
  private sessionStartedAt = 0;

  constructor(private readonly context: ModuleContext, database?: DatabaseService) {
    // Preserve existing user history; moving code must not move or overwrite data.
    this.database = database ?? new DatabaseService(join(context.dataRoot, 'tyn-v2.db'));
    this.batch = new BatchTranscriptionService({ dbService: this.database, nativeBridge: this.bridge });
    this.batch.on('queue-changed', queue => context.broadcast('batch:queue-changed', queue));
    this.batch.on('job-progress', progress => context.broadcast('batch:job-progress', progress));
    this.bridge.on('telemetry', telemetry => context.broadcast('audio:telemetry', telemetry));
    this.bridge.on('live-segment', segment => this.acceptNativeSegment(segment));
    this.audio.on('telemetry', telemetry => context.broadcast('audio:telemetry', telemetry));
    this.audio.on('speech-end', segment => context.broadcast('audio:speech-segment', segment));
  }

  async ensureTranscription(): Promise<TranscriptionService> {
    if (this.disposed) throw new Error('Transcriptor is closed');
    if (this.transcription) return this.transcription;
    if (!this.initializing) this.initializing = (async () => {
      // Existing provider is retained only during structural migration.
      const provider = await ASRProviderFactory.createProvider('cpu_light');
      if (this.disposed) { await provider.dispose(); throw new Error('Transcriptor is closed'); }
      const service = new TranscriptionService(this.audio, provider);
      service.setMode(this.mode);
      service.on('segment', segment => this.context.broadcast('transcription:segment', segment));
      service.on('status', status => this.context.broadcast('transcription:status', status));
      service.on('error', error => this.context.broadcast('transcription:error', error.message));
      this.transcription = service;
      return service;
    })().finally(() => { this.initializing = undefined; });
    return this.initializing;
  }

  async start(targetPid = 0): Promise<boolean> {
    const service = await this.ensureTranscription();
    if (service.isActive()) return true;
    this.sessionStartedAt = Date.now();
    this.sessionId = randomUUID();
    this.database.createSession({
      id: this.sessionId, mode: this.mode,
      title: `Sesión ${new Date().toLocaleString()}`, createdAt: this.sessionStartedAt,
      engineUsed: 'legacy-native-worker'
    });
    try {
      await this.audio.startCapture();
      await service.start();
      this.bridge.startCapture(targetPid);
      return true;
    } catch (error) { await this.stop(); throw error; }
  }

  async stop(): Promise<boolean> {
    this.bridge.stopCapture();
    await this.transcription?.stop();
    await this.audio.stopCapture();
    this.sessionId = undefined;
    return true;
  }

  private acceptNativeSegment(raw: Record<string, any>): void {
    if (this.disposed || !this.sessionId || !this.transcription?.isActive()) return;
    const text = typeof raw.originalText === 'string' ? raw.originalText : raw.text;
    if (typeof text !== 'string' || !text.trim()) return;
    const startTime = Math.max(0, (Number(raw.startTime) - this.sessionStartedAt) / 1000);
    const endTime = Math.max(startTime, (Number(raw.endTime) - this.sessionStartedAt) / 1000);
    if (!Number.isFinite(startTime) || !Number.isFinite(endTime)) return;
    const speaker = raw.speaker === 'TÚ' ? 'TÚ' : 'INTERLOCUTOR';
    const segment: TranscribedSegment = {
      id: randomUUID(), sessionId: this.sessionId, speaker, text,
      startTime, endTime, timestamp: Date.now(), language: raw.language ?? 'es',
      confidence: raw.confidence ?? 0, isPartial: false, translatedText: raw.translatedText ?? null
    };
    try {
      this.database.saveSegment({
        id: segment.id, sessionId: this.sessionId, speaker, startTime, endTime,
        originalText: text, translatedText: segment.translatedText,
        confidence: segment.confidence, createdAt: segment.timestamp
      });
      this.context.broadcast('transcription:segment', segment);
    } catch (error) {
      this.context.broadcast('transcription:error', `No se pudo guardar: ${String(error)}`);
    }
  }

  async dispose(): Promise<void> {
    if (this.disposed) return;
    this.disposed = true;
    if (this.initializing) { try { await this.initializing; } catch { /* Initialization already reported. */ } }
    // Stop child processes even if another cleanup fails.
    try { await this.stop(); }
    finally {
      this.bridge.dispose();
      this.bridge.removeAllListeners();
      for (const job of this.batch.getQueue()) this.batch.cancelJob(job.id);
      this.batch.removeAllListeners();
      try { await this.transcription?.dispose(); }
      finally {
        this.audio.dispose();
        this.overlay.getWindow()?.destroy();
        this.database.close();
      }
    }
  }
}
