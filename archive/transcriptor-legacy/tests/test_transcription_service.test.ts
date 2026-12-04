import { describe, it, expect, vi, beforeEach } from 'vitest';
import { EventEmitter } from 'events';
import { TranscriptionService } from '../src/modules/transcriptor/main/transcription/transcription.service';
import { ASRProvider } from '../src/modules/transcriptor/main/transcription/providers/asr-provider.interface';
import { TranslationService } from '../src/modules/transcriptor/main/transcription/translation.service';
import { AudioCaptureService } from '../src/modules/transcriptor/main/audio/audio-capture.service';
import { SpeechSegment } from '../src/modules/transcriptor/shared/audio.types';
import { TranscribedSegment } from '../src/modules/transcriptor/shared/transcription.types';

// Mock implementations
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

function createMockASRProvider(ready = true): ASRProvider & {
  transcribe: ReturnType<typeof vi.fn>;
  dispose: ReturnType<typeof vi.fn>;
  initialize: ReturnType<typeof vi.fn>;
} {
  return {
    name: 'mock_provider',
    providerId: 'mock_provider',
    initialize: vi.fn().mockResolvedValue(undefined),
    isReady: vi.fn().mockReturnValue(ready),
    transcribe: vi.fn().mockResolvedValue({
      text: 'Transcribed text',
      language: 'es',
      confidence: 0.98
    }),
    dispose: vi.fn().mockResolvedValue(undefined)
  };
}

describe('TranscriptionService - Central Coordinator', () => {
  let mockAudioCapture: MockAudioCaptureService;
  let mockAsr: ReturnType<typeof createMockASRProvider>;
  let mockTranslation: TranslationService;
  let service: TranscriptionService;

  beforeEach(() => {
    mockAudioCapture = new MockAudioCaptureService();
    mockAsr = createMockASRProvider(true);
    mockTranslation = new TranslationService();
    vi.spyOn(mockTranslation, 'translate').mockResolvedValue('Texto traducido');

    service = new TranscriptionService(
      mockAudioCapture as unknown as AudioCaptureService,
      mockAsr,
      mockTranslation
    );
  });

  describe('1. Lifecycle and State Management', () => {
    it('initializes with inactive status and ghost mode by default', () => {
      expect(service.isActive()).toBe(false);
      expect(service.getMode()).toBe('ghost');
    });

    it('start() transitions to active and emits status event', async () => {
      const statusSpy = vi.fn();
      service.on('status', statusSpy);

      await service.start();

      expect(service.isActive()).toBe(true);
      expect(statusSpy).toHaveBeenCalledTimes(1);
      expect(statusSpy).toHaveBeenCalledWith({ isActive: true, mode: 'ghost' });
    });

    it('start() is idempotent when already active', async () => {
      await service.start();

      const statusSpy = vi.fn();
      service.on('status', statusSpy);

      await service.start();
      expect(service.isActive()).toBe(true);
      expect(statusSpy).not.toHaveBeenCalled();
    });

    it('stop() transitions to inactive and emits status event', async () => {
      await service.start();

      const statusSpy = vi.fn();
      service.on('status', statusSpy);

      await service.stop();

      expect(service.isActive()).toBe(false);
      expect(statusSpy).toHaveBeenCalledTimes(1);
      expect(statusSpy).toHaveBeenCalledWith({ isActive: false, mode: 'ghost' });
    });

    it('stop() is idempotent when already inactive', async () => {
      const statusSpy = vi.fn();
      service.on('status', statusSpy);

      await service.stop();
      expect(service.isActive()).toBe(false);
      expect(statusSpy).not.toHaveBeenCalled();
    });

    it('setMode() updates mode and emits status event', () => {
      const statusSpy = vi.fn();
      service.on('status', statusSpy);

      service.setMode('persistent');
      expect(service.getMode()).toBe('persistent');
      expect(statusSpy).toHaveBeenCalledWith({ isActive: false, mode: 'persistent' });

      service.setMode('dual_meeting');
      expect(service.getMode()).toBe('dual_meeting');
      expect(statusSpy).toHaveBeenCalledWith({ isActive: false, mode: 'dual_meeting' });
    });

    it('setProvider() updates the internal ASR provider', async () => {
      const newProvider = createMockASRProvider(true);
      await service.setProvider(newProvider);

      await service.start();
      const chunk = new Float32Array(512);
      mockAudioCapture.emit('speech-chunk', chunk, 1000);

      // Allow microtasks to complete
      await new Promise((r) => setTimeout(r, 10));

      expect(newProvider.transcribe).toHaveBeenCalled();
      expect(mockAsr.transcribe).not.toHaveBeenCalled();
    });

    it('dispose() stops active session, disposes ASR provider, and stops audio capture', async () => {
      const stopCaptureSpy = vi.spyOn(mockAudioCapture, 'stopCapture');
      await service.start();

      await service.dispose();

      expect(service.isActive()).toBe(false);
      expect(stopCaptureSpy).toHaveBeenCalled();
      expect(mockAsr.dispose).toHaveBeenCalled();
    });
  });

  describe('2. Partial Speech Transcription (speech-chunk)', () => {
    it('dispatches partial transcription on speech-chunk when active and provider is ready', async () => {
      await service.start();

      mockAsr.transcribe.mockResolvedValueOnce({
        text: 'Hola co',
        confidence: 0.91,
        language: 'es'
      });

      const segmentSpy = vi.fn();
      service.on('segment', segmentSpy);

      const chunk = new Float32Array(512);
      const timestamp = 1600000000;
      mockAudioCapture.emit('speech-chunk', chunk, timestamp);

      await new Promise((r) => setTimeout(r, 20));

      expect(mockAsr.transcribe).toHaveBeenCalledWith(chunk, { isPartial: true });
      expect(segmentSpy).toHaveBeenCalledTimes(1);

      const emitted: TranscribedSegment = segmentSpy.mock.calls[0][0];
      expect(emitted.id).toBe('seg_0');
      expect(emitted.speaker).toBe('TÚ');
      expect(emitted.text).toBe('Hola co');
      expect(emitted.confidence).toBe(0.91);
      expect(emitted.language).toBe('es');
      expect(emitted.isPartial).toBe(true);
      expect(emitted.startTime).toBe(timestamp / 1000);
      expect(emitted.endTime).toBe((timestamp + 800) / 1000);
      expect(emitted.timestamp).toBe(timestamp);
    });

    it('uses default confidence 0.95 and language "es" if provider omits them', async () => {
      await service.start();

      mockAsr.transcribe.mockResolvedValueOnce({
        text: 'Parcial sin metadata'
      });

      const segmentSpy = vi.fn();
      service.on('segment', segmentSpy);

      const chunk = new Float32Array(512);
      mockAudioCapture.emit('speech-chunk', chunk, 2000);

      await new Promise((r) => setTimeout(r, 20));

      expect(segmentSpy).toHaveBeenCalledTimes(1);
      const emitted: TranscribedSegment = segmentSpy.mock.calls[0][0];
      expect(emitted.confidence).toBe(0.95);
      expect(emitted.language).toBe('es');
    });

    it('does not dispatch or emit when service is inactive', async () => {
      const segmentSpy = vi.fn();
      service.on('segment', segmentSpy);

      const chunk = new Float32Array(512);
      mockAudioCapture.emit('speech-chunk', chunk, 1000);

      await new Promise((r) => setTimeout(r, 20));

      expect(mockAsr.transcribe).not.toHaveBeenCalled();
      expect(segmentSpy).not.toHaveBeenCalled();
    });

    it('does not dispatch or emit when ASR provider is not ready', async () => {
      (mockAsr.isReady as ReturnType<typeof vi.fn>).mockReturnValue(false);
      await service.start();

      const segmentSpy = vi.fn();
      service.on('segment', segmentSpy);

      const chunk = new Float32Array(512);
      mockAudioCapture.emit('speech-chunk', chunk, 1000);

      await new Promise((r) => setTimeout(r, 20));

      expect(mockAsr.transcribe).not.toHaveBeenCalled();
      expect(segmentSpy).not.toHaveBeenCalled();
    });

    it('does not emit segment if ASR result text is empty', async () => {
      await service.start();
      mockAsr.transcribe.mockResolvedValueOnce({ text: '   ' });

      const segmentSpy = vi.fn();
      service.on('segment', segmentSpy);

      const chunk = new Float32Array(512);
      mockAudioCapture.emit('speech-chunk', chunk, 1000);

      await new Promise((r) => setTimeout(r, 20));

      expect(mockAsr.transcribe).toHaveBeenCalled();
      expect(segmentSpy).not.toHaveBeenCalled();
    });

    it('does not increment currentSegmentIndex for consecutive partial chunks', async () => {
      await service.start();

      mockAsr.transcribe
        .mockResolvedValueOnce({ text: 'Part 1' })
        .mockResolvedValueOnce({ text: 'Part 1 and 2' });

      const segments: TranscribedSegment[] = [];
      service.on('segment', (seg) => segments.push(seg));

      mockAudioCapture.emit('speech-chunk', new Float32Array(512), 1000);
      mockAudioCapture.emit('speech-chunk', new Float32Array(512), 1050);

      await new Promise((r) => setTimeout(r, 30));

      expect(segments).toHaveLength(2);
      expect(segments[0].id).toBe('seg_0');
      expect(segments[1].id).toBe('seg_0');
    });
  });

  describe('3. Final Speech Transcription (speech-end) & Speaker Identification', () => {
    it('dispatches final transcription with speaker "TÚ" for mic or undefined channel', async () => {
      await service.start();

      mockAsr.transcribe.mockResolvedValueOnce({
        text: 'Oración completa terminada',
        confidence: 0.99,
        language: 'es'
      });

      const segments: TranscribedSegment[] = [];
      service.on('segment', (seg) => segments.push(seg));

      const speechSegment: SpeechSegment = {
        id: 'vad_1',
        startTime: 1000,
        endTime: 3500,
        audioData: new Float32Array(16000),
        isComplete: true,
        channel: 'mic'
      };

      mockAudioCapture.emit('speech-end', speechSegment);

      await new Promise((r) => setTimeout(r, 30));

      expect(mockAsr.transcribe).toHaveBeenCalledWith(speechSegment.audioData, { isPartial: false });
      expect(segments.length).toBeGreaterThanOrEqual(1);

      const finalSeg = segments[0];
      expect(finalSeg.id).toBe('seg_0');
      expect(finalSeg.speaker).toBe('TÚ');
      expect(finalSeg.text).toBe('Oración completa terminada');
      expect(finalSeg.isPartial).toBe(false);
      expect(finalSeg.startTime).toBe(1); // 1000ms / 1000
      expect(finalSeg.endTime).toBe(3.5); // 3500ms / 1000
    });

    it('dispatches final transcription with speaker "INTERLOCUTOR" for system loopback channel', async () => {
      await service.start();

      mockAsr.transcribe.mockResolvedValueOnce({
        text: 'Speech from remote participant',
        confidence: 0.96,
        language: 'en'
      });

      const segments: TranscribedSegment[] = [];
      service.on('segment', (seg) => segments.push(seg));

      const speechSegment: SpeechSegment = {
        id: 'vad_2',
        startTime: 4000,
        endTime: 7000,
        audioData: new Float32Array(16000),
        isComplete: true,
        channel: 'system'
      };

      mockAudioCapture.emit('speech-end', speechSegment);

      await new Promise((r) => setTimeout(r, 30));

      expect(segments.length).toBeGreaterThanOrEqual(1);
      const finalSeg = segments[0];
      expect(finalSeg.id).toBe('seg_0');
      expect(finalSeg.speaker).toBe('INTERLOCUTOR');
      expect(finalSeg.text).toBe('Speech from remote participant');
      expect(finalSeg.isPartial).toBe(false);
    });

    it('increments segment id index monotonically across consecutive speech-end events', async () => {
      await service.start();

      mockAsr.transcribe
        .mockResolvedValueOnce({ text: 'First sentence' })
        .mockResolvedValueOnce({ text: 'Second sentence' });

      const segments: TranscribedSegment[] = [];
      service.on('segment', (seg) => segments.push(seg));

      mockAudioCapture.emit('speech-end', {
        id: 'vad_1',
        startTime: 1000,
        endTime: 2000,
        audioData: new Float32Array(500),
        isComplete: true,
        channel: 'mic'
      });

      await new Promise((r) => setTimeout(r, 30));

      mockAudioCapture.emit('speech-end', {
        id: 'vad_2',
        startTime: 3000,
        endTime: 4000,
        audioData: new Float32Array(500),
        isComplete: true,
        channel: 'mic'
      });

      await new Promise((r) => setTimeout(r, 30));

      const initialFinalSegs = segments.filter((s) => !s.translatedText);
      expect(initialFinalSegs).toHaveLength(2);
      expect(initialFinalSegs[0].id).toBe('seg_0');
      expect(initialFinalSegs[1].id).toBe('seg_1');
    });

    it('does not emit speech-end segment if transcribe returns empty text', async () => {
      await service.start();

      mockAsr.transcribe.mockResolvedValueOnce({ text: '' });

      const segmentSpy = vi.fn();
      service.on('segment', segmentSpy);

      mockAudioCapture.emit('speech-end', {
        id: 'vad_empty',
        startTime: 1000,
        endTime: 2000,
        audioData: new Float32Array(500),
        isComplete: true
      });

      await new Promise((r) => setTimeout(r, 20));

      expect(segmentSpy).not.toHaveBeenCalled();
    });
  });

  describe('4. Concurrent Translation Updates', () => {
    it('emits updated segment with translatedText for identical segment id when translation resolves', async () => {
      await service.start();

      mockAsr.transcribe.mockResolvedValueOnce({
        text: 'hello world',
        language: 'en',
        confidence: 0.97
      });

      vi.spyOn(mockTranslation, 'translate').mockResolvedValueOnce('hola mundo');

      const receivedSegments: TranscribedSegment[] = [];
      service.on('segment', (seg) => receivedSegments.push(seg));

      mockAudioCapture.emit('speech-end', {
        id: 'vad_trans',
        startTime: 1000,
        endTime: 2500,
        audioData: new Float32Array(1000),
        isComplete: true,
        channel: 'mic'
      });

      await new Promise((r) => setTimeout(r, 40));

      expect(mockTranslation.translate).toHaveBeenCalledWith('hello world', 'en');
      expect(receivedSegments).toHaveLength(2);

      // First emission: immediate final segment without translation
      expect(receivedSegments[0].id).toBe('seg_0');
      expect(receivedSegments[0].isPartial).toBe(false);
      expect(receivedSegments[0].text).toBe('hello world');
      expect(receivedSegments[0].translatedText).toBeUndefined();

      // Second emission: same segment id with translatedText populated
      expect(receivedSegments[1].id).toBe('seg_0');
      expect(receivedSegments[1].isPartial).toBe(false);
      expect(receivedSegments[1].text).toBe('hello world');
      expect(receivedSegments[1].translatedText).toBe('hola mundo');
    });

    it('does not emit additional segment if translation resolves to null or empty', async () => {
      await service.start();

      mockAsr.transcribe.mockResolvedValueOnce({
        text: 'No translation needed',
        language: 'es'
      });

      vi.spyOn(mockTranslation, 'translate').mockResolvedValueOnce(null);

      const receivedSegments: TranscribedSegment[] = [];
      service.on('segment', (seg) => receivedSegments.push(seg));

      mockAudioCapture.emit('speech-end', {
        id: 'vad_notrans',
        startTime: 1000,
        endTime: 2000,
        audioData: new Float32Array(1000),
        isComplete: true
      });

      await new Promise((r) => setTimeout(r, 30));

      expect(receivedSegments).toHaveLength(1);
      expect(receivedSegments[0].translatedText).toBeUndefined();
    });

    it('gracefully handles translation rejection without throwing or emitting extra segment', async () => {
      await service.start();

      mockAsr.transcribe.mockResolvedValueOnce({
        text: 'Error in translation service',
        language: 'en'
      });

      vi.spyOn(mockTranslation, 'translate').mockRejectedValueOnce(new Error('Network error'));

      const receivedSegments: TranscribedSegment[] = [];
      service.on('segment', (seg) => receivedSegments.push(seg));

      mockAudioCapture.emit('speech-end', {
        id: 'vad_err',
        startTime: 1000,
        endTime: 2000,
        audioData: new Float32Array(1000),
        isComplete: true
      });

      await new Promise((r) => setTimeout(r, 30));

      expect(receivedSegments).toHaveLength(1);
      expect(receivedSegments[0].text).toBe('Error in translation service');
    });
  });

  describe('5. Listener Cleanup on stop()', () => {
    it('removes speech-chunk and speech-end listeners when stopped', async () => {
      await service.start();

      expect(mockAudioCapture.listenerCount('speech-chunk')).toBe(1);
      expect(mockAudioCapture.listenerCount('speech-end')).toBe(1);

      await service.stop();

      expect(mockAudioCapture.listenerCount('speech-chunk')).toBe(0);
      expect(mockAudioCapture.listenerCount('speech-end')).toBe(0);
    });
  });
});
