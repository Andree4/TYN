import { ipcRenderer } from 'electron';
import type {
  TynAPI,
  AudioCaptureConfig,
  AudioTelemetry,
  SpeechSegment,
  TranscribedSegment,
  TranscriptionMode,
  TranscriptionSession,
  StoredSegment,
  SearchFilters,
  ExportFormat,
  BatchFileJob,
  BatchOptions,
  BatchProgressPayload
} from '../../../shared/types';

export const transcriptorBridge: Pick<TynAPI, 'overlay' | 'audio' | 'transcriptor' | 'database' | 'batch'> = {
  overlay: {
    open: (): Promise<void> => ipcRenderer.invoke('overlay:open'),
    close: (): Promise<void> => ipcRenderer.invoke('overlay:close'),
    toggleLock: (): Promise<boolean> => ipcRenderer.invoke('overlay:toggle-lock'),
    isLocked: (): Promise<boolean> => ipcRenderer.invoke('overlay:is-locked'),
    setIgnoreMouse: (ignore: boolean, forward = true): Promise<void> =>
      ipcRenderer.invoke('overlay:set-ignore-mouse', ignore, forward),
    onLockChanged: (callback: (isLocked: boolean) => void): (() => void) => {
      const listener = (_event: Electron.IpcRendererEvent, isLocked: boolean): void => {
        callback(isLocked);
      };
      ipcRenderer.on('overlay:lock-changed', listener);
      return () => {
        ipcRenderer.removeListener('overlay:lock-changed', listener);
      };
    }
  },
  audio: {
    getProcesses: (): Promise<any[]> =>
      ipcRenderer.invoke('audio:get-processes'),
    startCapture: (config?: AudioCaptureConfig): Promise<boolean> =>
      ipcRenderer.invoke('audio:start-capture', config),
    stopCapture: (): Promise<boolean> => ipcRenderer.invoke('audio:stop-capture'),
    isCapturing: (): Promise<boolean> => ipcRenderer.invoke('audio:is-capturing'),
    feedAudioChunk: (channel: 'mic' | 'system', pcmData: Float32Array, sampleRate: number): void => {
      ipcRenderer.send('audio:feed-chunk', channel, pcmData, sampleRate);
    },
    onTelemetry: (callback: (telemetry: AudioTelemetry) => void): (() => void) => {
      const listener = (_event: Electron.IpcRendererEvent, telemetry: AudioTelemetry): void => {
        callback(telemetry);
      };
      ipcRenderer.on('audio:telemetry', listener);
      return () => {
        ipcRenderer.removeListener('audio:telemetry', listener);
      };
    },
    onSpeechSegment: (callback: (segment: SpeechSegment) => void): (() => void) => {
      const listener = (_event: Electron.IpcRendererEvent, segment: SpeechSegment): void => {
        callback(segment);
      };
      ipcRenderer.on('audio:speech-segment', listener);
      return () => {
        ipcRenderer.removeListener('audio:speech-segment', listener);
      };
    },
    openPrivacySettings: (): Promise<void> => ipcRenderer.invoke('permissions:open-settings')
  },
  transcriptor: {
    start: (): Promise<boolean> => ipcRenderer.invoke('transcription:start'),
    stop: (): Promise<boolean> => ipcRenderer.invoke('transcription:stop'),
    isActive: (): Promise<boolean> => ipcRenderer.invoke('transcription:is-active'),
    getMode: (): Promise<TranscriptionMode> => ipcRenderer.invoke('transcription:get-mode'),
    setMode: (mode: TranscriptionMode): Promise<void> =>
      ipcRenderer.invoke('transcription:set-mode', mode),
    onSegment: (callback: (segment: TranscribedSegment) => void): (() => void) => {
      const handler = (_event: Electron.IpcRendererEvent, segment: TranscribedSegment): void => {
        callback(segment);
      };
      ipcRenderer.on('transcription:segment', handler);
      return () => {
        ipcRenderer.removeListener('transcription:segment', handler);
      };
    },
    onStatus: (
      callback: (status: { isActive: boolean; mode: TranscriptionMode }) => void
    ): (() => void) => {
      const handler = (
        _event: Electron.IpcRendererEvent,
        status: { isActive: boolean; mode: TranscriptionMode }
      ): void => {
        callback(status);
      };
      ipcRenderer.on('transcription:status', handler);
      return () => {
        ipcRenderer.removeListener('transcription:status', handler);
      };
    }
  },
  database: {
    getSessions: (limit?: number, offset?: number): Promise<TranscriptionSession[]> =>
      ipcRenderer.invoke('db:get-sessions', limit, offset),
    getSession: (id: string): Promise<TranscriptionSession | null> =>
      ipcRenderer.invoke('db:get-session', id),
    getSessionSegments: (sessionId: string): Promise<StoredSegment[]> =>
      ipcRenderer.invoke('db:get-session-segments', sessionId),
    deleteSession: (sessionId: string): Promise<boolean> =>
      ipcRenderer.invoke('db:delete-session', sessionId),
    searchSegments: (query: string, filters?: SearchFilters): Promise<StoredSegment[]> =>
      ipcRenderer.invoke('db:search-segments', query, filters),
    exportSession: (sessionId: string, format: ExportFormat): Promise<string> =>
      ipcRenderer.invoke('db:export-session', sessionId, format)
  },
  batch: {
    selectFiles: (): Promise<string[]> => ipcRenderer.invoke('batch:select-files'),
    addFiles: (filePaths: string[]): Promise<BatchFileJob[]> =>
      ipcRenderer.invoke('batch:add-files', filePaths),
    getQueue: (): Promise<BatchFileJob[]> => ipcRenderer.invoke('batch:get-queue'),
    removeJob: (id: string): Promise<boolean> => ipcRenderer.invoke('batch:remove-job', id),
    clearQueue: (): Promise<void> => ipcRenderer.invoke('batch:clear-queue'),
    startBatch: (options?: BatchOptions): Promise<boolean> =>
      ipcRenderer.invoke('batch:start', options),
    cancelJob: (id: string): Promise<boolean> => ipcRenderer.invoke('batch:cancel', id),
    onQueueChanged: (callback: (queue: BatchFileJob[]) => void): (() => void) => {
      const handler = (_event: unknown, queue: BatchFileJob[]): void => callback(queue);
      ipcRenderer.on('batch:queue-changed', handler);
      return (): void => {
        ipcRenderer.removeListener('batch:queue-changed', handler);
      };
    },
    onJobProgress: (callback: (data: BatchProgressPayload) => void): (() => void) => {
      const handler = (_event: unknown, data: BatchProgressPayload): void => callback(data);
      ipcRenderer.on('batch:job-progress', handler);
      return (): void => {
        ipcRenderer.removeListener('batch:job-progress', handler);
      };
    }
  }
};
