import { create } from 'zustand';
import type { AudioCaptureConfig, AudioTelemetry, SpeechSegment } from '../../shared/audio.types';

export interface AudioProcess {
  pid: number;
  displayName: string;
  name?: string;
  icon?: string;
}

export interface AudioState {
  isCapturing: boolean;
  micLevel: number;
  systemLevel: number;
  isSpeaking: boolean;
  lastSegment: SpeechSegment | null;
  processes: AudioProcess[];
  selectedPid: number;
  isLoadingProcesses: boolean;
  fetchProcesses: () => Promise<void>;
  setSelectedPid: (pid: number) => void;
  updateTelemetry: (telemetry: Partial<AudioTelemetry> | AudioTelemetry) => void;
  setLastSegment: (segment: SpeechSegment | null) => void;
  startCapture: (config?: AudioCaptureConfig & { targetPid?: number }) => Promise<boolean>;
  stopCapture: () => Promise<boolean>;
  initAudioListeners: () => () => void;
}

export const useAudioStore = create<AudioState>((set, get) => ({
  isCapturing: false,
  micLevel: 0,
  systemLevel: 0,
  isSpeaking: false,
  lastSegment: null,
  processes: [
    {
      pid: 0,
      displayName: 'Todo el Sistema (Altavoces / Auriculares)'
    }
  ],
  selectedPid: 0,
  isLoadingProcesses: false,

  fetchProcesses: async (): Promise<void> => {
    set({ isLoadingProcesses: true });
    try {
      if (typeof window !== 'undefined' && window.tynAPI?.audio?.getProcesses) {
        const procs = await window.tynAPI.audio.getProcesses();
        if (Array.isArray(procs) && procs.length > 0) {
          set({ processes: procs, isLoadingProcesses: false });
          return;
        }
      }
    } catch (err) {
      console.warn('Failed to fetch audio processes:', err);
    }
    set({
      isLoadingProcesses: false,
      processes: [
        {
          pid: 0,
          displayName: 'Todo el Sistema (Altavoces / Auriculares)'
        }
      ]
    });
  },

  setSelectedPid: (pid: number): void => {
    set({ selectedPid: pid });
  },

  updateTelemetry: (telemetry: Partial<AudioTelemetry> | AudioTelemetry) => {
    set((state) => ({
      micLevel: telemetry.micLevel !== undefined ? telemetry.micLevel : state.micLevel,
      systemLevel: telemetry.systemLevel !== undefined ? telemetry.systemLevel : state.systemLevel,
      isSpeaking: telemetry.isSpeaking !== undefined ? telemetry.isSpeaking : state.isSpeaking
    }));
  },

  setLastSegment: (segment: SpeechSegment | null) => {
    set({ lastSegment: segment });
  },

  startCapture: async (config?: AudioCaptureConfig & { targetPid?: number }): Promise<boolean> => {
    const selectedPid = get().selectedPid;
    const finalConfig = (config && config.targetPid !== undefined)
      ? config
      : (selectedPid > 0 ? { ...(config || {}), targetPid: selectedPid } : config);

    if (typeof window !== 'undefined' && window.tynAPI?.audio?.startCapture) {
      try {
        const success = await window.tynAPI.audio.startCapture(finalConfig);
        if (success) {
          set({ isCapturing: true });
        }
        return success;
      } catch (err) {
        console.error('Failed to start audio capture via tynAPI:', err);
        return false;
      }
    }

    // Graceful browser fallback when window.tynAPI?.audio is not present
    set({ isCapturing: true });
    return true;
  },

  stopCapture: async (): Promise<boolean> => {
    if (typeof window !== 'undefined' && window.tynAPI?.audio?.stopCapture) {
      try {
        const success = await window.tynAPI.audio.stopCapture();
        if (success) {
          set({ isCapturing: false, micLevel: 0, systemLevel: 0, isSpeaking: false });
        }
        return success;
      } catch (err) {
        console.error('Failed to stop audio capture via tynAPI:', err);
        return false;
      }
    }

    // Graceful browser fallback when window.tynAPI?.audio is not present
    set({ isCapturing: false, micLevel: 0, systemLevel: 0, isSpeaking: false });
    return true;
  },

  initAudioListeners: (): (() => void) => {
    if (typeof window === 'undefined' || !window.tynAPI?.audio) {
      return () => {};
    }

    const unsubTelemetry = window.tynAPI.audio.onTelemetry
      ? window.tynAPI.audio.onTelemetry((telemetry: AudioTelemetry) => {
          get().updateTelemetry(telemetry);
        })
      : () => {};

    const unsubSegment = window.tynAPI.audio.onSpeechSegment
      ? window.tynAPI.audio.onSpeechSegment((segment: SpeechSegment) => {
          get().setLastSegment(segment);
        })
      : () => {};

    // Initial fetch of audio emitting processes
    get().fetchProcesses();

    return () => {
      if (typeof unsubTelemetry === 'function') unsubTelemetry();
      if (typeof unsubSegment === 'function') unsubSegment();
    };
  }
}));

export default useAudioStore;
