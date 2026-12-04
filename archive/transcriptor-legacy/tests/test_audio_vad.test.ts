import { describe, it, expect, vi, beforeEach } from 'vitest';
import { CircularAudioBuffer } from '../src/modules/transcriptor/main/audio/audio-buffer.service';
import { SileroVADEngine } from '../src/modules/transcriptor/main/audio/silero-vad.engine';
import { SpeechSegment } from '../src/modules/transcriptor/shared/audio.types';

describe('AI Transcriptor - Audio Contracts, Buffer & Silero VAD v5 Engine', () => {
  // Helper to generate a speech-like sine wave frame (440 Hz vocal fundamental)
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

  describe('CircularAudioBuffer', () => {
    it('Test 1: CircularAudioBuffer writes and reads Float32 audio samples accurately', () => {
      const capacity = 1024;
      const buffer = new CircularAudioBuffer(capacity);

      expect(buffer.capacity()).toBe(capacity);
      expect(buffer.availableSamples()).toBe(0);
      expect(buffer.freeSpace()).toBe(capacity);

      // Create test data
      const sampleCount = 256;
      const testData = new Float32Array(sampleCount);
      for (let i = 0; i < sampleCount; i++) {
        testData[i] = (i + 1) * 0.001;
      }

      // Write test samples
      const written = buffer.write(testData);
      expect(written).toBe(sampleCount);
      expect(buffer.availableSamples()).toBe(sampleCount);
      expect(buffer.freeSpace()).toBe(capacity - sampleCount);

      // Peek without advancing read pointer
      const peeked = buffer.peek(100);
      expect(peeked.length).toBe(100);
      expect(peeked[0]).toBeCloseTo(0.001, 5);
      expect(peeked[99]).toBeCloseTo(0.1, 5);
      expect(buffer.availableSamples()).toBe(sampleCount); // Pointer did not advance

      // Read audio data and advance read pointer
      const readData = buffer.read(sampleCount);
      expect(readData.length).toBe(sampleCount);
      for (let i = 0; i < sampleCount; i++) {
        expect(readData[i]).toBeCloseTo(testData[i], 5);
      }
      expect(buffer.availableSamples()).toBe(0);
      expect(buffer.freeSpace()).toBe(capacity);

      // Clear buffer
      buffer.write(testData);
      expect(buffer.availableSamples()).toBe(sampleCount);
      buffer.clear();
      expect(buffer.availableSamples()).toBe(0);
      expect(buffer.freeSpace()).toBe(capacity);
    });

    it('Test 2: CircularAudioBuffer handles circular boundary wrap-around without buffer overflow', () => {
      // Small buffer of size 10 to thoroughly test wrap-around
      const capacity = 10;
      const buffer = new CircularAudioBuffer(capacity);

      // 1. Write 7 samples: [1, 2, 3, 4, 5, 6, 7]
      const firstBatch = new Float32Array([1, 2, 3, 4, 5, 6, 7]);
      expect(buffer.write(firstBatch)).toBe(7);
      expect(buffer.availableSamples()).toBe(7);
      expect(buffer.freeSpace()).toBe(3);

      // 2. Read 5 samples: [1, 2, 3, 4, 5] -> read pointer is now at index 5
      const firstRead = buffer.read(5);
      expect(Array.from(firstRead)).toEqual([1, 2, 3, 4, 5]);
      expect(buffer.availableSamples()).toBe(2); // contains [6, 7]
      expect(buffer.freeSpace()).toBe(8);

      // 3. Write 6 samples: [8, 9, 10, 11, 12, 13]
      // Write pointer starts at 7: samples [8, 9, 10] fill slots 7, 8, 9
      // Samples [11, 12, 13] wrap around to slots 0, 1, 2
      const secondBatch = new Float32Array([8, 9, 10, 11, 12, 13]);
      expect(buffer.write(secondBatch)).toBe(6);
      expect(buffer.availableSamples()).toBe(8); // 2 + 6 = 8
      expect(buffer.freeSpace()).toBe(2);

      // 4. Peek across the wrap-around boundary without consuming
      const peekAll = buffer.peek(8);
      expect(Array.from(peekAll)).toEqual([6, 7, 8, 9, 10, 11, 12, 13]);

      // Peek with offset across the boundary
      const peekOffset = buffer.peek(4, 2); // skip 6, 7 -> read 8, 9, 10, 11
      expect(Array.from(peekOffset)).toEqual([8, 9, 10, 11]);

      // 5. Read all 8 samples in FIFO order across circular boundary
      const secondRead = buffer.read(8);
      expect(Array.from(secondRead)).toEqual([6, 7, 8, 9, 10, 11, 12, 13]);
      expect(buffer.availableSamples()).toBe(0);
      expect(buffer.freeSpace()).toBe(capacity);

      // 6. Test overflow protection: attempting to write more than freeSpace
      const overflowBatch = new Float32Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
      const writtenCount = buffer.write(overflowBatch);
      expect(writtenCount).toBe(capacity); // Caps at capacity without memory overflow
      expect(buffer.availableSamples()).toBe(capacity);
      expect(buffer.freeSpace()).toBe(0);

      const excessWrite = buffer.write(new Float32Array([99]));
      expect(excessWrite).toBe(0); // Zero written when full
    });

    it('Test 3: CircularAudioBuffer skip() advances read pointer without allocation and sanitizes invalid inputs', () => {
      const buffer = new CircularAudioBuffer(10);
      const testData = new Float32Array([10, 20, 30, 40, 50, 60, 70, 80]);
      buffer.write(testData);

      expect(buffer.availableSamples()).toBe(8);

      // Skip 3 samples: [10, 20, 30]
      const skipped = buffer.skip(3);
      expect(skipped).toBe(3);
      expect(buffer.availableSamples()).toBe(5);

      // Peek remaining should start at 40
      const remaining = buffer.peek(5);
      expect(Array.from(remaining)).toEqual([40, 50, 60, 70, 80]);

      // Skip across wrap-around boundary:
      // Current read pointer = 3, write pointer = 8.
      // Write 4 more samples [90, 100, 110, 120] -> fills slots 8, 9, 0, 1.
      buffer.write(new Float32Array([90, 100, 110, 120]));
      expect(buffer.availableSamples()).toBe(9); // 5 + 4 = 9

      // Skip 6 samples: [40, 50, 60, 70, 80, 90] across boundary
      const skippedAcross = buffer.skip(6);
      expect(skippedAcross).toBe(6);
      expect(buffer.availableSamples()).toBe(3);

      const afterWrapRead = buffer.read(3);
      expect(Array.from(afterWrapRead)).toEqual([100, 110, 120]);
      expect(buffer.availableSamples()).toBe(0);

      // Test sanitization & edge cases:
      buffer.write(new Float32Array([1, 2, 3]));
      expect(buffer.skip(0)).toBe(0);
      expect(buffer.skip(-5)).toBe(0);
      expect(buffer.skip(NaN)).toBe(0);
      expect(buffer.skip(Infinity)).toBe(0);
      expect(buffer.skip(1.9)).toBe(1); // Sanitized with Math.floor
      expect(buffer.availableSamples()).toBe(2);

      // Skip remaining with oversized request:
      expect(buffer.skip(100)).toBe(2);
      expect(buffer.availableSamples()).toBe(0);

      // Sanitization in read and peek
      buffer.write(new Float32Array([1, 2, 3, 4, 5]));
      expect(buffer.read(NaN).length).toBe(0);
      expect(buffer.read(-1).length).toBe(0);
      expect(Array.from(buffer.read(2.8))).toEqual([1, 2]); // Floor to 2
      expect(buffer.peek(NaN).length).toBe(0);
      expect(buffer.peek(2, NaN).length).toBe(0);
      expect(Array.from(buffer.peek(2.7, 1.9))).toEqual([4, 5]); // Length floor=2, offset floor=1 -> [4, 5]
    });
  });

  describe('SileroVADEngine', () => {
    let engine: SileroVADEngine;

    beforeEach(() => {
      engine = new SileroVADEngine();
    });

    it('Test 4: SileroVADEngine categorizes silence (all zeros) vs active speech frames', () => {
      const config = engine.getConfig();
      expect(config.sampleRate).toBe(16000);
      expect(config.frameSize).toBe(512);
      expect(config.threshold).toBe(0.5);
      expect(config.minSilenceDurationMs).toBe(250);
      expect(config.maxSegmentDurationMs).toBe(5000);

      // Test Silence Frame (all zeros)
      const silenceFrame = createSilenceFrame(512);
      const silenceResult = engine.processFrame(silenceFrame);

      expect(silenceResult.isSpeech).toBe(false);
      expect(silenceResult.probability).toBeLessThan(0.5);
      expect(silenceResult.probability).toBe(0.0);
      expect(silenceResult.frameIndex).toBe(0);
      expect(silenceResult.timestamp).toBe(0);

      // Test Active Speech Frame (440Hz Sine Wave at 0.5 amplitude)
      const speechFrame = createSpeechFrame(512, 440, 16000);
      const speechResult = engine.processFrame(speechFrame);

      expect(speechResult.isSpeech).toBe(true);
      expect(speechResult.probability).toBeGreaterThanOrEqual(0.5);
      expect(speechResult.frameIndex).toBe(1);
      expect(speechResult.timestamp).toBe(32); // 512 / 16000 * 1000 = 32ms
    });

    it('Test 5: SileroVADEngine emits onSpeechStart and onSpeechEnd callbacks with complete SpeechSegment on silence pause', () => {
      const onSpeechStart = vi.fn();
      const onSpeechChunk = vi.fn();
      const onSpeechEnd = vi.fn();

      const vad = new SileroVADEngine(
        {
          sampleRate: 16000,
          frameSize: 512,
          threshold: 0.5,
          minSilenceDurationMs: 250
        },
        {
          onSpeechStart,
          onSpeechChunk,
          onSpeechEnd
        }
      );

      const speechFrame = createSpeechFrame(512);
      const silenceFrame = createSilenceFrame(512);

      // Feed 3 speech frames (3 * 32ms = 96ms of active speech)
      vad.processFrame(speechFrame);
      vad.processFrame(speechFrame);
      vad.processFrame(speechFrame);

      // Assert speech start triggered on frame 0
      expect(onSpeechStart).toHaveBeenCalledTimes(1);
      expect(onSpeechStart).toHaveBeenCalledWith(0);
      expect(onSpeechChunk).toHaveBeenCalledTimes(3);
      expect(onSpeechEnd).not.toHaveBeenCalled();
      expect(vad.isSpeaking).toBe(true);

      // Feed silence frames to exceed minSilenceDurationMs (250ms / 32ms = ~8 frames)
      // 8 frames * 32ms = 256ms of continuous silence
      for (let i = 0; i < 8; i++) {
        vad.processFrame(silenceFrame);
      }

      // onSpeechEnd should have been triggered once with the consolidated segment
      expect(onSpeechEnd).toHaveBeenCalledTimes(1);
      const segment: SpeechSegment = onSpeechEnd.mock.calls[0][0];

      expect(segment).toBeDefined();
      expect(segment.id).toMatch(/^seg_\d+_\d+$/);
      expect(segment.startTime).toBe(0);
      expect(segment.endTime).toBeGreaterThanOrEqual(96);
      expect(segment.isComplete).toBe(true);
      expect(segment.audioData).toBeInstanceOf(Float32Array);
      expect(segment.audioData.length).toBeGreaterThan(0);
      expect(vad.isSpeaking).toBe(false);
    });

    it('Test 6: SileroVADEngine splits prolonged speech exceeding max duration (5s)', () => {
      const onSpeechEnd = vi.fn();
      const onSpeechStart = vi.fn();
      const onSpeechChunk = vi.fn();

      const vad = new SileroVADEngine(
        {
          sampleRate: 16000,
          frameSize: 512,
          threshold: 0.5,
          maxSegmentDurationMs: 5000,
          overlapDurationMs: 200
        },
        {
          onSpeechStart,
          onSpeechChunk,
          onSpeechEnd
        }
      );

      const speechFrame = createSpeechFrame(512);

      // 5000ms / 32ms = 156.25 -> 157 frames reach 5024ms >= 5000ms
      // Feed 160 frames of continuous speech without pauses
      for (let i = 0; i < 160; i++) {
        vad.processFrame(speechFrame);
      }

      // Verify that prolonged speech was split at the 5.0s threshold
      expect(onSpeechEnd).toHaveBeenCalledTimes(1);
      const firstSegment: SpeechSegment = onSpeechEnd.mock.calls[0][0];

      expect(firstSegment.isComplete).toBe(true);
      expect(firstSegment.endTime - firstSegment.startTime).toBeGreaterThanOrEqual(5000);
      // Length should be at least 157 * 512 = 80384 samples
      expect(firstSegment.audioData.length).toBeGreaterThanOrEqual(80384);

      // Verify state machine continues speaking with overlap for seamless continuity
      expect(vad.isSpeaking).toBe(true);

      // Feed another 160 frames of continuous speech
      for (let i = 0; i < 160; i++) {
        vad.processFrame(speechFrame);
      }

      // Second segment should also have completed
      expect(onSpeechEnd).toHaveBeenCalledTimes(2);
      const secondSegment: SpeechSegment = onSpeechEnd.mock.calls[1][0];
      expect(secondSegment.isComplete).toBe(true);
      expect(secondSegment.endTime - secondSegment.startTime).toBeGreaterThanOrEqual(5000);
    });

    it('Test 7: SileroVADEngine.flush() packages and emits in-progress speech when stream terminates', () => {
      const onSpeechEnd = vi.fn();
      const onSpeechStart = vi.fn();
      const onSpeechChunk = vi.fn();

      const vad = new SileroVADEngine(
        {
          sampleRate: 16000,
          frameSize: 512,
          minSpeechDurationMs: 64,
          speechPadMs: 64
        },
        {
          onSpeechStart,
          onSpeechChunk,
          onSpeechEnd
        }
      );

      // When idle, flush returns null and does not emit
      expect(vad.flush()).toBeNull();
      expect(onSpeechEnd).not.toHaveBeenCalled();

      // Feed 4 speech frames (4 * 32ms = 128ms >= 64ms)
      const speechFrame = createSpeechFrame(512);
      vad.processFrame(speechFrame);
      vad.processFrame(speechFrame);
      vad.processFrame(speechFrame);
      vad.processFrame(speechFrame);

      expect(vad.isSpeaking).toBe(true);
      expect(onSpeechEnd).not.toHaveBeenCalled();

      // Flush in-progress speech
      const segment = vad.flush();
      expect(segment).not.toBeNull();
      expect(segment?.isComplete).toBe(true);
      expect(segment?.startTime).toBe(0);
      expect(segment?.endTime).toBe(128);
      expect(segment?.audioData.length).toBe(4 * 512);
      expect(onSpeechEnd).toHaveBeenCalledTimes(1);
      expect(onSpeechEnd).toHaveBeenCalledWith(segment);
      expect(vad.isSpeaking).toBe(false);

      // Subsequent flush returns null
      expect(vad.flush()).toBeNull();
    });

    it('Test 8: SileroVADEngine.reset() clears internal state machines, frames and speaking flags cleanly', () => {
      const vad = new SileroVADEngine();
      const speechFrame = createSpeechFrame(512);

      vad.processFrame(speechFrame);
      vad.processFrame(speechFrame);
      expect(vad.isSpeaking).toBe(true);

      vad.reset();
      expect(vad.isSpeaking).toBe(false);

      // After reset, fresh frame starts at frameIndex 0 and timestamp 0
      const silenceFrame = createSilenceFrame(512);
      const res = vad.processFrame(silenceFrame);
      expect(res.frameIndex).toBe(0);
      expect(res.timestamp).toBe(0);
      expect(vad.isSpeaking).toBe(false);
    });

    it('Test 9: SileroVADEngine discards transient 32ms clicks shorter than minSpeechDurationMs without emitting segment', () => {
      const onSpeechStart = vi.fn();
      const onSpeechEnd = vi.fn();

      const vad = new SileroVADEngine(
        {
          sampleRate: 16000,
          frameSize: 512,
          minSpeechDurationMs: 64, // 64ms required
          minSilenceDurationMs: 250
        },
        {
          onSpeechStart,
          onSpeechEnd
        }
      );

      const clickFrame = createSpeechFrame(512); // Single 32ms frame
      const silenceFrame = createSilenceFrame(512);

      // 1 single speech frame (32ms click < 64ms)
      vad.processFrame(clickFrame);
      expect(vad.isSpeaking).toBe(true);

      // Followed by silence exceeding minSilenceDurationMs (8 * 32ms = 256ms >= 250ms)
      for (let i = 0; i < 8; i++) {
        vad.processFrame(silenceFrame);
      }

      // Speech ended, but was discarded as false positive click:
      expect(vad.isSpeaking).toBe(false);
      expect(onSpeechEnd).not.toHaveBeenCalled();

      // Test flush() with click < minSpeechDurationMs
      vad.processFrame(clickFrame);
      expect(vad.isSpeaking).toBe(true);
      const flushed = vad.flush();
      expect(flushed).toBeNull();
      expect(onSpeechEnd).not.toHaveBeenCalled();
      expect(vad.isSpeaking).toBe(false);

      // Now test that valid speech >= 64ms is NOT discarded
      vad.processFrame(clickFrame);
      vad.processFrame(clickFrame); // 2 frames = 64ms >= 64ms
      for (let i = 0; i < 8; i++) {
        vad.processFrame(silenceFrame);
      }
      expect(onSpeechEnd).toHaveBeenCalledTimes(1);
    });

    it('Test 10: SileroVADEngine trims trailing silence down to speechPadMs and adjusts endTime', () => {
      const onSpeechEnd = vi.fn();

      const vad = new SileroVADEngine(
        {
          sampleRate: 16000,
          frameSize: 512,
          minSpeechDurationMs: 64,
          minSilenceDurationMs: 250,
          speechPadMs: 64 // 64ms pad
        },
        {
          onSpeechEnd
        }
      );

      const speechFrame = createSpeechFrame(512);
      const silenceFrame = createSilenceFrame(512);

      // 3 frames speech (96ms)
      vad.processFrame(speechFrame);
      vad.processFrame(speechFrame);
      vad.processFrame(speechFrame);

      // 8 frames silence (256ms) -> total 352ms
      for (let i = 0; i < 8; i++) {
        vad.processFrame(silenceFrame);
      }

      expect(onSpeechEnd).toHaveBeenCalledTimes(1);
      const segment: SpeechSegment = onSpeechEnd.mock.calls[0][0];

      // Total audio should be trimmed to speech (96ms) + speechPadMs (64ms) = 160ms
      // 160ms at 16000 Hz = 2560 samples (5 frames of 512)
      // Without trimming it would be 11 frames = 5632 samples
      expect(segment.audioData.length).toBe(2560);
      expect(segment.endTime).toBe(160);
      expect(segment.startTime).toBe(0);
    });
  });
});
