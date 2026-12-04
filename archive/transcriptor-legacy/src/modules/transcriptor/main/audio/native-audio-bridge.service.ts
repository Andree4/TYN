import { spawn, ChildProcess } from 'child_process';
import { EventEmitter } from 'events';
import { join } from 'path';
import { existsSync } from 'fs';
import type { AudioTelemetry } from '../../shared/audio.types';

export interface AudioProcessInfo {
  pid: number;
  name: string;
  displayName: string;
  icon?: string;
  isSystem?: boolean;
}

export class NativeAudioBridgeService extends EventEmitter {
  private workerProcess: ChildProcess | null = null;
  private pythonPath: string;
  private isReady = false;
  private pendingProcessResolver: ((processes: AudioProcessInfo[]) => void) | null = null;
  private isCapturingAudio = false;

  constructor() {
    super();
    const candidatePython = 'C:\\Users\\Andree\\AppData\\Local\\Python\\pythoncore-3.14-64\\python.exe';
    this.pythonPath = existsSync(candidatePython) ? candidatePython : 'python';
  }

  public ensureStarted(): void {
    if (this.workerProcess) {
      return;
    }

    const candidatePaths = [
      join(__dirname, 'native-worker/audio_worker.py'),
      join(__dirname, '../native-worker/audio_worker.py'),
      join(__dirname, '../../src/modules/transcriptor/main/audio/native-worker/audio_worker.py'),
      join(process.cwd(), 'TYN/src/modules/transcriptor/main/audio/native-worker/audio_worker.py'),
      join(process.cwd(), 'src/modules/transcriptor/main/audio/native-worker/audio_worker.py')
    ];
    const resolvedScript = candidatePaths.find((p) => existsSync(p)) || candidatePaths[0];

    try {
      this.workerProcess = spawn(this.pythonPath, [resolvedScript], {
        stdio: ['pipe', 'pipe', 'ignore'],
        windowsHide: true
      });

      let buffer = '';

      this.workerProcess.stdout?.on('data', (chunk: Buffer) => {
        buffer += chunk.toString('utf-8');
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          try {
            const msg = JSON.parse(trimmed);
            this.handleWorkerMessage(msg);
          } catch {
            // Ignore non-json logs
          }
        }
      });

      this.workerProcess.on('exit', () => {
        this.workerProcess = null;
        this.isReady = false;
        this.isCapturingAudio = false;
      });
    } catch (err) {
      console.warn('NativeAudioBridgeService: Failed to spawn audio_worker.py:', err);
    }
  }

  private handleWorkerMessage(msg: Record<string, unknown>): void {
    const type = msg.type as string;

    if (type === 'ready') {
      this.isReady = true;
    } else if (type === 'telemetry') {
      const telemetry: AudioTelemetry = {
        micLevel: typeof msg.micLevel === 'number' ? msg.micLevel : 0,
        systemLevel: typeof msg.systemLevel === 'number' ? msg.systemLevel : 0,
        isSpeaking: Boolean(msg.isSpeaking),
        timestamp: Date.now()
      };
      this.emit('telemetry', telemetry);
    } else if (type === 'segment') {
      this.emit('live-segment', {
        id: `seg_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        speaker: msg.speaker || 'INTERLOCUTOR',
        originalText: msg.text || '',
        translatedText: null,
        startTime: Date.now() - ((msg.duration as number) || 2) * 1000,
        endTime: Date.now(),
        isPartial: false,
        confidence: 0.95
      });
    } else if (type === 'processes') {
      if (this.pendingProcessResolver) {
        this.pendingProcessResolver((msg.data as AudioProcessInfo[]) || []);
        this.pendingProcessResolver = null;
      }
    } else if (type === 'batch_status' || type === 'batch_completed' || type === 'batch_error') {
      this.emit(type, msg);
    }
  }

  public async getProcesses(): Promise<AudioProcessInfo[]> {
    this.ensureStarted();
    if (!this.workerProcess?.stdin?.writable) {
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

    return new Promise((resolve) => {
      this.pendingProcessResolver = resolve;
      this.workerProcess?.stdin?.write(JSON.stringify({ action: 'get_processes' }) + '\n');

      setTimeout(() => {
        if (this.pendingProcessResolver) {
          this.pendingProcessResolver([
            {
              pid: 0,
              name: 'system',
              displayName: 'Todo el Sistema (Altavoces / Auriculares)',
              icon: 'volume',
              isSystem: true
            }
          ]);
          this.pendingProcessResolver = null;
        }
      }, 3000);
    });
  }

  public startCapture(targetPid: number = 0): void {
    this.ensureStarted();
    this.isCapturingAudio = true;
    if (this.workerProcess?.stdin?.writable) {
      this.workerProcess.stdin.write(
        JSON.stringify({ action: 'start_capture', targetPid }) + '\n'
      );
    }
  }

  public stopCapture(): void {
    this.isCapturingAudio = false;
    if (this.workerProcess?.stdin?.writable) {
      this.workerProcess.stdin.write(JSON.stringify({ action: 'stop_capture' }) + '\n');
    }
  }

  public isCapturing(): boolean {
    return this.isCapturingAudio;
  }

  public transcribeFile(filePath: string, jobId: string, sourceLang = 'auto', targetLang = 'es'): void {
    this.ensureStarted();
    if (this.workerProcess?.stdin?.writable) {
      this.workerProcess.stdin.write(
        JSON.stringify({
          action: 'transcribe_file',
          filePath,
          jobId,
          sourceLang,
          targetLang
        }) + '\n'
      );
    }
  }

  public dispose(): void {
    if (this.workerProcess) {
      try {
        this.workerProcess.stdin?.write(JSON.stringify({ action: 'quit' }) + '\n');
        this.workerProcess.kill();
      } catch {
        // Ignore
      }
      this.workerProcess = null;
    }
  }
}

export const nativeAudioBridgeService = new NativeAudioBridgeService();
