import { describe, it, expect, vi, beforeEach, afterAll } from 'vitest';
import * as path from 'path';
import * as os from 'os';

const {
  mockIpcRenderer,
  mockContextBridge,
  handlers,
  mockIpcMain,
  mockDialog,
  mockApp,
  mockGlobalShortcut
} = vi.hoisted(() => {
  const handlers: Record<string, Function> = {};
  return {
    handlers,
    mockIpcRenderer: {
      invoke: vi.fn(),
      send: vi.fn(),
      on: vi.fn(),
      removeListener: vi.fn()
    },
    mockContextBridge: {
      exposeInMainWorld: vi.fn()
    },
    mockIpcMain: {
      handle: vi.fn((channel: string, handler: Function) => {
        handlers[channel] = handler;
      }),
      on: vi.fn()
    },
    mockDialog: {
      showOpenDialog: vi.fn().mockResolvedValue({
        canceled: false,
        filePaths: ['C:\\mock\\sample.mp3']
      })
    },
    mockApp: {
      requestSingleInstanceLock: vi.fn().mockReturnValue(true),
      quit: vi.fn(),
      on: vi.fn(),
      whenReady: vi.fn().mockResolvedValue(undefined),
      getVersion: vi.fn().mockReturnValue('2.0.0'),
      getName: vi.fn().mockReturnValue('TYN'),
      getPath: vi.fn().mockReturnValue(require('os').tmpdir())
    },
    mockGlobalShortcut: {
      register: vi.fn(),
      unregister: vi.fn(),
      unregisterAll: vi.fn()
    }
  };
});

vi.mock('electron', () => ({
  app: mockApp,
  ipcMain: mockIpcMain,
  ipcRenderer: mockIpcRenderer,
  contextBridge: mockContextBridge,
  dialog: mockDialog,
  globalShortcut: mockGlobalShortcut,
  BrowserWindow: class {
    loadURL = vi.fn();
    loadFile = vi.fn();
    isMinimized = vi.fn().mockReturnValue(false);
    restore = vi.fn();
    focus = vi.fn();
    show = vi.fn();
    once = vi.fn();
    static getAllWindows = vi.fn().mockReturnValue([]);
    static getFocusedWindow = vi.fn().mockReturnValue({});
    static fromWebContents = vi.fn();
  }
}));

import { batchHandlers } from '../src/modules/transcriptor/main/ipc/batch';
import { BatchTranscriptionService } from '../src/modules/transcriptor/main/batch/batch-transcription.service';
import { mkdtempSync, writeFileSync, unlinkSync, rmdirSync } from 'node:fs';
const tempDir = mkdtempSync(path.join(os.tmpdir(), 'tyn-batch-'));
const samplePath = path.join(tempDir, 'test.wav');
writeFileSync(samplePath, 'sample');
const registerIpcHandlers = () => {
 for (const [channel, handler] of Object.entries(batchHandlers({ batch: new BatchTranscriptionService() } as any))) mockIpcMain.handle(channel, handler);
};
afterAll(() => { unlinkSync(samplePath); rmdirSync(tempDir); });
import { tynAPI } from '../src/preload/index';

describe('Phase 6 - Task 4: Batch IPC API & Preload Integration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    for (const key of Object.keys(handlers)) {
      delete handlers[key];
    }
    registerIpcHandlers();
  });

  describe('Registration of Batch IPC Handlers', () => {
    it('registers all batch:* IPC channels in main process', () => {
      expect(handlers['batch:select-files']).toBeDefined();
      expect(handlers['batch:add-files']).toBeDefined();
      expect(handlers['batch:get-queue']).toBeDefined();
      expect(handlers['batch:remove-job']).toBeDefined();
      expect(handlers['batch:clear-queue']).toBeDefined();
      expect(handlers['batch:start']).toBeDefined();
      expect(handlers['batch:cancel']).toBeDefined();
    });
  });

  describe('Batch IPC Handler Execution', () => {
    it('handles batch:select-files via dialog.showOpenDialog', async () => {
      const result = await handlers['batch:select-files']();
      expect(mockDialog.showOpenDialog).toHaveBeenCalled();
      expect(result).toEqual(['C:\\mock\\sample.mp3']);
    });

    it('handles batch:add-files, get-queue, remove-job, and clear-queue', async () => {
      const added = await handlers['batch:add-files']({}, [samplePath]);
      expect(added).toHaveLength(1);
      expect(added[0].fileName).toBe('test.wav');

      const queue = await handlers['batch:get-queue']();
      expect(queue.length).toBeGreaterThanOrEqual(1);

      const removed = await handlers['batch:remove-job']({}, added[0].id);
      expect(removed).toBe(true);

      await handlers['batch:clear-queue']();
      const emptyQueue = await handlers['batch:get-queue']();
      expect(emptyQueue).toHaveLength(0);
    });
  });

  describe('Preload Bridge Exposure', () => {
    it('exposes window.tynAPI.batch with all contract methods', () => {
      expect(tynAPI.batch).toBeDefined();
      expect(typeof tynAPI.batch.selectFiles).toBe('function');
      expect(typeof tynAPI.batch.addFiles).toBe('function');
      expect(typeof tynAPI.batch.getQueue).toBe('function');
      expect(typeof tynAPI.batch.removeJob).toBe('function');
      expect(typeof tynAPI.batch.clearQueue).toBe('function');
      expect(typeof tynAPI.batch.startBatch).toBe('function');
      expect(typeof tynAPI.batch.cancelJob).toBe('function');
      expect(typeof tynAPI.batch.onQueueChanged).toBe('function');
      expect(typeof tynAPI.batch.onJobProgress).toBe('function');
    });

    it('calls ipcRenderer.invoke with correct channel names from preload', async () => {
      mockIpcRenderer.invoke.mockResolvedValue(['file.mp4']);
      await tynAPI.batch.selectFiles();
      expect(mockIpcRenderer.invoke).toHaveBeenCalledWith('batch:select-files');

      mockIpcRenderer.invoke.mockResolvedValue([]);
      await tynAPI.batch.addFiles(['file.mp4']);
      expect(mockIpcRenderer.invoke).toHaveBeenCalledWith('batch:add-files', ['file.mp4']);

      await tynAPI.batch.getQueue();
      expect(mockIpcRenderer.invoke).toHaveBeenCalledWith('batch:get-queue');

      await tynAPI.batch.removeJob('job-1');
      expect(mockIpcRenderer.invoke).toHaveBeenCalledWith('batch:remove-job', 'job-1');

      await tynAPI.batch.clearQueue();
      expect(mockIpcRenderer.invoke).toHaveBeenCalledWith('batch:clear-queue');

      await tynAPI.batch.startBatch();
      expect(mockIpcRenderer.invoke).toHaveBeenCalledWith('batch:start', undefined);

      await tynAPI.batch.cancelJob('job-1');
      expect(mockIpcRenderer.invoke).toHaveBeenCalledWith('batch:cancel', 'job-1');
    });
  });
});
