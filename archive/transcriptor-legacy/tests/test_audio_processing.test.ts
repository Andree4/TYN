import { describe, it, expect } from 'vitest';
import { downsampleTo16k, HighPassFilter } from '../src/modules/transcriptor/main/audio/resampler.service';
import { AudioTelemetry, AudioCaptureConfig } from '../src/modules/transcriptor/shared/audio.types';

describe('Audio Preprocessing - Resampler & High-Pass Filter', () => {
  describe('downsampleTo16k', () => {
    it('resamples 48kHz to 16kHz (48000 samples -> 16000 samples)', () => {
      const inputSampleRate = 48000;
      const inputLength = 48000;
      const input = new Float32Array(inputLength);

      // Generate a 400Hz sine wave at 48kHz
      for (let i = 0; i < inputLength; i++) {
        input[i] = Math.sin((2 * Math.PI * 400 * i) / inputSampleRate);
      }

      const resampled = downsampleTo16k(input, inputSampleRate);

      expect(resampled.length).toBe(16000);
      expect(resampled).toBeInstanceOf(Float32Array);

      // Verify downsampled signal retains 400Hz wave characteristics
      // At 16kHz, 400Hz has a period of 16000 / 400 = 40 samples
      expect(resampled[0]).toBeCloseTo(0, 3);
      expect(resampled[10]).toBeCloseTo(1, 2); // Quarter period = 10 samples -> peak ~ 1.0
      expect(resampled[20]).toBeCloseTo(0, 2); // Half period = 20 samples -> zero-crossing
      expect(resampled[30]).toBeCloseTo(-1, 2); // Three-quarter period = 30 samples -> trough ~ -1.0
    });

    it('resamples 44.1kHz to 16kHz (44100 samples -> 16000 samples)', () => {
      const inputSampleRate = 44100;
      const inputLength = 44100;
      const input = new Float32Array(inputLength);

      // Generate a 400Hz sine wave at 44.1kHz
      for (let i = 0; i < inputLength; i++) {
        input[i] = Math.sin((2 * Math.PI * 400 * i) / inputSampleRate);
      }

      const resampled = downsampleTo16k(input, inputSampleRate);

      expect(resampled.length).toBe(16000);
      expect(resampled).toBeInstanceOf(Float32Array);

      // Check boundary conditions and clamping
      for (let i = 0; i < resampled.length; i++) {
        expect(resampled[i]).toBeGreaterThanOrEqual(-1.0);
        expect(resampled[i]).toBeLessThanOrEqual(1.0);
      }
    });

    it('handles 16kHz passthrough by returning an independent clone', () => {
      const input = new Float32Array([0.0, 0.5, -0.5, 0.8, -0.8]);
      const resampled = downsampleTo16k(input, 16000);

      expect(resampled.length).toBe(input.length);
      expect(resampled).not.toBe(input); // Must be a clone (different reference)
      expect(resampled.buffer).not.toBe(input.buffer);
      expect(Array.from(resampled)).toEqual(Array.from(input));
    });

    it('clamps out-of-range sample values strictly between -1.0 and 1.0', () => {
      const input = new Float32Array([2.5, 0.0, -3.0, 0.0, 1.2]);
      // Resample from 32kHz to 16kHz (ratio 2: indices 0, 2, 4...)
      const resampled = downsampleTo16k(input, 32000);

      expect(resampled.length).toBe(Math.floor(input.length * (16000 / 32000)));
      for (let i = 0; i < resampled.length; i++) {
        expect(resampled[i]).toBeLessThanOrEqual(1.0);
        expect(resampled[i]).toBeGreaterThanOrEqual(-1.0);
      }
      expect(resampled[0]).toBe(1.0);
      expect(resampled[1]).toBe(-1.0);
    });

    it('throws an error for non-positive or invalid inputSampleRate', () => {
      const input = new Float32Array(100);
      expect(() => downsampleTo16k(input, 0)).toThrow('Invalid inputSampleRate');
      expect(() => downsampleTo16k(input, -16000)).toThrow('Invalid inputSampleRate');
    });
  });

  describe('HighPassFilter (80Hz cutoff @ 16kHz)', () => {
    it('completely blocks DC signal (0Hz constant signal)', () => {
      const filter = new HighPassFilter(80, 16000);
      const sampleCount = 16000; // 1 second of audio
      const dcSignal = new Float32Array(sampleCount);
      dcSignal.fill(1.0); // Constant 1.0 DC offset

      const filtered = filter.process(dcSignal);

      expect(filtered.length).toBe(sampleCount);

      // Initial response starts near alpha, but decays exponentially alpha^n -> 0
      // In steady state (e.g. after ~1000 samples / 62.5ms), output must be effectively 0
      for (let i = 1000; i < sampleCount; i++) {
        expect(Math.abs(filtered[i])).toBeLessThan(1e-4);
      }

      // Final sample should be practically 0
      expect(Math.abs(filtered[sampleCount - 1])).toBeLessThan(1e-6);
    });

    it('passes 1000Hz sine wave with minimal attenuation (< 5%)', () => {
      const sampleRate = 16000;
      const freq = 1000;
      const sampleCount = 16000; // 1 second
      const input = new Float32Array(sampleCount);

      for (let i = 0; i < sampleCount; i++) {
        input[i] = Math.sin((2 * Math.PI * freq * i) / sampleRate);
      }

      const filter = new HighPassFilter(80, sampleRate);
      const filtered = filter.process(input);

      // Measure amplitude in steady state (skip initial 1000 transient samples)
      const steadyStateInput = input.subarray(2000, 14000);
      const steadyStateOutput = filtered.subarray(2000, 14000);

      // Calculate RMS for steady-state input and output
      let sumSqIn = 0;
      let sumSqOut = 0;
      for (let i = 0; i < steadyStateInput.length; i++) {
        sumSqIn += steadyStateInput[i] * steadyStateInput[i];
        sumSqOut += steadyStateOutput[i] * steadyStateOutput[i];
      }
      const rmsIn = Math.sqrt(sumSqIn / steadyStateInput.length);
      const rmsOut = Math.sqrt(sumSqOut / steadyStateOutput.length);

      const attenuation = (rmsIn - rmsOut) / rmsIn;

      // Attenuation must be less than 5% (0.05)
      expect(attenuation).toBeGreaterThanOrEqual(0);
      expect(attenuation).toBeLessThan(0.05);

      // Peak amplitude in steady state should also be >= 0.95
      let peakOut = 0;
      for (let i = 0; i < steadyStateOutput.length; i++) {
        const absVal = Math.abs(steadyStateOutput[i]);
        if (absVal > peakOut) peakOut = absVal;
      }
      expect(peakOut).toBeGreaterThan(0.95);
      expect(peakOut).toBeLessThanOrEqual(1.0);
    });

    it('reset() clears filter state', () => {
      const filter = new HighPassFilter(80, 16000);
      const testChunk = new Float32Array([0.5, 0.8, 0.9, 0.2, -0.4]);

      // First run from clean state
      const initialRun = filter.process(testChunk);

      // Running more samples advances state
      filter.process(new Float32Array([1.0, 1.0, 1.0]));

      // Without reset, processing testChunk gives different values
      const continuousRun = filter.process(testChunk);
      expect(Array.from(continuousRun)).not.toEqual(Array.from(initialRun));

      // Reset filter
      filter.reset();

      // After reset, processing testChunk must produce identical results to fresh state
      const resetRun = filter.process(testChunk);
      expect(Array.from(resetRun)).toEqual(Array.from(initialRun));
    });
  });

  describe('AudioTelemetry & AudioCaptureConfig Types', () => {
    it('validates AudioTelemetry and AudioCaptureConfig interface shapes', () => {
      const telemetry: AudioTelemetry = {
        micLevel: 0.75,
        systemLevel: 0.42,
        isSpeaking: true,
        timestamp: Date.now()
      };

      expect(telemetry.micLevel).toBe(0.75);
      expect(telemetry.systemLevel).toBe(0.42);
      expect(telemetry.isSpeaking).toBe(true);
      expect(typeof telemetry.timestamp).toBe('number');

      const config: AudioCaptureConfig = {
        enableMic: true,
        enableSystem: false,
        sampleRate: 16000
      };

      expect(config.enableMic).toBe(true);
      expect(config.enableSystem).toBe(false);
      expect(config.sampleRate).toBe(16000);
    });
  });
});
