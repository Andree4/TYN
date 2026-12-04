import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';

// Mock electron
const mockIpcRenderer = {
  invoke: vi.fn(),
  send: vi.fn(),
  on: vi.fn(),
  removeListener: vi.fn()
};

const mockContextBridge = {
  exposeInMainWorld: vi.fn()
};

const handlers: Record<string, Function> = {};
const mockIpcMain = {
  handle: vi.fn((channel: string, handler: Function) => {
    handlers[channel] = handler;
  }),
  on: vi.fn()
};

const mockApp = {
  requestSingleInstanceLock: vi.fn().mockReturnValue(true),
  quit: vi.fn(),
  on: vi.fn(),
  whenReady: vi.fn().mockResolvedValue(undefined),
  getVersion: vi.fn().mockReturnValue('2.0.0'),
  getName: vi.fn().mockReturnValue('TYN'),
  getPath: vi.fn().mockReturnValue(os.tmpdir())
};

const mockGlobalShortcut = {
  register: vi.fn(),
  unregister: vi.fn(),
  unregisterAll: vi.fn()
};

vi.mock('electron', () => ({
  app: mockApp,
  ipcMain: mockIpcMain,
  ipcRenderer: mockIpcRenderer,
  contextBridge: mockContextBridge,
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
    static fromWebContents = vi.fn();
  }
}));

describe('Phase 5 Task 3: Database IPC Channels & Secure Preload', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    for (const key of Object.keys(handlers)) {
      delete handlers[key];
    }
  });

  describe('Static Type and Code Structure Verification', () => {
    it('src/shared/types.ts should define and export DatabaseAPI and include database in TynAPI', () => {
      const typesPath = path.resolve(__dirname, '../src/shared/types.ts');
      expect(fs.existsSync(typesPath)).toBe(true);
      const content = fs.readFileSync(typesPath, 'utf8');

      expect(content).toContain('export interface DatabaseAPI');
      expect(content).toContain('getSessions:');
      expect(content).toContain('getSession:');
      expect(content).toContain('getSessionSegments:');
      expect(content).toContain('deleteSession:');
      expect(content).toContain('searchSegments:');
      expect(content).toContain('exportSession:');
      expect(content).toMatch(/database:\s*DatabaseAPI/);
    });

    it('src/preload/index.ts should expose database API on tynAPI', () => {
      const preloadPath = path.resolve(__dirname, '../src/modules/transcriptor/preload/api.ts');
      expect(fs.existsSync(preloadPath)).toBe(true);
      const content = fs.readFileSync(preloadPath, 'utf8');

      expect(content).toContain('database:');
      expect(content).toContain("'db:get-sessions'");
      expect(content).toContain("'db:get-session'");
      expect(content).toContain("'db:get-session-segments'");
      expect(content).toContain("'db:delete-session'");
      expect(content).toContain("'db:search-segments'");
      expect(content).toContain("'db:export-session'");
    });

    it('src/main/index.ts should register all db:* IPC handlers', () => {
      const mainPath = path.resolve(__dirname, '../src/modules/transcriptor/main/ipc/history.ts');
      expect(fs.existsSync(mainPath)).toBe(true);
      const content = fs.readFileSync(mainPath, 'utf8');

      expect(content).toContain("'db:get-sessions'");
      expect(content).toContain("'db:get-session'");
      expect(content).toContain("'db:get-session-segments'");
      expect(content).toContain("'db:delete-session'");
      expect(content).toContain("'db:search-segments'");
      expect(content).toContain("'db:export-session'");
      expect(content).toContain('runtime.database');
      expect(content).toContain('exportSegments');
    });
  });

  describe('Preload Bridge (tynAPI.database)', () => {
    it('tynAPI.database should invoke proper IPC channels with correct arguments', async () => {
      const { tynAPI } = await import('../src/preload/index');
      expect(tynAPI.database).toBeDefined();

      // getSessions
      mockIpcRenderer.invoke.mockResolvedValueOnce([]);
      await tynAPI.database.getSessions(25, 5);
      expect(mockIpcRenderer.invoke).toHaveBeenCalledWith('db:get-sessions', 25, 5);

      // getSession
      mockIpcRenderer.invoke.mockResolvedValueOnce(null);
      await tynAPI.database.getSession('session-123');
      expect(mockIpcRenderer.invoke).toHaveBeenCalledWith('db:get-session', 'session-123');

      // getSessionSegments
      mockIpcRenderer.invoke.mockResolvedValueOnce([]);
      await tynAPI.database.getSessionSegments('session-123');
      expect(mockIpcRenderer.invoke).toHaveBeenCalledWith('db:get-session-segments', 'session-123');

      // deleteSession
      mockIpcRenderer.invoke.mockResolvedValueOnce(true);
      await tynAPI.database.deleteSession('session-123');
      expect(mockIpcRenderer.invoke).toHaveBeenCalledWith('db:delete-session', 'session-123');

      // searchSegments
      mockIpcRenderer.invoke.mockResolvedValueOnce([]);
      const searchFilter = { speaker: 'TÚ' as const };
      await tynAPI.database.searchSegments('hello world', searchFilter);
      expect(mockIpcRenderer.invoke).toHaveBeenCalledWith('db:search-segments', 'hello world', searchFilter);

      // exportSession
      mockIpcRenderer.invoke.mockResolvedValueOnce('exported-content');
      await tynAPI.database.exportSession('session-123', 'srt');
      expect(mockIpcRenderer.invoke).toHaveBeenCalledWith('db:export-session', 'session-123', 'srt');
    });
  });

  describe('Main Process IPC Handlers & Data Retrieval', () => {
    let dbService: any;
    let mainModule: any;

    beforeEach(async () => {
      const { historyHandlers } = await import('../src/modules/transcriptor/main/ipc/history');
      mainModule = { registerIpcHandlers: () => {
        for (const [channel, handler] of Object.entries(historyHandlers({ database: dbService } as any))) mockIpcMain.handle(channel, handler);
      } }; 
      const { DatabaseService } = await import('../src/modules/transcriptor/main/database/database.service');

      // Create an in-memory database service for clean testing
      dbService = new DatabaseService(':memory:');
      if (mainModule.setDatabaseService) {
        mainModule.setDatabaseService(dbService);
      } else if (mainModule.databaseService) {
        mainModule.databaseService = dbService;
      }

      mainModule.registerIpcHandlers();
    });

    afterEach(() => {
      if (dbService && dbService.isOpen()) {
        dbService.close();
      }
    });

    it('should register all database IPC handlers upon registerIpcHandlers()', () => {
      expect(handlers['db:get-sessions']).toBeDefined();
      expect(handlers['db:get-session']).toBeDefined();
      expect(handlers['db:get-session-segments']).toBeDefined();
      expect(handlers['db:delete-session']).toBeDefined();
      expect(handlers['db:search-segments']).toBeDefined();
      expect(handlers['db:export-session']).toBeDefined();
    });

    it('db:get-sessions handler should retrieve sessions with limit and offset', async () => {
      dbService.createSession({
        id: 'sess-1',
        mode: 'ghost',
        title: 'Ghost Session 1',
        createdAt: 1000,
        engineUsed: 'whisper_vulkan'
      });
      dbService.createSession({
        id: 'sess-2',
        mode: 'dual_meeting',
        title: 'Meeting Session 2',
        createdAt: 2000,
        engineUsed: 'whisper_vulkan'
      });

      const sessions = await handlers['db:get-sessions']({}, 10, 0);
      expect(sessions).toHaveLength(2);
      expect(sessions[0].id).toBe('sess-2'); // ordered DESC by createdAt
      expect(sessions[1].id).toBe('sess-1');

      const offsetSessions = await handlers['db:get-sessions']({}, 1, 1);
      expect(offsetSessions).toHaveLength(1);
      expect(offsetSessions[0].id).toBe('sess-1');
    });

    it('db:get-session handler should retrieve session by ID or return null if not found', async () => {
      dbService.createSession({
        id: 'sess-xyz',
        mode: 'ghost',
        title: 'XYZ Session',
        createdAt: 5000,
        engineUsed: 'sherpa_onnx'
      });

      const session = await handlers['db:get-session']({}, 'sess-xyz');
      expect(session).not.toBeNull();
      expect(session.id).toBe('sess-xyz');
      expect(session.title).toBe('XYZ Session');

      const missing = await handlers['db:get-session']({}, 'non-existent');
      expect(missing).toBeNull();
    });

    it('db:get-session-segments handler should retrieve all segments for a session ordered by start_time', async () => {
      dbService.createSession({
        id: 'sess-segments',
        mode: 'ghost',
        title: 'Segments Session',
        createdAt: 1000,
        engineUsed: 'whisper_vulkan'
      });

      dbService.saveSegment({
        id: 'seg-2',
        sessionId: 'sess-segments',
        speaker: 'TÚ',
        startTime: 5.0,
        endTime: 8.0,
        originalText: 'Segunda línea',
        createdAt: 1005
      });
      dbService.saveSegment({
        id: 'seg-1',
        sessionId: 'sess-segments',
        speaker: 'INTERLOCUTOR',
        startTime: 1.0,
        endTime: 4.5,
        originalText: 'Primera línea',
        createdAt: 1001
      });

      const segments = await handlers['db:get-session-segments']({}, 'sess-segments');
      expect(segments).toHaveLength(2);
      expect(segments[0].id).toBe('seg-1');
      expect(segments[1].id).toBe('seg-2');
    });

    it('db:delete-session handler should delete session and return true, or false if not found', async () => {
      dbService.createSession({
        id: 'sess-del',
        mode: 'ghost',
        title: 'To Delete',
        createdAt: 1000,
        engineUsed: 'whisper_vulkan'
      });

      const deleted = await handlers['db:delete-session']({}, 'sess-del');
      expect(deleted).toBe(true);

      const deletedAgain = await handlers['db:delete-session']({}, 'sess-del');
      expect(deletedAgain).toBe(false);
    });

    it('db:search-segments handler should perform FTS5 search and apply filters', async () => {
      dbService.createSession({
        id: 'sess-search',
        mode: 'ghost',
        title: 'Search Session',
        createdAt: 1000,
        engineUsed: 'whisper_vulkan'
      });

      dbService.saveSegment({
        id: 'seg-s1',
        sessionId: 'sess-search',
        speaker: 'TÚ',
        startTime: 1.0,
        endTime: 3.0,
        originalText: 'El rápido zorro marrón salta',
        translatedText: 'The quick brown fox jumps',
        createdAt: 1001
      });
      dbService.saveSegment({
        id: 'seg-s2',
        sessionId: 'sess-search',
        speaker: 'INTERLOCUTOR',
        startTime: 4.0,
        endTime: 6.0,
        originalText: 'Completamente otro tema aquí',
        translatedText: 'Completely different topic',
        createdAt: 1004
      });

      const resultsOriginal = await handlers['db:search-segments']({}, 'zorro');
      expect(resultsOriginal).toHaveLength(1);
      expect(resultsOriginal[0].id).toBe('seg-s1');

      const resultsTranslated = await handlers['db:search-segments']({}, 'brown');
      expect(resultsTranslated).toHaveLength(1);
      expect(resultsTranslated[0].id).toBe('seg-s1');

      const resultsWithSpeaker = await handlers['db:search-segments']({}, 'zorro', { speaker: 'INTERLOCUTOR' });
      expect(resultsWithSpeaker).toHaveLength(0);
    });

    describe('db:export-session handler', () => {
      beforeEach(() => {
        dbService.createSession({
          id: 'sess-export',
          mode: 'dual_meeting',
          title: 'Export Demo',
          createdAt: 1000,
          engineUsed: 'whisper_vulkan'
        });

        dbService.saveSegment({
          id: 'seg-e1',
          sessionId: 'sess-export',
          speaker: 'TÚ',
          startTime: 1.5,
          endTime: 3.8,
          originalText: 'Hola mundo',
          translatedText: 'Hello world',
          createdAt: 1001
        });
        dbService.saveSegment({
          id: 'seg-e2',
          sessionId: 'sess-export',
          speaker: 'INTERLOCUTOR',
          startTime: 4.2,
          endTime: 7.1,
          originalText: 'Todo perfecto',
          translatedText: 'All perfect',
          createdAt: 1004
        });
      });

      it('exports session segments to valid SRT format', async () => {
        const srtOutput = await handlers['db:export-session']({}, 'sess-export', 'srt');
        expect(srtOutput).toContain('1\n00:00:01,500 --> 00:00:03,800\n[TÚ] Hola mundo\n(Hello world)');
        expect(srtOutput).toContain('2\n00:00:04,200 --> 00:00:07,100\n[INTERLOCUTOR] Todo perfecto\n(All perfect)');
      });

      it('exports session segments to valid TXT format', async () => {
        const txtOutput = await handlers['db:export-session']({}, 'sess-export', 'txt');
        expect(txtOutput).toContain('[00:00:01] TÚ: Hola mundo | Hello world');
        expect(txtOutput).toContain('[00:00:04] INTERLOCUTOR: Todo perfecto | All perfect');
      });

      it('exports session segments to valid JSON format', async () => {
        const jsonOutput = await handlers['db:export-session']({}, 'sess-export', 'json');
        const parsed = JSON.parse(jsonOutput);
        expect(Array.isArray(parsed)).toBe(true);
        expect(parsed).toHaveLength(2);
        expect(parsed[0].id).toBe('seg-e1');
        expect(parsed[1].id).toBe('seg-e2');
      });
    });
  });
});
