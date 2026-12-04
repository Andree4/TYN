import { create } from 'zustand';
import type {
  BatchFileJob,
  BatchJobStatus,
  BatchProgressPayload
} from '../../shared/batch.types';

export interface BatchState {
  // State
  queue: BatchFileJob[];
  isProcessing: boolean;
  selectedLanguage: string;
  selectedTargetLanguage: string | null;

  // Actions
  addFiles: (filePaths: string[]) => Promise<void>;
  removeJob: (id: string) => Promise<void>;
  clearQueue: () => Promise<void>;
  startBatch: () => Promise<boolean>;
  cancelJob: (id: string) => Promise<void>;
  setLanguage: (lang: string) => void;
  setTargetLanguage: (lang: string | null) => void;
  loadQueue: () => Promise<void>;
  initBatchListeners: () => () => void;
}

export const useBatchStore = create<BatchState>((set, get) => ({
  queue: [],
  isProcessing: false,
  selectedLanguage: 'es',
  selectedTargetLanguage: null,

  addFiles: async (filePaths: string[]): Promise<void> => {
    if (typeof window !== 'undefined' && window.tynAPI?.batch?.addFiles) {
      try {
        const added = await window.tynAPI.batch.addFiles(filePaths);
        if (added && Array.isArray(added)) {
          set((state) => {
            const existingIds = new Set(state.queue.map((j) => j.id));
            const fresh = added.filter((j) => !existingIds.has(j.id));
            return { queue: [...state.queue, ...fresh] };
          });
        }
      } catch (err) {
        console.error('Failed to add files to batch queue:', err);
      }
    }
  },

  removeJob: async (id: string): Promise<void> => {
    if (typeof window !== 'undefined' && window.tynAPI?.batch?.removeJob) {
      try {
        await window.tynAPI.batch.removeJob(id);
      } catch (err) {
        console.error('Failed to remove batch job via tynAPI:', err);
      }
    }
    set((state) => ({
      queue: state.queue.filter((job) => job.id !== id)
    }));
  },

  clearQueue: async (): Promise<void> => {
    if (typeof window !== 'undefined' && window.tynAPI?.batch?.clearQueue) {
      try {
        await window.tynAPI.batch.clearQueue();
      } catch (err) {
        console.error('Failed to clear batch queue via tynAPI:', err);
      }
    }
    set({ queue: [], isProcessing: false });
  },

  startBatch: async (): Promise<boolean> => {
    const { selectedLanguage, selectedTargetLanguage } = get();
    set({ isProcessing: true });

    if (typeof window !== 'undefined' && window.tynAPI?.batch?.startBatch) {
      try {
        const success = await window.tynAPI.batch.startBatch({
          sourceLanguage: selectedLanguage,
          targetLanguage: selectedTargetLanguage
        });
        if (!success) {
          set({ isProcessing: false });
        }
        return success;
      } catch (err) {
        console.error('Failed to start batch processing via tynAPI:', err);
        set({ isProcessing: false });
        return false;
      }
    }

    return true;
  },

  cancelJob: async (id: string): Promise<void> => {
    if (typeof window !== 'undefined' && window.tynAPI?.batch?.cancelJob) {
      try {
        await window.tynAPI.batch.cancelJob(id);
      } catch (err) {
        console.error('Failed to cancel batch job via tynAPI:', err);
      }
    }
    set((state) => ({
      queue: state.queue.map((job) =>
        job.id === id ? { ...job, status: 'cancelled' as BatchJobStatus } : job
      )
    }));
  },

  setLanguage: (lang: string): void => {
    set({ selectedLanguage: lang });
  },

  setTargetLanguage: (lang: string | null): void => {
    set({ selectedTargetLanguage: lang });
  },

  loadQueue: async (): Promise<void> => {
    if (typeof window !== 'undefined' && window.tynAPI?.batch?.getQueue) {
      try {
        const queue = await window.tynAPI.batch.getQueue();
        if (queue) {
          const isProcessing = queue.some(
            (j) => j.status === 'decoding' || j.status === 'transcribing'
          );
          set({ queue, isProcessing });
        }
      } catch (err) {
        console.error('Failed to get batch queue via tynAPI:', err);
      }
    }
  },

  initBatchListeners: (): (() => void) => {
    if (typeof window === 'undefined' || !window.tynAPI?.batch) {
      return () => {};
    }

    const unsubQueue = window.tynAPI.batch.onQueueChanged
      ? window.tynAPI.batch.onQueueChanged((queue: BatchFileJob[]) => {
          const isProcessing = queue.some(
            (j) => j.status === 'decoding' || j.status === 'transcribing'
          );
          set({ queue, isProcessing });
        })
      : () => {};

    const unsubProgress = window.tynAPI.batch.onJobProgress
      ? window.tynAPI.batch.onJobProgress((data: BatchProgressPayload) => {
          set((state) => ({
            queue: state.queue.map((job) => {
              if (job.id === data.id) {
                return {
                  ...job,
                  progress: data.progress,
                  etaString: data.eta,
                  ...(data.processedSeconds !== undefined
                    ? { processedSeconds: data.processedSeconds }
                    : {})
                };
              }
              return job;
            })
          }));
        })
      : () => {};

    return (): void => {
      unsubQueue();
      unsubProgress();
    };
  }
}));
