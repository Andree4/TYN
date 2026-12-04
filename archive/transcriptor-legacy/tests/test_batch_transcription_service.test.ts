import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import * as path from 'path';
import { DatabaseService } from '../src/modules/transcriptor/main/database/database.service';
import { MediaDecoderService, AudioSlice } from '../src/modules/transcriptor/main/batch/media-decoder.service';
import { TranslationService } from '../src/modules/transcriptor/main/transcription/translation.service';
import { ASRProvider } from '../src/modules/transcriptor/main/transcription/providers/asr-provider.interface';
import { BatchFileJob, BatchOptions, BatchProgressPayload } from '../src/modules/transcriptor/shared/batch.types';
import { StoredSegment } from '../src/modules/transcriptor/shared/database.types';
import {
  BatchTranscriptionService,
  BatchServiceConfig
} from '../src/modules/transcriptor/main/batch/batch-transcription.service';

function createMockASRProvider(): ASRProvider & {
  transcribe: ReturnType<typeof vi.fn>;
  initialize: ReturnType<typeof vi.fn>;
  isReady: ReturnType<typeof vi.fn>;
  dispose: ReturnType<typeof vi.fn>;
} {
  return {
    name: 'mock_whisper',
    providerId: 'mock_whisper',
    initialize: vi.fn().mockResolvedValue(undefined),
    isReady: vi.fn().mockReturnValue(true),
    transcribe: vi.fn().mockResolvedValue({
      text: 'Audio transcrito de prueba',
      language: 'es',
      confidence: 0.96
    }),
    dispose: vi.fn().mockResolvedValue(undefined)
  };
}

function createMockMediaDecoder(): MediaDecoderService & {
  decodeToMemory: ReturnType<typeof vi.fn>;
  sliceAudioIntoFrames: ReturnType<typeof vi.fn>;
} {
  return {
    decodeToMemory: vi.fn().mockResolvedValue({
      audio: new Float32Array(16000 * 4), // 4 seconds of audio
      duration: 4.0
    }),
    sliceAudioIntoFrames: vi.fn().mockImplementation((audio: Float32Array) => {
      const slices: AudioSlice[] = [
        { startTime: 0, endTime: 2.0, audioData: audio.subarray(0, 16000 * 2) },
        { startTime: 2.0, endTime: 4.0, audioData: audio.subarray(16000 * 2, 16000 * 4) }
      ];
      return slices;
    }),
    isSupportedMediaFile: vi.fn().mockReturnValue(true),
    parseDurationFromStderr: vi.fn().mockReturnValue(4.0),
    pcm16ToFloat32: vi.fn()
  } as unknown as MediaDecoderService & {
    decodeToMemory: ReturnType<typeof vi.fn>;
    sliceAudioIntoFrames: ReturnType<typeof vi.fn>;
  };
}

describe('BatchTranscriptionService', () => {
  let dbService: DatabaseService;
  let mockAsr: ReturnType<typeof createMockASRProvider>;
  let mockDecoder: ReturnType<typeof createMockMediaDecoder>;
  let translationService: TranslationService;
  let service: BatchTranscriptionService;

  beforeEach(() => {
    dbService = new DatabaseService(':memory:');
    mockAsr = createMockASRProvider();
    mockDecoder = createMockMediaDecoder();
    translationService = new TranslationService();

    service = new BatchTranscriptionService({
      dbService,
      defaultProvider: mockAsr,
      mediaDecoder: mockDecoder,
      translationService
    });
  });

  afterEach(() => {
    if (dbService && dbService.isOpen()) {
      dbService.close();
    }
  });

  describe('Queue Operations', () => {
    it('should add a file to the queue with pending status and correct properties', () => {
      const queueChangedSpy = vi.fn();
      service.on('queue-changed', queueChangedSpy);

      const filePath = path.join('C:', 'audio', 'sample_interview.mp3');
      const fileSize = 1024 * 500; // 500 KB

      const job = service.addFile(filePath, fileSize);

      expect(job).toBeDefined();
      expect(job.id).toBeDefined();
      expect(typeof job.id).toBe('string');
      expect(job.filePath).toBe(filePath);
      expect(job.fileName).toBe('sample_interview.mp3');
      expect(job.fileSize).toBe(fileSize);
      expect(job.durationSeconds).toBe(0);
      expect(job.status).toBe('pending');
      expect(job.progress).toBe(0);
      expect(job.processedSeconds).toBe(0);
      expect(job.segments).toEqual([]);
      expect(job.createdAt).toBeGreaterThan(0);

      expect(service.getQueue()).toHaveLength(1);
      expect(service.getQueue()[0]).toEqual(job);
      expect(queueChangedSpy).toHaveBeenCalledTimes(1);
      expect(queueChangedSpy).toHaveBeenCalledWith(service.getQueue());
    });

    it('should retrieve job by id with getJob()', () => {
      const job1 = service.addFile('C:\\recordings\\meeting.wav', 1000);
      const job2 = service.addFile('C:\\recordings\\lecture.mp4', 2000);

      expect(service.getJob(job1.id)).toEqual(job1);
      expect(service.getJob(job2.id)).toEqual(job2);
      expect(service.getJob('non-existent-id')).toBeUndefined();
    });

    it('should remove a job and emit queue-changed', () => {
      const queueChangedSpy = vi.fn();
      const job1 = service.addFile('C:\\recordings\\file1.mp3', 100);
      const job2 = service.addFile('C:\\recordings\\file2.mp3', 200);

      service.on('queue-changed', queueChangedSpy);
      queueChangedSpy.mockClear();

      const removed = service.removeJob(job1.id);

      expect(removed).toBe(true);
      expect(service.getQueue()).toHaveLength(1);
      expect(service.getJob(job1.id)).toBeUndefined();
      expect(service.getJob(job2.id)).toBeDefined();
      expect(queueChangedSpy).toHaveBeenCalledTimes(1);

      const removedAgain = service.removeJob(job1.id);
      expect(removedAgain).toBe(false);
    });

    it('should clear queue retaining active jobs (decoding or transcribing)', () => {
      const jobPending = service.addFile('C:\\pending.mp3', 100);
      const jobDecoding = service.addFile('C:\\decoding.mp3', 200);
      const jobTranscribing = service.addFile('C:\\transcribing.mp3', 300);
      const jobCompleted = service.addFile('C:\\completed.mp3', 400);

      // Artificially change statuses
      jobDecoding.status = 'decoding';
      jobTranscribing.status = 'transcribing';
      jobCompleted.status = 'completed';

      const queueChangedSpy = vi.fn();
      service.on('queue-changed', queueChangedSpy);

      service.clearQueue();

      const remaining = service.getQueue();
      expect(remaining).toHaveLength(2);
      expect(remaining.map((j) => j.id)).toEqual([jobDecoding.id, jobTranscribing.id]);
      expect(service.getJob(jobPending.id)).toBeUndefined();
      expect(service.getJob(jobCompleted.id)).toBeUndefined();
      expect(queueChangedSpy).toHaveBeenCalledTimes(1);
    });

    it('should cancel a job using cancelJob()', () => {
      const job = service.addFile('C:\\audio\\track.wav', 500);
      const cancelled = service.cancelJob(job.id);

      expect(cancelled).toBe(true);
      expect(job.status).toBe('cancelled');
    });
  });

  describe('calculateETA', () => {
    it('should format seconds into HH:MM:SS string', () => {
      expect(service.calculateETA(0)).toBe('00:00:00');
      expect(service.calculateETA(59)).toBe('00:00:59');
      expect(service.calculateETA(60)).toBe('00:01:00');
      expect(service.calculateETA(120)).toBe('00:02:00');
      expect(service.calculateETA(3665)).toBe('01:01:05');
      expect(service.calculateETA(36000)).toBe('10:00:00');
    });

    it('should handle negative, NaN, or non-finite seconds by returning 00:00:00', () => {
      expect(service.calculateETA(-10)).toBe('00:00:00');
      expect(service.calculateETA(NaN)).toBe('00:00:00');
      expect(service.calculateETA(Infinity)).toBe('00:00:00');
    });
  });

  describe('finalizeJob', () => {
    it('should update job status, completedAt, duration, and persist session and segments to DatabaseService', () => {
      const job = service.addFile('C:\\podcasts\\episode1.mp3', 1048576);
      const jobCompletedSpy = vi.fn();
      const queueChangedSpy = vi.fn();
      service.on('job-completed', jobCompletedSpy);
      service.on('queue-changed', queueChangedSpy);

      const segments: StoredSegment[] = [
        {
          id: 'seg_1',
          sessionId: '',
          speaker: 'BATCH',
          startTime: 0,
          endTime: 2.5,
          originalText: 'Bienvenidos al podcast.',
          translatedText: 'Welcome to the podcast.',
          confidence: 0.98,
          createdAt: Date.now()
        },
        {
          id: 'seg_2',
          sessionId: '',
          speaker: 'BATCH',
          startTime: 2.5,
          endTime: 5.0,
          originalText: 'Hoy hablaremos de inteligencia artificial.',
          translatedText: 'Today we will talk about artificial intelligence.',
          confidence: 0.95,
          createdAt: Date.now()
        }
      ];

      const finalized = service.finalizeJob(job.id, segments, 5.0);

      expect(finalized).toBeDefined();
      expect(finalized?.status).toBe('completed');
      expect(finalized?.progress).toBe(100);
      expect(finalized?.durationSeconds).toBe(5.0);
      expect(finalized?.completedAt).toBeGreaterThan(0);
      expect(finalized?.segments).toHaveLength(2);

      // Verify DatabaseService persistence
      const sessions = dbService.listSessions(10, 0);
      expect(sessions).toHaveLength(1);
      const session = sessions[0];
      expect(session.mode).toBe('batch_files');
      expect(session.title).toBe('Lote: episode1.mp3');

      // Verify segments were saved with the session ID
      const savedSegments = dbService.getSessionSegments(session.id);
      expect(savedSegments).toHaveLength(2);
      expect(savedSegments[0].originalText).toBe('Bienvenidos al podcast.');
      expect(savedSegments[0].sessionId).toBe(session.id);
      expect(savedSegments[1].originalText).toBe('Hoy hablaremos de inteligencia artificial.');
      expect(savedSegments[1].sessionId).toBe(session.id);

      expect(jobCompletedSpy).toHaveBeenCalledWith(finalized);
      expect(queueChangedSpy).toHaveBeenCalled();
    });
  });

  describe('startBatch Orchestrator', () => {
    it('should process jobs sequentially, decode to memory, transcribe slices, translate and finalize', async () => {
      const jobProgressEvents: BatchProgressPayload[] = [];
      const jobCompletedSpy = vi.fn();
      const batchFinishedSpy = vi.fn();

      service.on('job-progress', (payload) => jobProgressEvents.push(payload));
      service.on('job-completed', jobCompletedSpy);
      service.on('batch-finished', batchFinishedSpy);

      vi.spyOn(translationService, 'translate').mockResolvedValue('Translated audio slice');

      const job1 = service.addFile('C:\\media\\file1.mp3', 1000);
      const job2 = service.addFile('C:\\media\\file2.wav', 2000);

      const options: BatchOptions = {
        sourceLanguage: 'es',
        targetLanguage: 'en'
      };

      await service.startBatch(options);

      expect(mockDecoder.decodeToMemory).toHaveBeenCalledTimes(2);
      expect(mockDecoder.decodeToMemory).toHaveBeenCalledWith(
        'C:\\media\\file1.mp3',
        expect.any(Function)
      );
      expect(mockDecoder.decodeToMemory).toHaveBeenCalledWith(
        'C:\\media\\file2.wav',
        expect.any(Function)
      );

      // 2 jobs x 2 slices per job = 4 transcribe calls
      expect(mockAsr.transcribe).toHaveBeenCalledTimes(4);
      expect(translationService.translate).toHaveBeenCalledTimes(4);

      expect(job1.status).toBe('completed');
      expect(job1.progress).toBe(100);
      expect(job2.status).toBe('completed');
      expect(job2.progress).toBe(100);

      expect(jobCompletedSpy).toHaveBeenCalledTimes(2);
      expect(batchFinishedSpy).toHaveBeenCalledTimes(1);
      expect(jobProgressEvents.length).toBeGreaterThan(0);

      // Check DB persistence for both jobs
      const sessions = dbService.listSessions(10, 0);
      expect(sessions).toHaveLength(2);
    });

    it('should handle decoding errors gracefully by marking job status as error', async () => {
      mockDecoder.decodeToMemory.mockRejectedValueOnce(new Error('Corrupted multimedia stream'));

      const job = service.addFile('C:\\media\\corrupt.mp3', 500);
      await service.startBatch();

      expect(job.status).toBe('error');
      expect(job.error).toContain('Corrupted multimedia stream');
    });

    it('should handle transcription errors gracefully by marking job status as error', async () => {
      mockAsr.transcribe.mockRejectedValueOnce(new Error('ASR model inference failure'));

      const job = service.addFile('C:\\media\\fail.wav', 500);
      await service.startBatch();

      expect(job.status).toBe('error');
      expect(job.error).toContain('ASR model inference failure');
    });

    it('should stop processing if job is cancelled during execution', async () => {
      // Slow down transcription to allow cancellation
      mockAsr.transcribe.mockImplementationOnce(async () => {
        service.cancelJob(job.id);
        return { text: 'Primer trozo', language: 'es', confidence: 0.9 };
      });

      const job = service.addFile('C:\\media\\long_audio.mp3', 5000);
      await service.startBatch();

      expect(job.status).toBe('cancelled');
      // Should not have completed
      expect(job.completedAt).toBeUndefined();
    });
  });
});
