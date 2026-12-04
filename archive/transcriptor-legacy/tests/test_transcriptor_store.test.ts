import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useTranscriptorStore } from '../src/modules/transcriptor/renderer/store/useTranscriptorStore';
import type { TranscribedSegment, TranscriptionMode } from '../src/modules/transcriptor/shared/transcription.types';
import type { TynAPI } from '../src/shared/types';
import * as fs from 'fs';
import * as path from 'path';

describe('Task 6: useTranscriptorStore & IPC Bridge', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    // Reset store state to initial defaults
    useTranscriptorStore.setState({
      segments: [],
      partialSegment: null,
      isActive: false,
      mode: 'ghost'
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
      const state = useTranscriptorStore.getState();
      expect(state.segments).toEqual([]);
      expect(state.partialSegment).toBeNull();
      expect(state.isActive).toBe(false);
      expect(state.mode).toBe('ghost');
    });

    it('exposes all required actions', () => {
      const state = useTranscriptorStore.getState();
      expect(typeof state.startTranscription).toBe('function');
      expect(typeof state.stopTranscription).toBe('function');
      expect(typeof state.setMode).toBe('function');
      expect(typeof state.handleIncomingSegment).toBe('function');
      expect(typeof state.clearSegments).toBe('function');
      expect(typeof state.initTranscriptorListeners).toBe('function');
    });
  });

  describe('2. Segment Management (handleIncomingSegment)', () => {
    it('sets partialSegment when incoming segment is partial', () => {
      const partialSeg: TranscribedSegment = {
        id: 'seg_0',
        speaker: 'TÚ',
        startTime: 1.0,
        endTime: 1.8,
        text: 'Hola com',
        confidence: 0.88,
        language: 'es',
        isPartial: true,
        timestamp: 1000
      };

      useTranscriptorStore.getState().handleIncomingSegment(partialSeg);

      const state = useTranscriptorStore.getState();
      expect(state.partialSegment).toEqual(partialSeg);
      expect(state.segments).toHaveLength(0);
    });

    it('replaces partialSegment when subsequent partial arrives', () => {
      const partial1: TranscribedSegment = {
        id: 'seg_0',
        speaker: 'TÚ',
        startTime: 1.0,
        endTime: 1.8,
        text: 'Hola',
        confidence: 0.88,
        language: 'es',
        isPartial: true,
        timestamp: 1000
      };

      const partial2: TranscribedSegment = {
        id: 'seg_0',
        speaker: 'TÚ',
        startTime: 1.0,
        endTime: 2.2,
        text: 'Hola como estas',
        confidence: 0.92,
        language: 'es',
        isPartial: true,
        timestamp: 1000
      };

      useTranscriptorStore.getState().handleIncomingSegment(partial1);
      expect(useTranscriptorStore.getState().partialSegment?.text).toBe('Hola');

      useTranscriptorStore.getState().handleIncomingSegment(partial2);
      expect(useTranscriptorStore.getState().partialSegment?.text).toBe('Hola como estas');
      expect(useTranscriptorStore.getState().segments).toHaveLength(0);
    });

    it('clears partialSegment and appends to segments when complete segment arrives', () => {
      const partial: TranscribedSegment = {
        id: 'seg_0',
        speaker: 'TÚ',
        startTime: 1.0,
        endTime: 1.8,
        text: 'Hola c',
        confidence: 0.88,
        language: 'es',
        isPartial: true,
        timestamp: 1000
      };

      const complete: TranscribedSegment = {
        id: 'seg_0',
        speaker: 'TÚ',
        startTime: 1.0,
        endTime: 2.5,
        text: 'Hola como estas hoy.',
        confidence: 0.96,
        language: 'es',
        isPartial: false,
        timestamp: 1000
      };

      useTranscriptorStore.getState().handleIncomingSegment(partial);
      expect(useTranscriptorStore.getState().partialSegment).not.toBeNull();

      useTranscriptorStore.getState().handleIncomingSegment(complete);
      const state = useTranscriptorStore.getState();
      expect(state.partialSegment).toBeNull();
      expect(state.segments).toHaveLength(1);
      expect(state.segments[0]).toEqual(complete);
    });

    it('updates existing segment in place when segment id already exists (e.g. for translation)', () => {
      const initialSeg: TranscribedSegment = {
        id: 'seg_42',
        speaker: 'INTERLOCUTOR',
        startTime: 5.0,
        endTime: 8.0,
        text: 'Good morning everyone.',
        confidence: 0.94,
        language: 'en',
        isPartial: false,
        timestamp: 5000
      };

      useTranscriptorStore.getState().handleIncomingSegment(initialSeg);
      expect(useTranscriptorStore.getState().segments).toHaveLength(1);
      expect(useTranscriptorStore.getState().segments[0].translatedText).toBeUndefined();

      // Updated segment with identical id carrying translation
      const translatedSeg: TranscribedSegment = {
        ...initialSeg,
        translatedText: 'Buenos días a todos.'
      };

      useTranscriptorStore.getState().handleIncomingSegment(translatedSeg);

      const state = useTranscriptorStore.getState();
      expect(state.segments).toHaveLength(1);
      expect(state.segments[0].id).toBe('seg_42');
      expect(state.segments[0].translatedText).toBe('Buenos días a todos.');
    });

    it('preserves segment order when updating an existing segment in place', () => {
      const seg1: TranscribedSegment = {
        id: 'seg_1',
        speaker: 'TÚ',
        startTime: 1.0,
        endTime: 2.0,
        text: 'Primero',
        confidence: 0.9,
        language: 'es',
        isPartial: false,
        timestamp: 1000
      };

      const seg2: TranscribedSegment = {
        id: 'seg_2',
        speaker: 'INTERLOCUTOR',
        startTime: 2.5,
        endTime: 3.5,
        text: 'Segundo',
        confidence: 0.9,
        language: 'es',
        isPartial: false,
        timestamp: 2500
      };

      useTranscriptorStore.getState().handleIncomingSegment(seg1);
      useTranscriptorStore.getState().handleIncomingSegment(seg2);

      expect(useTranscriptorStore.getState().segments.map((s) => s.id)).toEqual(['seg_1', 'seg_2']);

      const updatedSeg1: TranscribedSegment = {
        ...seg1,
        translatedText: 'First'
      };

      useTranscriptorStore.getState().handleIncomingSegment(updatedSeg1);

      const state = useTranscriptorStore.getState();
      expect(state.segments).toHaveLength(2);
      expect(state.segments[0].id).toBe('seg_1');
      expect(state.segments[0].translatedText).toBe('First');
      expect(state.segments[1].id).toBe('seg_2');
    });

    it('clearSegments resets segments array and partialSegment', () => {
      useTranscriptorStore.setState({
        segments: [
          {
            id: 'seg_1',
            speaker: 'TÚ',
            startTime: 0,
            endTime: 1,
            text: 'Test',
            confidence: 0.9,
            language: 'es',
            isPartial: false,
            timestamp: 0
          }
        ],
        partialSegment: {
          id: 'seg_2',
          speaker: 'TÚ',
          startTime: 1,
          endTime: 2,
          text: 'Part',
          confidence: 0.8,
          language: 'es',
          isPartial: true,
          timestamp: 1000
        }
      });

      useTranscriptorStore.getState().clearSegments();

      const state = useTranscriptorStore.getState();
      expect(state.segments).toEqual([]);
      expect(state.partialSegment).toBeNull();
    });
  });

  describe('3. startTranscription & stopTranscription Actions', () => {
    it('calls window.tynAPI.transcriptor.start and sets isActive to true on success', async () => {
      const mockStart = vi.fn().mockResolvedValue(true);
      window.tynAPI = {
        transcriptor: {
          start: mockStart,
          stop: vi.fn(),
          isActive: vi.fn(),
          getMode: vi.fn(),
          setMode: vi.fn(),
          onSegment: vi.fn(),
          onStatus: vi.fn()
        }
      } as unknown as TynAPI;

      await useTranscriptorStore.getState().startTranscription();

      expect(mockStart).toHaveBeenCalledTimes(1);
      expect(useTranscriptorStore.getState().isActive).toBe(true);
    });

    it('does not set isActive to true if start fails', async () => {
      const mockStart = vi.fn().mockResolvedValue(false);
      window.tynAPI = {
        transcriptor: {
          start: mockStart
        }
      } as unknown as TynAPI;

      await useTranscriptorStore.getState().startTranscription();

      expect(mockStart).toHaveBeenCalledTimes(1);
      expect(useTranscriptorStore.getState().isActive).toBe(false);
    });

    it('handles startTranscription rejection gracefully', async () => {
      const mockStart = vi.fn().mockRejectedValue(new Error('ASR backend offline'));
      window.tynAPI = {
        transcriptor: {
          start: mockStart
        }
      } as unknown as TynAPI;

      await useTranscriptorStore.getState().startTranscription();

      expect(mockStart).toHaveBeenCalledTimes(1);
      expect(useTranscriptorStore.getState().isActive).toBe(false);
    });

    it('calls window.tynAPI.transcriptor.stop and sets isActive to false', async () => {
      useTranscriptorStore.setState({ isActive: true });

      const mockStop = vi.fn().mockResolvedValue(true);
      window.tynAPI = {
        transcriptor: {
          stop: mockStop
        }
      } as unknown as TynAPI;

      await useTranscriptorStore.getState().stopTranscription();

      expect(mockStop).toHaveBeenCalledTimes(1);
      expect(useTranscriptorStore.getState().isActive).toBe(false);
    });

    it('handles stopTranscription rejection gracefully', async () => {
      useTranscriptorStore.setState({ isActive: true });

      const mockStop = vi.fn().mockRejectedValue(new Error('Process locked'));
      window.tynAPI = {
        transcriptor: {
          stop: mockStop
        }
      } as unknown as TynAPI;

      await useTranscriptorStore.getState().stopTranscription();

      expect(mockStop).toHaveBeenCalledTimes(1);
      // Remained true because stop failed
      expect(useTranscriptorStore.getState().isActive).toBe(true);
    });

    it('provides graceful browser fallback when window.tynAPI is undefined', async () => {
      expect(window.tynAPI).toBeUndefined();

      await useTranscriptorStore.getState().startTranscription();
      expect(useTranscriptorStore.getState().isActive).toBe(true);

      await useTranscriptorStore.getState().stopTranscription();
      expect(useTranscriptorStore.getState().isActive).toBe(false);
    });
  });

  describe('4. Mode Management (setMode)', () => {
    it('calls window.tynAPI.transcriptor.setMode and updates state', async () => {
      const mockSetMode = vi.fn().mockResolvedValue(undefined);
      window.tynAPI = {
        transcriptor: {
          setMode: mockSetMode
        }
      } as unknown as TynAPI;

      await useTranscriptorStore.getState().setMode('persistent');

      expect(mockSetMode).toHaveBeenCalledWith('persistent');
      expect(useTranscriptorStore.getState().mode).toBe('persistent');

      await useTranscriptorStore.getState().setMode('dual_meeting');
      expect(mockSetMode).toHaveBeenCalledWith('dual_meeting');
      expect(useTranscriptorStore.getState().mode).toBe('dual_meeting');
    });

    it('handles setMode rejection gracefully', async () => {
      const mockSetMode = vi.fn().mockRejectedValue(new Error('IPC mode error'));
      window.tynAPI = {
        transcriptor: {
          setMode: mockSetMode
        }
      } as unknown as TynAPI;

      useTranscriptorStore.setState({ mode: 'ghost' });
      await useTranscriptorStore.getState().setMode('dual_meeting');

      expect(mockSetMode).toHaveBeenCalledWith('dual_meeting');
      // Did not transition due to rejection
      expect(useTranscriptorStore.getState().mode).toBe('ghost');
    });

    it('provides graceful browser fallback when window.tynAPI is undefined', async () => {
      expect(window.tynAPI).toBeUndefined();

      await useTranscriptorStore.getState().setMode('batch_files');
      expect(useTranscriptorStore.getState().mode).toBe('batch_files');
    });
  });

  describe('5. IPC Listeners Subscription & Cleanup (initTranscriptorListeners)', () => {
    it('subscribes to onSegment and onStatus, updating store on incoming events', () => {
      let registeredSegmentCb: ((segment: TranscribedSegment) => void) | null = null;
      let registeredStatusCb: ((status: { isActive: boolean; mode: TranscriptionMode }) => void) | null = null;

      const mockUnsubSegment = vi.fn();
      const mockUnsubStatus = vi.fn();

      const mockOnSegment = vi.fn().mockImplementation((cb) => {
        registeredSegmentCb = cb;
        return mockUnsubSegment;
      });

      const mockOnStatus = vi.fn().mockImplementation((cb) => {
        registeredStatusCb = cb;
        return mockUnsubStatus;
      });

      window.tynAPI = {
        transcriptor: {
          onSegment: mockOnSegment,
          onStatus: mockOnStatus
        }
      } as unknown as TynAPI;

      const cleanup = useTranscriptorStore.getState().initTranscriptorListeners();

      expect(mockOnSegment).toHaveBeenCalledTimes(1);
      expect(mockOnStatus).toHaveBeenCalledTimes(1);

      // Simulate status change from backend
      registeredStatusCb!({ isActive: true, mode: 'dual_meeting' });
      expect(useTranscriptorStore.getState().isActive).toBe(true);
      expect(useTranscriptorStore.getState().mode).toBe('dual_meeting');

      // Simulate segment event from backend
      const incomingSegment: TranscribedSegment = {
        id: 'seg_listener_1',
        speaker: 'TÚ',
        startTime: 0,
        endTime: 1.5,
        text: 'Transcripción en tiempo real',
        confidence: 0.99,
        language: 'es',
        isPartial: false,
        timestamp: Date.now()
      };
      registeredSegmentCb!(incomingSegment);

      expect(useTranscriptorStore.getState().segments).toHaveLength(1);
      expect(useTranscriptorStore.getState().segments[0].text).toBe('Transcripción en tiempo real');

      // Execute cleanup
      cleanup();
      expect(mockUnsubSegment).toHaveBeenCalledTimes(1);
      expect(mockUnsubStatus).toHaveBeenCalledTimes(1);
    });

    it('returns a no-op cleanup function in browser fallback mode without errors', () => {
      expect(window.tynAPI).toBeUndefined();

      const cleanup = useTranscriptorStore.getState().initTranscriptorListeners();
      expect(typeof cleanup).toBe('function');
      expect(() => cleanup()).not.toThrow();
    });
  });

  describe('6. Preload & Main Verification', () => {
    it('src/shared/types.ts defines transcriptor API interface', () => {
      const typesPath = path.resolve(__dirname, '../src/shared/types.ts');
      const content = fs.readFileSync(typesPath, 'utf8');

      expect(content).toContain('transcriptor:');
      expect(content).toContain('start: () => Promise<boolean>');
      expect(content).toContain('stop: () => Promise<boolean>');
      expect(content).toContain('isActive: () => Promise<boolean>');
      expect(content).toContain('getMode: () => Promise<TranscriptionMode>');
      expect(content).toContain('setMode: (mode: TranscriptionMode) => Promise<void>');
      expect(content).toContain('onSegment: (callback: (segment: TranscribedSegment) => void) => () => void');
      expect(content).toContain('onStatus: (callback: (status: { isActive: boolean; mode: TranscriptionMode }) => void) => () => void');
    });

    it('src/preload/index.ts exposes transcriptor namespace with all IPC bridges', () => {
      const preloadPath = path.resolve(__dirname, '../src/modules/transcriptor/preload/api.ts');
      const content = fs.readFileSync(preloadPath, 'utf8');

      expect(content).toContain('transcriptor:');
      expect(content).toContain("'transcription:start'");
      expect(content).toContain("'transcription:stop'");
      expect(content).toContain("'transcription:is-active'");
      expect(content).toContain("'transcription:get-mode'");
      expect(content).toContain("'transcription:set-mode'");
      expect(content).toContain("'transcription:segment'");
      expect(content).toContain("'transcription:status'");
    });

  });
});
