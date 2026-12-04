import { execFile } from 'child_process';
import { promisify } from 'util';
import { existsSync } from 'fs';

const execFileAsync = promisify(execFile);

export interface AudioProcessInfo {
  pid: number;
  name: string;
  displayName: string;
  icon?: string;
  isSystem?: boolean;
}

export class AudioScannerService {
  private pythonPath: string;

  constructor(customPython?: string) {
    const candidates = [
      customPython,
      'C:\\Users\\Andree\\AppData\\Local\\Python\\pythoncore-3.14-64\\python.exe',
      'python'
    ].filter(Boolean) as string[];

    this.pythonPath = candidates.find((p) => p === 'python' || existsSync(p)) || 'python';
  }

  async getAudioEmittingProcesses(): Promise<AudioProcessInfo[]> {
    const script = `
import json
from pycaw.pycaw import AudioUtilities

processes = [
    {
        "pid": 0,
        "name": "system",
        "displayName": "Todo el Sistema (Altavoces / Auriculares)",
        "icon": "volume",
        "isSystem": True
    }
]

friendly_map = {
    "chrome.exe": "Google Chrome",
    "msedge.exe": "Microsoft Edge",
    "firefox.exe": "Mozilla Firefox",
    "brave.exe": "Brave Browser",
    "zoom.exe": "Zoom Meetings",
    "teams.exe": "Microsoft Teams",
    "discord.exe": "Discord",
    "spotify.exe": "Spotify",
    "slack.exe": "Slack",
    "vlc.exe": "VLC Media Player",
    "telegram.exe": "Telegram",
    "whatsapp.exe": "WhatsApp Desktop"
}

seen_pids = set()
try:
    import comtypes
    comtypes.CoInitialize()
    sessions = AudioUtilities.GetAllSessions()
    for session in sessions:
        if not session.Process:
            continue
        pid = session.ProcessId
        if pid in seen_pids or pid == 0:
            continue
        process_name = session.Process.name()
        if process_name.lower() in ("ledkeeper2.exe", "audiodg.exe"):
            continue
        seen_pids.add(pid)
        friendly = friendly_map.get(process_name.lower(), process_name.replace(".exe", "").capitalize())
        processes.append({
            "pid": pid,
            "name": process_name,
            "displayName": f"{friendly} (PID: {pid})",
            "icon": "app",
            "isSystem": False
        })
except Exception as e:
    pass
finally:
    try:
        import comtypes
        comtypes.CoUninitialize()
    except Exception:
        pass

print(json.dumps(processes))
`;

    try {
      const { stdout } = await execFileAsync(this.pythonPath, ['-c', script], {
        timeout: 5000,
        windowsHide: true
      });
      return JSON.parse(stdout.trim());
    } catch (err) {
      console.warn('AudioScannerService: Falling back to default system audio process:', err);
      return [
        {
          pid: 0,
          name: 'system',
          displayName: 'Todo el Sistema (Altavoces / Auriculares)',
          icon: 'volume',
          isSystem: true
        }
      ];
    }
  }
}

export const audioScannerService = new AudioScannerService();
