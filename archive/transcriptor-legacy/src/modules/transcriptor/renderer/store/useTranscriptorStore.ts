import { create } from 'zustand';
import type { TranscribedSegment, TranscriptionMode } from '../../shared/transcription.types';

export interface TranscriptorState {
  segments: TranscribedSegment[];
  partialSegment: TranscribedSegment | null;
  isActive: boolean;
  mode: TranscriptionMode;
  startTranscription: () => Promise<void>;
  stopTranscription: () => Promise<void>;
  setMode: (mode: TranscriptionMode) => Promise<void>;
  handleIncomingSegment: (segment: TranscribedSegment) => void;
  clearSegments: () => void;
  initTranscriptorListeners: () => () => void;
}

export const useTranscriptorStore = create<TranscriptorState>((set, get) => ({
  segments: [],
  partialSegment: null,
  isActive: false,
  mode: 'ghost',

  startTranscription: async (): Promise<void> => {
    if (typeof window !== 'undefined' && window.tynAPI?.transcriptor?.start) {
      try {
        const success = await window.tynAPI.transcriptor.start();
        if (success) {
          set({ isActive: true });
        }
      } catch (err) {
        console.error('Failed to start transcription via tynAPI:', err);
      }
    } else {
      set({ isActive: true });
    }
  },

  stopTranscription: async (): Promise<void> => {
    if (typeof window !== 'undefined' && window.tynAPI?.transcriptor?.stop) {
      try {
        const success = await window.tynAPI.transcriptor.stop();
        if (success) {
          set({ isActive: false });
        }
      } catch (err) {
        console.error('Failed to stop transcription via tynAPI:', err);
      }
    } else {
      set({ isActive: false });
    }
  },

  setMode: async (mode: TranscriptionMode): Promise<void> => {
    if (typeof window !== 'undefined' && window.tynAPI?.transcriptor?.setMode) {
      try {
        await window.tynAPI.transcriptor.setMode(mode);
        set({ mode });
      } catch (err) {
        console.error('Failed to set transcription mode via tynAPI:', err);
      }
    } else {
      set({ mode });
    }
  },

  handleIncomingSegment: (segment: TranscribedSegment): void => {
    if (segment.isPartial) {
      set({ partialSegment: segment });
    } else {
      set((state) => {
        const existingIndex = state.segments.findIndex((s) => s.id === segment.id);
        if (existingIndex >= 0) {
          const updated = [...state.segments];
          updated[existingIndex] = segment;
          return {
            partialSegment: null,
            segments: updated
          };
        }
        return {
          partialSegment: null,
          segments: [...state.segments, segment]
        };
      });
    }
  },

  clearSegments: (): void => {
    set({ segments: [], partialSegment: null });
  },

  initTranscriptorListeners: (): (() => void) => {
    if (typeof window === 'undefined' || !window.tynAPI?.transcriptor) {
      return () => {};
    }

    const unsubSegment = window.tynAPI.transcriptor.onSegment
      ? window.tynAPI.transcriptor.onSegment((segment: TranscribedSegment) => {
          get().handleIncomingSegment(segment);
        })
      : () => {};

    const unsubStatus = window.tynAPI.transcriptor.onStatus
      ? window.tynAPI.transcriptor.onStatus(
          (status: { isActive: boolean; mode: TranscriptionMode }) => {
            set({ isActive: status.isActive, mode: status.mode });
          }
        )
      : () => {};

    return () => {
      if (typeof unsubSegment === 'function') unsubSegment();
      if (typeof unsubStatus === 'function') unsubStatus();
    };
  }
}));

export default useTranscriptorStore;
