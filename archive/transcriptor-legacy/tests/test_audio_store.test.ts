import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useAudioStore } from '../src/modules/transcriptor/renderer/store/useAudioStore';
import type { AudioCaptureConfig, AudioTelemetry, SpeechSegment } from '../src/modules/transcriptor/shared/audio.types';
import type { TynAPI } from '../src/shared/types';

describe('useAudioStore - Reactive Zustand Audio Store & IPC Integration', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    // Reset store state to initial defaults
    useAudioStore.setState({
      isCapturing: false,
      micLevel: 0,
      systemLevel: 0,
      isSpeaking: false,
      lastSegment: null
    });

    // Clear window.tynAPI
    // @ts-ignore
    delete window.tynAPI;
  });

  afterEach(() => {
    // @ts-ignore
    delete window.tynAPI;
  });

  describe('1. Default Store State', () => {
    it('initializes with default state values', () => {
      const state = useAudioStore.getState();
      expect(state.isCapturing).toBe(false);
      expect(state.micLevel).toBe(0);
      expect(state.systemLevel).toBe(0);
      expect(state.isSpeaking).toBe(false);
      expect(state.lastSegment).toBeNull();
    });

    it('exposes all required actions', () => {
      const state = useAudioStore.getState();
      expect(typeof state.updateTelemetry).toBe('function');
      expect(typeof state.setLastSegment).toBe('function');
      expect(typeof state.startCapture).toBe('function');
      expect(typeof state.stopCapture).toBe('function');
      expect(typeof state.initAudioListeners).toBe('function');
    });
  });

  describe('2. Telemetry Updates', () => {
    it('updates micLevel, systemLevel, and isSpeaking correctly', () => {
      const telemetry: AudioTelemetry = {
        micLevel: 0.65,
        systemLevel: 0.42,
        isSpeaking: true,
        timestamp: Date.now()
      };

      useAudioStore.getState().updateTelemetry(telemetry);

      const state = useAudioStore.getState();
      expect(state.micLevel).toBe(0.65);
      expect(state.systemLevel).toBe(0.42);
      expect(state.isSpeaking).toBe(true);
    });

    it('handles partial telemetry updates preserving existing values', () => {
      useAudioStore.getState().updateTelemetry({
        micLevel: 0.8,
        systemLevel: 0.3,
        isSpeaking: true,
        timestamp: Date.now()
      });

      // Partial update only changing micLevel
      useAudioStore.getState().updateTelemetry({ micLevel: 0.25 });

      let state = useAudioStore.getState();
      expect(state.micLevel).toBe(0.25);
      expect(state.systemLevel).toBe(0.3);
      expect(state.isSpeaking).toBe(true);

      // Partial update with 0 or false values
      useAudioStore.getState().updateTelemetry({ micLevel: 0, isSpeaking: false });

      state = useAudioStore.getState();
      expect(state.micLevel).toBe(0);
      expect(state.systemLevel).toBe(0.3);
      expect(state.isSpeaking).toBe(false);
    });

    it('updates and resets lastSegment via setLastSegment', () => {
      const segment: SpeechSegment = {
        id: 'seg-1',
        startTime: 100,
        endTime: 600,
        audioData: new Float32Array([0.1, 0.2, 0.3]),
        isComplete: true,
        channel: 'mic'
      };

      useAudioStore.getState().setLastSegment(segment);
      expect(useAudioStore.getState().lastSegment).toEqual(segment);

      useAudioStore.getState().setLastSegment(null);
      expect(useAudioStore.getState().lastSegment).toBeNull();
    });
  });

  describe('3. startCapture & stopCapture Transitions', () => {
    it('uses window.tynAPI.audio.startCapture and stopCapture when available', async () => {
      const mockStartCapture = vi.fn().mockResolvedValue(true);
      const mockStopCapture = vi.fn().mockResolvedValue(true);

      window.tynAPI = {
        audio: {
          startCapture: mockStartCapture,
          stopCapture: mockStopCapture,
          isCapturing: vi.fn().mockResolvedValue(false),
          feedAudioChunk: vi.fn(),
          onTelemetry: vi.fn(),
          onSpeechSegment: vi.fn(),
          openPrivacySettings: vi.fn()
        }
      } as unknown as TynAPI;

      const config: AudioCaptureConfig = { enableMic: true, enableSystem: false, sampleRate: 16000 };
      const startResult = await useAudioStore.getState().startCapture(config);

      expect(mockStartCapture).toHaveBeenCalledWith(config);
      expect(startResult).toBe(true);
      expect(useAudioStore.getState().isCapturing).toBe(true);

      // Set some non-zero telemetry levels before stopping
      useAudioStore.getState().updateTelemetry({ micLevel: 0.7, systemLevel: 0.5, isSpeaking: true });

      const stopResult = await useAudioStore.getState().stopCapture();

      expect(mockStopCapture).toHaveBeenCalled();
      expect(stopResult).toBe(true);
      expect(useAudioStore.getState().isCapturing).toBe(false);
      expect(useAudioStore.getState().micLevel).toBe(0);
      expect(useAudioStore.getState().systemLevel).toBe(0);
      expect(useAudioStore.getState().isSpeaking).toBe(false);
    });

    it('does not transition isCapturing to true if startCapture fails', async () => {
      const mockStartCapture = vi.fn().mockResolvedValue(false);

      window.tynAPI = {
        audio: {
          startCapture: mockStartCapture
        }
      } as unknown as TynAPI;

      const result = await useAudioStore.getState().startCapture();

      expect(result).toBe(false);
      expect(useAudioStore.getState().isCapturing).toBe(false);
    });

    it('handles startCapture rejection gracefully', async () => {
      const mockStartCapture = vi.fn().mockRejectedValue(new Error('Audio hardware busy'));

      window.tynAPI = {
        audio: {
          startCapture: mockStartCapture
        }
      } as unknown as TynAPI;

      const result = await useAudioStore.getState().startCapture();

      expect(result).toBe(false);
      expect(useAudioStore.getState().isCapturing).toBe(false);
    });

    it('handles stopCapture rejection gracefully', async () => {
      const mockStopCapture = vi.fn().mockRejectedValue(new Error('IPC channel closed'));

      window.tynAPI = {
        audio: {
          stopCapture: mockStopCapture
        }
      } as unknown as TynAPI;

      useAudioStore.setState({ isCapturing: true, micLevel: 0.8 });

      const result = await useAudioStore.getState().stopCapture();

      expect(result).toBe(false);
      expect(useAudioStore.getState().isCapturing).toBe(true);
    });

    it('provides graceful browser fallback when window.tynAPI is not present', async () => {
      // No window.tynAPI defined
      expect(window.tynAPI).toBeUndefined();

      const startResult = await useAudioStore.getState().startCapture();
      expect(startResult).toBe(true);
      expect(useAudioStore.getState().isCapturing).toBe(true);

      useAudioStore.getState().updateTelemetry({ micLevel: 0.9, isSpeaking: true });

      const stopResult = await useAudioStore.getState().stopCapture();
      expect(stopResult).toBe(true);
      expect(useAudioStore.getState().isCapturing).toBe(false);
      expect(useAudioStore.getState().micLevel).toBe(0);
      expect(useAudioStore.getState().isSpeaking).toBe(false);
    });
  });

  describe('4. initAudioListeners Subscription & Cleanup', () => {
    it('subscribes to onTelemetry and onSpeechSegment, updating state on events', () => {
      let registeredTelemetryCb: ((telemetry: AudioTelemetry) => void) | null = null;
      let registeredSegmentCb: ((segment: SpeechSegment) => void) | null = null;

      const mockUnsubTelemetry = vi.fn();
      const mockUnsubSegment = vi.fn();

      const mockOnTelemetry = vi.fn().mockImplementation((cb) => {
        registeredTelemetryCb = cb;
        return mockUnsubTelemetry;
      });

      const mockOnSpeechSegment = vi.fn().mockImplementation((cb) => {
        registeredSegmentCb = cb;
        return mockUnsubSegment;
      });

      window.tynAPI = {
        audio: {
          onTelemetry: mockOnTelemetry,
          onSpeechSegment: mockOnSpeechSegment
        }
      } as unknown as TynAPI;

      const cleanup = useAudioStore.getState().initAudioListeners();

      expect(mockOnTelemetry).toHaveBeenCalledTimes(1);
      expect(mockOnSpeechSegment).toHaveBeenCalledTimes(1);

      // Simulate telemetry event incoming from IPC
      const testTelemetry: AudioTelemetry = {
        micLevel: 0.55,
        systemLevel: 0.12,
        isSpeaking: true,
        timestamp: 123456
      };
      registeredTelemetryCb!(testTelemetry);

      expect(useAudioStore.getState().micLevel).toBe(0.55);
      expect(useAudioStore.getState().systemLevel).toBe(0.12);
      expect(useAudioStore.getState().isSpeaking).toBe(true);

      // Simulate speech segment event incoming from IPC
      const testSegment: SpeechSegment = {
        id: 'seg-vad-42',
        startTime: 500,
        endTime: 1500,
        audioData: new Float32Array([0.05, 0.15]),
        isComplete: true,
        channel: 'mic'
      };
      registeredSegmentCb!(testSegment);

      expect(useAudioStore.getState().lastSegment).toEqual(testSegment);

      // Cleanup
      cleanup();
      expect(mockUnsubTelemetry).toHaveBeenCalledTimes(1);
      expect(mockUnsubSegment).toHaveBeenCalledTimes(1);
    });

    it('returns a no-op cleanup function in browser fallback mode without errors', () => {
      expect(window.tynAPI).toBeUndefined();

      const cleanup = useAudioStore.getState().initAudioListeners();
      expect(typeof cleanup).toBe('function');
      expect(() => cleanup()).not.toThrow();
    });
  });
});
