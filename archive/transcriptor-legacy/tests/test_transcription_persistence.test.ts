import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { EventEmitter } from 'events';
import { TranscriptionService } from '../src/modules/transcriptor/main/transcription/transcription.service';
import { ASRProvider } from '../src/modules/transcriptor/main/transcription/providers/asr-provider.interface';
import { TranslationService } from '../src/modules/transcriptor/main/transcription/translation.service';
import { AudioCaptureService } from '../src/modules/transcriptor/main/audio/audio-capture.service';
import { DatabaseService } from '../src/modules/transcriptor/main/database/database.service';
import { SpeechSegment } from '../src/modules/transcriptor/shared/audio.types';

class MockAudioCaptureService extends EventEmitter {
  public capturing = false;
  public async startCapture(): Promise<boolean> {
    this.capturing = true;
    return true;
  }
  public async stopCapture(): Promise<boolean> {
    this.capturing = false;
    return true;
  }
  public dispose(): void {
    this.capturing = false;
    this.removeAllListeners();
  }
}

function createMockASRProvider(name = 'mock_engine'): ASRProvider & {
  transcribe: ReturnType<typeof vi.fn>;
  dispose: ReturnType<typeof vi.fn>;
  initialize: ReturnType<typeof vi.fn>;
} {
  return {
    name,
    providerId: 'mock_provider',
    initialize: vi.fn().mockResolvedValue(undefined),
    isReady: vi.fn().mockReturnValue(true),
    transcribe: vi.fn().mockResolvedValue({
      text: 'Texto de prueba transcrito',
      language: 'es',
      confidence: 0.98
    }),
    dispose: vi.fn().mockResolvedValue(undefined)
  };
}

describe('TranscriptionService - Persistence Integration', () => {
  let mockAudioCapture: MockAudioCaptureService;
  let mockAsr: ReturnType<typeof createMockASRProvider>;
  let mockTranslation: TranslationService;
  let dbService: DatabaseService;
  let service: TranscriptionService;

  beforeEach(() => {
    mockAudioCapture = new MockAudioCaptureService();
    mockAsr = createMockASRProvider('whisper_local');
    mockTranslation = new TranslationService();
    vi.spyOn(mockTranslation, 'translate').mockResolvedValue('Translated sample text');

    dbService = new DatabaseService(':memory:');

    service = new TranscriptionService(
      mockAudioCapture as unknown as AudioCaptureService,
      mockAsr,
      mockTranslation,
      dbService
    );
  });

  afterEach(() => {
    if (dbService && dbService.isOpen()) {
      dbService.close();
    }
  });

  it('initializes with activeSession as null and getter returns null before start', () => {
    expect(service.getActiveSession()).toBeNull();
  });

  it('starts transcription with dbService and verifies activeSession created in DB', async () => {
    service.setMode('persistent');
    await service.start();

    const activeSession = service.getActiveSession();
    expect(activeSession).not.toBeNull();
    expect(activeSession?.id).toMatch(/^session_\d+$/);
    expect(activeSession?.mode).toBe('persistent');
    expect(activeSession?.engineUsed).toBe('whisper_local');
    expect(activeSession?.title).toContain('persistent');

    // Verify session persisted in DatabaseService
    const storedSession = dbService.getSession(activeSession!.id);
    expect(storedSession).not.toBeNull();
    expect(storedSession?.id).toBe(activeSession!.id);
    expect(storedSession?.mode).toBe('persistent');
    expect(storedSession?.engineUsed).toBe('whisper_local');
  });

  it('on speech-end, segment is saved to SQLite with correct speaker and timestamp', async () => {
    await service.start();
    const session = service.getActiveSession();
    expect(session).not.toBeNull();

    mockAsr.transcribe.mockResolvedValueOnce({
      text: 'Hola, esta es una prueba de persistencia.',
      confidence: 0.96,
      language: 'es'
    });

    const speechSegment: SpeechSegment = {
      id: 'vad_test_1',
      startTime: 1000,
      endTime: 3500,
      audioData: new Float32Array(16000),
      isComplete: true,
      channel: 'mic'
    };

    mockAudioCapture.emit('speech-end', speechSegment);

    // Wait for microtasks
    await new Promise((r) => setTimeout(r, 40));

    const segments = dbService.getSessionSegments(session!.id);
    expect(segments.length).toBe(1);

    const saved = segments[0];
    expect(saved.id).toBe('seg_0');
    expect(saved.sessionId).toBe(session!.id);
    expect(saved.speaker).toBe('TÚ');
    expect(saved.startTime).toBe(1.0);
    expect(saved.endTime).toBe(3.5);
    expect(saved.originalText).toBe('Hola, esta es una prueba de persistencia.');
    expect(saved.confidence).toBe(0.96);
    expect(saved.createdAt).toBe(1000);
  });

  it('saves INTERLOCUTOR speaker when audio comes from system channel', async () => {
    await service.start();
    const session = service.getActiveSession();
    expect(session).not.toBeNull();

    mockAsr.transcribe.mockResolvedValueOnce({
      text: 'Mensaje desde la llamada remota',
      confidence: 0.92,
      language: 'es'
    });

    const speechSegment: SpeechSegment = {
      id: 'vad_test_2',
      startTime: 4000,
      endTime: 6000,
      audioData: new Float32Array(16000),
      isComplete: true,
      channel: 'system'
    };

    mockAudioCapture.emit('speech-end', speechSegment);
    await new Promise((r) => setTimeout(r, 40));

    const segments = dbService.getSessionSegments(session!.id);
    expect(segments.length).toBe(1);
    expect(segments[0].speaker).toBe('INTERLOCUTOR');
  });

  it('saves translation update in SQLite on segment ID when translation resolves', async () => {
    vi.spyOn(mockTranslation, 'translate').mockResolvedValueOnce('Hello, this is a test.');
    await service.start();
    const session = service.getActiveSession();

    mockAsr.transcribe.mockResolvedValueOnce({
      text: 'Hola, esta es una prueba.',
      confidence: 0.99,
      language: 'es'
    });

    mockAudioCapture.emit('speech-end', {
      id: 'vad_trans_1',
      startTime: 1000,
      endTime: 2000,
      audioData: new Float32Array(1000),
      isComplete: true,
      channel: 'mic'
    });

    await new Promise((r) => setTimeout(r, 50));

    const segments = dbService.getSessionSegments(session!.id);
    expect(segments.length).toBe(1);
    expect(segments[0].originalText).toBe('Hola, esta es una prueba.');
    expect(segments[0].translatedText).toBe('Hello, this is a test.');
  });

  it('calling stop() resets activeSession to null', async () => {
    await service.start();
    expect(service.getActiveSession()).not.toBeNull();

    await service.stop();
    expect(service.getActiveSession()).toBeNull();
  });

  it('supports setting database service via setDatabaseService', async () => {
    const serviceWithoutDb = new TranscriptionService(
      mockAudioCapture as unknown as AudioCaptureService,
      mockAsr,
      mockTranslation
    );

    expect(serviceWithoutDb.getActiveSession()).toBeNull();
    serviceWithoutDb.setDatabaseService(dbService);

    await serviceWithoutDb.start();
    const session = serviceWithoutDb.getActiveSession();
    expect(session).not.toBeNull();
    expect(dbService.getSession(session!.id)).not.toBeNull();

    await serviceWithoutDb.stop();
  });

  it('operates normally without database service without throwing', async () => {
    const serviceWithoutDb = new TranscriptionService(
      mockAudioCapture as unknown as AudioCaptureService,
      mockAsr,
      mockTranslation
    );

    await serviceWithoutDb.start();
    expect(serviceWithoutDb.getActiveSession()).toBeNull();

    mockAsr.transcribe.mockResolvedValueOnce({
      text: 'Audio sin base de datos',
      confidence: 0.99,
      language: 'es'
    });

    expect(() => {
      mockAudioCapture.emit('speech-end', {
        id: 'vad_nodb',
        startTime: 1000,
        endTime: 2000,
        audioData: new Float32Array(1000),
        isComplete: true,
        channel: 'mic'
      });
    }).not.toThrow();

    await new Promise((r) => setTimeout(r, 40));
    await serviceWithoutDb.stop();
    expect(serviceWithoutDb.getActiveSession()).toBeNull();
  });
});
