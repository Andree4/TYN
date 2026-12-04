import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const { mockOpenExternal, mockExecFile, MockBrowserWindow } = vi.hoisted(() => {
  class MockBrowserWindow {
    loadFile = vi.fn().mockResolvedValue(undefined);
    loadURL = vi.fn().mockResolvedValue(undefined);
    once = vi.fn();
    show = vi.fn();
    focus = vi.fn();
    minimize = vi.fn();
    maximize = vi.fn();
    unmaximize = vi.fn();
    isMaximized = vi.fn().mockReturnValue(false);
    close = vi.fn();
    static getAllWindows = vi.fn().mockReturnValue([]);
    static fromWebContents = vi.fn();
  }

  return {
    mockOpenExternal: vi.fn().mockResolvedValue(undefined),
    mockExecFile: vi.fn(),
    MockBrowserWindow
  };
});

vi.mock('electron', () => ({
  shell: {
    openExternal: mockOpenExternal
  },
  app: {
    requestSingleInstanceLock: vi.fn().mockReturnValue(true),
    quit: vi.fn(),
    on: vi.fn(),
    whenReady: vi.fn().mockResolvedValue(undefined),
    getVersion: vi.fn().mockReturnValue('2.0.0'),
    getName: vi.fn().mockReturnValue('TYN')
  },
  ipcMain: {
    handle: vi.fn(),
    on: vi.fn()
  },
  BrowserWindow: MockBrowserWindow
}));

vi.mock('child_process', async (importOriginal) => {
  const actual = await importOriginal<typeof import('child_process')>();
  return {
    ...actual,
    default: {
      ...actual,
      execFile: (...args: any[]) => mockExecFile(...args)
    },
    execFile: (...args: any[]) => mockExecFile(...args)
  };
});

vi.mock('node:child_process', async (importOriginal) => {
  const actual = await importOriginal<typeof import('child_process')>();
  return {
    ...actual,
    default: {
      ...actual,
      execFile: (...args: any[]) => mockExecFile(...args)
    },
    execFile: (...args: any[]) => mockExecFile(...args)
  };
});

import {
  WindowsPermissionService,
  windowsPermissionService,
  REG_KEY
} from '../src/modules/transcriptor/main/services/windows-permission.service';

describe('WindowsPermissionService', () => {
  const originalPlatform = process.platform;

  beforeEach(() => {
    vi.clearAllMocks();
    Object.defineProperty(process, 'platform', {
      value: 'win32',
      configurable: true
    });
  });

  afterEach(() => {
    Object.defineProperty(process, 'platform', {
      value: originalPlatform,
      configurable: true
    });
  });

  describe('Static definitions and instance exports', () => {
    it('should export correct REG_KEY and class definitions', () => {
      expect(REG_KEY).toBe(
        'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\microphone'
      );
      expect(WindowsPermissionService.REG_KEY).toBe(REG_KEY);
      expect(windowsPermissionService.REG_KEY).toBe(REG_KEY);
      expect(windowsPermissionService).toBeInstanceOf(WindowsPermissionService);
    });
  });

  describe('parseRegistryOutput', () => {
    it('should parse standard Windows registry "Allow" output as "granted"', () => {
      const sampleStdout = `
HKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\microphone
    Value    REG_SZ    Allow
`;
      const service = new WindowsPermissionService();
      expect(service.parseRegistryOutput(sampleStdout)).toBe('granted');
      expect(WindowsPermissionService.parseRegistryOutput(sampleStdout)).toBe('granted');
    });

    it('should parse simple "Allow" or regex match as "granted"', () => {
      const service = new WindowsPermissionService();
      expect(service.parseRegistryOutput('Value REG_SZ Allow')).toBe('granted');
      expect(service.parseRegistryOutput('Some text containing Allow')).toBe('granted');
      expect(service.parseRegistryOutput('Value    REG_SZ    allow')).toBe('granted');
    });

    it('should parse standard Windows registry "Deny" output as "denied"', () => {
      const sampleStdout = `
HKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\microphone
    Value    REG_SZ    Deny
`;
      const service = new WindowsPermissionService();
      expect(service.parseRegistryOutput(sampleStdout)).toBe('denied');
      expect(WindowsPermissionService.parseRegistryOutput(sampleStdout)).toBe('denied');
    });

    it('should parse simple "Deny" or regex match as "denied"', () => {
      const service = new WindowsPermissionService();
      expect(service.parseRegistryOutput('Value REG_SZ Deny')).toBe('denied');
      expect(service.parseRegistryOutput('Some text with Deny inside')).toBe('denied');
      expect(service.parseRegistryOutput('Value    REG_SZ    deny')).toBe('denied');
    });

    it('should return "unknown" for unrecognized output, errors, or empty string', () => {
      const service = new WindowsPermissionService();
      expect(service.parseRegistryOutput('')).toBe('unknown');
      expect(service.parseRegistryOutput('ERROR: The system was unable to find the specified registry key or value.')).toBe('unknown');
      expect(service.parseRegistryOutput('Value REG_SZ Prompt')).toBe('unknown');
      // @ts-ignore
      expect(service.parseRegistryOutput(null)).toBe('unknown');
    });
  });

  describe('checkMicrophoneAccess', () => {
    it('should return granted with "Plataforma no-Windows" on non-Windows platforms without executing reg.exe', async () => {
      Object.defineProperty(process, 'platform', {
        value: 'darwin',
        configurable: true
      });

      const service = new WindowsPermissionService();
      const result = await service.checkMicrophoneAccess();

      expect(result).toEqual({
        granted: true,
        details: 'Plataforma no-Windows'
      });
      expect(mockExecFile).not.toHaveBeenCalled();
    });

    it('should return granted with "Plataforma no-Windows" on linux', async () => {
      Object.defineProperty(process, 'platform', {
        value: 'linux',
        configurable: true
      });

      const service = new WindowsPermissionService();
      const result = await service.checkMicrophoneAccess();

      expect(result).toEqual({
        granted: true,
        details: 'Plataforma no-Windows'
      });
      expect(mockExecFile).not.toHaveBeenCalled();
    });

    it('should return granted when reg.exe returns Allow', async () => {
      mockExecFile.mockImplementation((cmd, args, options, callback) => {
        expect(cmd).toBe('reg.exe');
        expect(args).toEqual(['query', REG_KEY, '/v', 'Value']);
        expect(options).toMatchObject({ windowsHide: true });
        callback(null, '    Value    REG_SZ    Allow\n');
      });

      const service = new WindowsPermissionService();
      const result = await service.checkMicrophoneAccess();

      expect(result).toEqual({
        granted: true,
        details: 'Acceso a micrófono habilitado en Windows'
      });
    });

    it('should return denied when reg.exe returns Deny', async () => {
      mockExecFile.mockImplementation((_cmd, _args, _options, callback) => {
        callback(null, '    Value    REG_SZ    Deny\n');
      });

      const service = new WindowsPermissionService();
      const result = await service.checkMicrophoneAccess();

      expect(result).toEqual({
        granted: false,
        details: 'El micrófono está deshabilitado en la Configuración de Privacidad de Windows'
      });
    });

    it('should return default granted when reg.exe returns unknown output', async () => {
      mockExecFile.mockImplementation((_cmd, _args, _options, callback) => {
        callback(null, 'Unexpected registry output');
      });

      const service = new WindowsPermissionService();
      const result = await service.checkMicrophoneAccess();

      expect(result).toEqual({
        granted: true,
        details: 'Acceso predeterminado'
      });
    });

    it('should return default granted when reg.exe errors out', async () => {
      mockExecFile.mockImplementation((_cmd, _args, _options, callback) => {
        callback(new Error('Reg command failed'));
      });

      const service = new WindowsPermissionService();
      const result = await service.checkMicrophoneAccess();

      expect(result).toEqual({
        granted: true,
        details: 'Acceso predeterminado'
      });
    });

    it('should return default granted when execFile throws synchronously', async () => {
      mockExecFile.mockImplementation(() => {
        throw new Error('Immediate failure');
      });

      const service = new WindowsPermissionService();
      const result = await service.checkMicrophoneAccess();

      expect(result).toEqual({
        granted: true,
        details: 'Acceso predeterminado'
      });
    });

    it('should allow custom execFile function via constructor injection', async () => {
      const customExec = vi.fn((_cmd, _args, _opts, cb) => {
        cb(null, 'Value REG_SZ Allow');
      });

      const service = new WindowsPermissionService(customExec as any);
      const result = await service.checkMicrophoneAccess();

      expect(customExec).toHaveBeenCalled();
      expect(result.granted).toBe(true);
    });
  });

  describe('openSystemPrivacySettings', () => {
    it('should call shell.openExternal with ms-settings:privacy-microphone', async () => {
      const service = new WindowsPermissionService();
      await service.openSystemPrivacySettings();

      expect(mockOpenExternal).toHaveBeenCalledTimes(1);
      expect(mockOpenExternal).toHaveBeenCalledWith('ms-settings:privacy-microphone');
    });
  });

  describe('IPC Handlers Integration in main/index.ts', () => {
    it('registerIpcHandlers should register permissions:check-mic and permissions:open-settings', async () => {
      const { ipcMain } = await import('electron');
      const { audioHandlers } = await import('../src/modules/transcriptor/main/ipc/audio');

      const handlers: Record<string, Function> = {};
      (ipcMain.handle as any).mockImplementation((channel: string, handler: Function) => {
        handlers[channel] = handler;
      });

      for (const [channel, handler] of Object.entries(audioHandlers({ permissions: new WindowsPermissionService() } as any))) ipcMain.handle(channel, handler);

      expect(handlers['permissions:check-mic']).toBeDefined();
      expect(handlers['permissions:open-settings']).toBeDefined();

      // Test permissions:check-mic handler
      mockExecFile.mockImplementation((_cmd, _args, _opts, callback) => {
        callback(null, 'Value REG_SZ Allow');
      });
      const micStatus = await handlers['permissions:check-mic']();
      expect(micStatus.granted).toBe(true);

      // Test permissions:open-settings handler
      await handlers['permissions:open-settings']();
      expect(mockOpenExternal).toHaveBeenCalledWith('ms-settings:privacy-microphone');
    });
  });
});
