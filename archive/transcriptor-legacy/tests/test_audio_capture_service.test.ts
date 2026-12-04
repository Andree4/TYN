import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  AudioCaptureService,
  audioCaptureService
} from '../src/modules/transcriptor/main/audio/audio-capture.service';
import { CircularAudioBuffer } from '../src/modules/transcriptor/main/audio/audio-buffer.service';
import { HighPassFilter } from '../src/modules/transcriptor/main/audio/resampler.service';
import { SileroVADEngine } from '../src/modules/transcriptor/main/audio/silero-vad.engine';
import { AudioTelemetry, SpeechSegment } from '../src/modules/transcriptor/shared/audio.types';

describe('AudioCaptureService - Coordinador de Captura y Telemetría RMS', () => {
  let service: AudioCaptureService;

  // Helper to generate a speech-like 440Hz sine wave frame
  function createSpeechFrame(samples: number = 512, freq: number = 440, sampleRate: number = 16000): Float32Array {
    const frame = new Float32Array(samples);
    for (let i = 0; i < samples; i++) {
      frame[i] = 0.5 * Math.sin((2 * Math.PI * freq * i) / sampleRate);
    }
    return frame;
  }

  // Helper to generate a silence frame (all zeros)
  function createSilenceFrame(samples: number = 512): Float32Array {
    return new Float32Array(samples);
  }

  beforeEach(() => {
    service = new AudioCaptureService();
  });

  describe('1. Initialization and default state', () => {
    it('initializes with default state, zero levels, and capturing false', () => {
      expect(service.isCapturing()).toBe(false);
      expect(service.getMicLevel()).toBe(0);
      expect(service.getSystemLevel()).toBe(0);
      expect(service.getCaptureConfig()).toBeUndefined();
    });

    it('initializes default CircularAudioBuffers with 30s @ 16kHz capacity', () => {
      const micBuffer = service.getMicBuffer();
      const systemBuffer = service.getSystemBuffer();

      expect(micBuffer).toBeInstanceOf(CircularAudioBuffer);
      expect(systemBuffer).toBeInstanceOf(CircularAudioBuffer);
      expect(micBuffer.capacity()).toBe(16000 * 30);
      expect(systemBuffer.capacity()).toBe(16000 * 30);
      expect(micBuffer.availableSamples()).toBe(0);
      expect(systemBuffer.availableSamples()).toBe(0);
    });

    it('initializes default HighPassFilter and SileroVADEngine', () => {
      const filter = service.getFilter();
      const vad = service.getVadEngine();

      expect(filter).toBeInstanceOf(HighPassFilter);
      expect(filter.getCutoffHz()).toBe(80);
      expect(filter.getSampleRate()).toBe(16000);

      expect(vad).toBeInstanceOf(SileroVADEngine);
      expect(vad.getConfig().sampleRate).toBe(16000);
      expect(vad.getConfig().frameSize).toBe(512);
      expect(vad.isSpeaking).toBe(false);
    });

    it('exports a valid singleton instance audioCaptureService', () => {
      expect(audioCaptureService).toBeDefined();
      expect(audioCaptureService).toBeInstanceOf(AudioCaptureService);
      expect(typeof audioCaptureService.feedAudioChunk).toBe('function');
      expect(typeof audioCaptureService.calculateRmsLevel).toBe('function');
    });

    it('allows dependency injection via options object', () => {
      const customVad = new SileroVADEngine({ frameSize: 512 });
      const customMicBuf = new CircularAudioBuffer(2048);
      const customSysBuf = new CircularAudioBuffer(2048);
      const customFilter = new HighPassFilter(100, 16000);

      const injectedService = new AudioCaptureService({
        vadEngine: customVad,
        micBuffer: customMicBuf,
        systemBuffer: customSysBuf,
        filter: customFilter
      });

      expect(injectedService.getVadEngine()).toBe(customVad);
      expect(injectedService.getMicBuffer()).toBe(customMicBuf);
      expect(injectedService.getSystemBuffer()).toBe(customSysBuf);
      expect(injectedService.getFilter()).toBe(customFilter);
    });

    it('allows dependency injection via positional parameters', () => {
      const customVad = new SileroVADEngine();
      const customMicBuf = new CircularAudioBuffer(1024);
      const customSysBuf = new CircularAudioBuffer(1024);
      const customFilter = new HighPassFilter(120, 16000);

      const injectedService = new AudioCaptureService(
        customVad,
        customMicBuf,
        customSysBuf,
        customFilter
      );

      expect(injectedService.getVadEngine()).toBe(customVad);
      expect(injectedService.getMicBuffer().capacity()).toBe(1024);
      expect(injectedService.getSystemBuffer().capacity()).toBe(1024);
      expect(injectedService.getFilter().getCutoffHz()).toBe(120);
    });
  });

  describe('2. Accurate RMS level calculation', () => {
    it('returns 0.0 for silence (all zeros) or empty arrays', () => {
      const silence = createSilenceFrame(512);
      expect(service.calculateRmsLevel(silence)).toBe(0);

      const empty = new Float32Array(0);
      expect(service.calculateRmsLevel(empty)).toBe(0);

      const subThreshold = new Float32Array([1e-8, -1e-8, 1e-9]);
      expect(service.calculateRmsLevel(subThreshold)).toBe(0);
    });

    it('accurately calculates active signals to be > 0.2 and <= 1.0', () => {
      // 440Hz vocal sine wave at 0.5 amplitude
      const speech = createSpeechFrame(512, 440, 16000);
      const level = service.calculateRmsLevel(speech);

      // RMS of 0.5 * sin wave is ~0.3536
      expect(level).toBeGreaterThan(0.2);
      expect(level).toBeLessThanOrEqual(1.0);
      expect(level).toBeCloseTo(0.3536, 2);

      // 0.3 amplitude sine wave -> RMS ~0.212
      const moderateSpeech = createSpeechFrame(512, 440, 16000);
      for (let i = 0; i < moderateSpeech.length; i++) {
        moderateSpeech[i] = 0.3 * Math.sin((2 * Math.PI * 440 * i) / 16000);
      }
      const moderateLevel = service.calculateRmsLevel(moderateSpeech);
      expect(moderateLevel).toBeGreaterThan(0.2);
      expect(moderateLevel).toBeLessThanOrEqual(1.0);
    });

    it('clamps full scale and overloaded signals cleanly to 1.0', () => {
      const fullScale = new Float32Array(512).fill(1.0);
      expect(service.calculateRmsLevel(fullScale)).toBe(1.0);

      const overloaded = new Float32Array(512).fill(2.5);
      expect(service.calculateRmsLevel(overloaded)).toBe(1.0);
    });

    it('sanitizes non-finite values (NaN / Infinity)', () => {
      const noisy = new Float32Array([NaN, 0.5, Infinity, -Infinity, 0.5]);
      const level = service.calculateRmsLevel(noisy);
      expect(level).toBeGreaterThan(0);
      expect(level).toBeLessThanOrEqual(1.0);
    });
  });

  describe('3. feedAudioChunk on "mic" channel', () => {
    it('triggers resampling when sampleRate is not 16000Hz (e.g. 48kHz)', () => {
      const sampleRate48k = 48000;
      const inputLength = 4800; // 0.1s at 48kHz -> should downsample to 1600 samples
      const pcm48k = new Float32Array(inputLength);
      for (let i = 0; i < inputLength; i++) {
        pcm48k[i] = 0.5 * Math.sin((2 * Math.PI * 440 * i) / sampleRate48k);
      }

      service.feedAudioChunk('mic', pcm48k, sampleRate48k);

      // Verify micBuffer received 1600 samples
      expect(service.getMicBuffer().availableSamples()).toBe(1600);
      expect(service.getMicLevel()).toBeGreaterThan(0.2);
    });

    it('filters mic audio through HighPassFilter', () => {
      const mockFilter = {
        process: vi.fn((input: Float32Array) => new Float32Array(input)),
        reset: vi.fn()
      } as unknown as HighPassFilter;

      const filterService = new AudioCaptureService({ filter: mockFilter });
      const chunk = createSpeechFrame(512);

      filterService.feedAudioChunk('mic', chunk, 16000);

      expect(mockFilter.process).toHaveBeenCalledTimes(1);
      expect(mockFilter.process).toHaveBeenCalledWith(chunk);
    });

    it('slices audio into 512-sample frames and runs SileroVADEngine.processFrame', () => {
      const processFrameSpy = vi.spyOn(service.getVadEngine(), 'processFrame');
      const speechChunkSpy = vi.fn();
      service.on('speech-chunk', speechChunkSpy);

      // Feed 1024 samples (exactly 2 frames)
      const chunk1024 = createSpeechFrame(1024);
      service.feedAudioChunk('mic', chunk1024, 16000);

      expect(processFrameSpy).toHaveBeenCalledTimes(2);
      expect(speechChunkSpy).toHaveBeenCalledTimes(2);
      expect(speechChunkSpy).toHaveBeenCalledWith(expect.any(Float32Array), true);
    });

    it('handles arbitrary chunk sizes by buffering remaining samples across feeds', () => {
      const processFrameSpy = vi.spyOn(service.getVadEngine(), 'processFrame');

      // 1. Feed 300 samples (less than 512) -> should buffer, 0 frames processed
      service.feedAudioChunk('mic', createSpeechFrame(300), 16000);
      expect(processFrameSpy).toHaveBeenCalledTimes(0);

      // 2. Feed 300 more samples (total 600) -> 1 frame processed (512), 88 samples remain buffered
      service.feedAudioChunk('mic', createSpeechFrame(300), 16000);
      expect(processFrameSpy).toHaveBeenCalledTimes(1);

      // 3. Feed 424 samples (88 + 424 = 512) -> 1 more frame processed (total 2)
      service.feedAudioChunk('mic', createSpeechFrame(424), 16000);
      expect(processFrameSpy).toHaveBeenCalledTimes(2);
    });

    it('emits telemetry event with updated micLevel, systemLevel, isSpeaking, timestamp', () => {
      const telemetrySpy = vi.fn();
      service.on('telemetry', telemetrySpy);

      const chunk = createSpeechFrame(512);
      service.feedAudioChunk('mic', chunk, 16000);

      expect(telemetrySpy).toHaveBeenCalledTimes(1);
      const data: AudioTelemetry = telemetrySpy.mock.calls[0][0];

      expect(data.micLevel).toBeGreaterThan(0.2);
      expect(data.micLevel).toBeLessThanOrEqual(1.0);
      expect(data.systemLevel).toBe(0); // System hasn't been fed
      expect(data.isSpeaking).toBe(true); // Active speech frame triggered speaking
      expect(typeof data.timestamp).toBe('number');
      expect(data.timestamp).toBeGreaterThan(0);
    });

    it('ignores empty or null audio chunks gracefully', () => {
      const telemetrySpy = vi.fn();
      service.on('telemetry', telemetrySpy);

      service.feedAudioChunk('mic', new Float32Array(0), 16000);
      service.feedAudioChunk('mic', null as unknown as Float32Array, 16000);

      expect(telemetrySpy).not.toHaveBeenCalled();
      expect(service.getMicBuffer().availableSamples()).toBe(0);
    });
  });

  describe('4. feedAudioChunk on "system" channel', () => {
    it('updates systemLevel in telemetry without running HighPassFilter or SileroVAD', () => {
      const filterProcessSpy = vi.spyOn(service.getFilter(), 'process');
      const vadProcessSpy = vi.spyOn(service.getVadEngine(), 'processFrame');
      const telemetrySpy = vi.fn();
      service.on('telemetry', telemetrySpy);

      const sysChunk = createSpeechFrame(512); // Active loopback audio
      service.feedAudioChunk('system', sysChunk, 16000);

      expect(filterProcessSpy).not.toHaveBeenCalled();
      expect(vadProcessSpy).not.toHaveBeenCalled();
      expect(service.getSystemBuffer().availableSamples()).toBe(512);
      expect(service.getMicBuffer().availableSamples()).toBe(0);

      expect(telemetrySpy).toHaveBeenCalledTimes(1);
      const data: AudioTelemetry = telemetrySpy.mock.calls[0][0];

      expect(data.systemLevel).toBeGreaterThan(0.2);
      expect(data.systemLevel).toBeLessThanOrEqual(1.0);
      expect(data.micLevel).toBe(0);
      expect(data.isSpeaking).toBe(false);
    });

    it('handles system resampling when rate is not 16000Hz (e.g. 44.1kHz)', () => {
      const sampleRate44k = 44100;
      const inputLength = 4410; // 0.1s -> resamples to 1600 samples
      const pcm44k = new Float32Array(inputLength).fill(0.4);

      service.feedAudioChunk('system', pcm44k, sampleRate44k);

      expect(service.getSystemBuffer().availableSamples()).toBe(1600);
      expect(service.getSystemLevel()).toBeGreaterThan(0.2);
    });
  });

  describe('5. startCapture and stopCapture lifecycle transitions', () => {
    it('manages isCapturing state transitions accurately', async () => {
      expect(service.isCapturing()).toBe(false);

      const startResult = await service.startCapture();
      expect(startResult).toBe(true);
      expect(service.isCapturing()).toBe(true);

      // Calling startCapture again is idempotent and returns true
      const secondStart = await service.startCapture();
      expect(secondStart).toBe(true);
      expect(service.isCapturing()).toBe(true);

      // Stop capture
      const stopResult = await service.stopCapture();
      expect(stopResult).toBe(true);
      expect(service.isCapturing()).toBe(false);

      // Calling stopCapture when already stopped returns false
      const secondStop = await service.stopCapture();
      expect(secondStop).toBe(false);
      expect(service.isCapturing()).toBe(false);
    });

    it('stores capture configuration when passed to startCapture', async () => {
      await service.startCapture({
        enableMic: true,
        enableSystem: false,
        sampleRate: 48000
      });

      const config = service.getCaptureConfig();
      expect(config).toBeDefined();
      expect(config?.enableMic).toBe(true);
      expect(config?.enableSystem).toBe(false);
      expect(config?.sampleRate).toBe(48000);
    });
  });

  describe('6. VAD event propagation (speech-start, speech-end)', () => {
    it('propagates speech-start and speech-end events through EventEmitter', () => {
      const speechStartSpy = vi.fn();
      const speechEndSpy = vi.fn();

      service.on('speech-start', speechStartSpy);
      service.on('speech-end', speechEndSpy);

      const speechFrame = createSpeechFrame(512);
      const silenceFrame = createSilenceFrame(512);

      // 1. Feed 3 speech frames (96ms active speech)
      service.feedAudioChunk('mic', speechFrame, 16000);
      service.feedAudioChunk('mic', speechFrame, 16000);
      service.feedAudioChunk('mic', speechFrame, 16000);

      expect(speechStartSpy).toHaveBeenCalledTimes(1);
      expect(typeof speechStartSpy.mock.calls[0][0]).toBe('number');
      expect(speechEndSpy).not.toHaveBeenCalled();

      // 2. Feed 8 silence frames (256ms silence, exceeding 250ms minSilenceDurationMs)
      for (let i = 0; i < 8; i++) {
        service.feedAudioChunk('mic', silenceFrame, 16000);
      }

      expect(speechEndSpy).toHaveBeenCalledTimes(1);
      const segment: SpeechSegment = speechEndSpy.mock.calls[0][0];
      expect(segment).toBeDefined();
      expect(segment.id).toMatch(/^seg_/);
      expect(segment.isComplete).toBe(true);
      expect(segment.audioData.length).toBeGreaterThan(0);
      expect(segment.channel).toBe('mic');
    });
  });

  describe('7. flush() produces segment when speech was active', () => {
    it('returns completed SpeechSegment when speech was active at stream termination', () => {
      const speechEndSpy = vi.fn();
      service.on('speech-end', speechEndSpy);

      // Feed active speech frames
      service.feedAudioChunk('mic', createSpeechFrame(512), 16000);
      service.feedAudioChunk('mic', createSpeechFrame(512), 16000);
      service.feedAudioChunk('mic', createSpeechFrame(512), 16000);

      expect(service.getVadEngine().isSpeaking).toBe(true);

      // Flush before silence pause completes
      const segment = service.flush();

      expect(segment).not.toBeNull();
      expect(segment?.isComplete).toBe(true);
      expect(segment?.audioData).toBeInstanceOf(Float32Array);
      expect(segment?.audioData.length).toBeGreaterThan(0);
      expect(speechEndSpy).toHaveBeenCalledTimes(1);
      expect(speechEndSpy).toHaveBeenCalledWith(segment);
    });

    it('returns null when flush() is invoked without active speech', () => {
      expect(service.flush()).toBeNull();

      // Even with pure silence fed
      service.feedAudioChunk('mic', createSilenceFrame(512), 16000);
      expect(service.flush()).toBeNull();
    });
  });

  describe('8. reset() clears internal state and buffers', () => {
    it('resets circular buffers, filter, vadEngine, levels, and remainder', async () => {
      await service.startCapture();

      // Feed audio to populate state
      service.feedAudioChunk('mic', createSpeechFrame(512), 16000);
      service.feedAudioChunk('system', createSpeechFrame(512), 16000);

      expect(service.getMicBuffer().availableSamples()).toBeGreaterThan(0);
      expect(service.getSystemBuffer().availableSamples()).toBeGreaterThan(0);
      expect(service.getMicLevel()).toBeGreaterThan(0);
      expect(service.getSystemLevel()).toBeGreaterThan(0);
      expect(service.isCapturing()).toBe(true);

      // Reset
      service.reset();

      expect(service.getMicBuffer().availableSamples()).toBe(0);
      expect(service.getSystemBuffer().availableSamples()).toBe(0);
      expect(service.getMicLevel()).toBe(0);
      expect(service.getSystemLevel()).toBe(0);
      expect(service.isCapturing()).toBe(false);
      expect(service.getVadEngine().isSpeaking).toBe(false);
      expect(service.getCaptureConfig()).toBeUndefined();
    });
  });
});
