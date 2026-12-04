import { execFile } from 'child_process';
import { shell } from 'electron';
import type { MicrophonePermissionStatus } from '../../../../shared/types';

export const REG_KEY =
  'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\microphone';

export class WindowsPermissionService {
  static readonly REG_KEY = REG_KEY;
  readonly REG_KEY = REG_KEY;

  private execFileFn: typeof execFile;

  constructor(execFileFn: typeof execFile = execFile) {
    this.execFileFn = execFileFn;
  }

  parseRegistryOutput(stdout: string): 'granted' | 'denied' | 'unknown' {
    if (!stdout || typeof stdout !== 'string') {
      return 'unknown';
    }
    if (/Value\s+REG_SZ\s+Allow/i.test(stdout) || stdout.includes('Allow')) {
      return 'granted';
    }
    if (/Value\s+REG_SZ\s+Deny/i.test(stdout) || stdout.includes('Deny')) {
      return 'denied';
    }
    return 'unknown';
  }

  static parseRegistryOutput(stdout: string): 'granted' | 'denied' | 'unknown' {
    return new WindowsPermissionService().parseRegistryOutput(stdout);
  }

  async checkMicrophoneAccess(): Promise<MicrophonePermissionStatus> {
    if (process.platform !== 'win32') {
      return { granted: true, details: 'Plataforma no-Windows' };
    }

    return new Promise<MicrophonePermissionStatus>((resolve) => {
      try {
        this.execFileFn(
          'reg.exe',
          ['query', WindowsPermissionService.REG_KEY, '/v', 'Value'],
          { windowsHide: true, timeout: 3000 },
          (error, stdout) => {
            if (error) {
              resolve({ granted: true, details: 'Acceso predeterminado' });
              return;
            }

            const status = this.parseRegistryOutput(stdout ? stdout.toString() : '');
            if (status === 'granted') {
              resolve({ granted: true, details: 'Acceso a micrófono habilitado en Windows' });
            } else if (status === 'denied') {
              resolve({
                granted: false,
                details: 'El micrófono está deshabilitado en la Configuración de Privacidad de Windows'
              });
            } else {
              resolve({ granted: true, details: 'Acceso predeterminado' });
            }
          }
        );
      } catch {
        resolve({ granted: true, details: 'Acceso predeterminado' });
      }
    });
  }

  async openSystemPrivacySettings(): Promise<void> {
    try {
      await shell.openExternal('ms-settings:privacy-microphone');
    } catch (err) {
      console.error('[WindowsPermissionService] Failed to open privacy settings:', err);
    }
  }
}

export const windowsPermissionService = new WindowsPermissionService();
