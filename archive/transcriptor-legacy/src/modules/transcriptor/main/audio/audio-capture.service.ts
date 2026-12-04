import { EventEmitter } from 'events';
import { CircularAudioBuffer } from './audio-buffer.service';
import { downsampleTo16k, HighPassFilter } from './resampler.service';
import { SileroVADEngine } from './silero-vad.engine';
import { AudioCaptureConfig, AudioTelemetry, SpeechSegment } from '../../shared/audio.types';

export interface AudioCaptureServiceEvents {
  'telemetry': (data: AudioTelemetry) => void;
  'speech-start': (timestamp: number) => void;
  'speech-chunk': (chunk: Float32Array, isSpeech: boolean) => void;
  'speech-end': (segment: SpeechSegment) => void;
}

export interface AudioCaptureDependencies {
  vadEngine?: SileroVADEngine;
  micBuffer?: CircularAudioBuffer;
  systemBuffer?: CircularAudioBuffer;
  filter?: HighPassFilter;
}

/**
 * AudioCaptureService
 * Central coordinator between incoming audio chunks (mic / system loopback),
 * CircularAudioBuffer, HighPassFilter, downsampleTo16k resampler, and SileroVADEngine.
 * Computes perceptual RMS audio levels and emits real-time telemetry and speech segment events.
 */
export class AudioCaptureService extends EventEmitter {
  private readonly vadEngine: SileroVADEngine;
  private readonly micBuffer: CircularAudioBuffer;
  private readonly systemBuffer: CircularAudioBuffer;
  private readonly filter: HighPassFilter;

  private capturing: boolean = false;
  private captureConfig?: AudioCaptureConfig;
  private micLevel: number = 0;
  private systemLevel: number = 0;
  private micRemainder: Float32Array = new Float32Array(0);

  constructor(
    vadOrDeps?: SileroVADEngine | AudioCaptureDependencies,
    micBuffer?: CircularAudioBuffer,
    systemBuffer?: CircularAudioBuffer,
    filter?: HighPassFilter
  ) {
    super();

    let vad: SileroVADEngine | undefined;
    let micBuf: CircularAudioBuffer | undefined;
    let sysBuf: CircularAudioBuffer | undefined;
    let hpFilter: HighPassFilter | undefined;

    if (
      vadOrDeps &&
      typeof vadOrDeps === 'object' &&
      !('processFrame' in vadOrDeps) &&
      ('vadEngine' in vadOrDeps ||
        'micBuffer' in vadOrDeps ||
        'systemBuffer' in vadOrDeps ||
        'filter' in vadOrDeps)
    ) {
      const deps = vadOrDeps as AudioCaptureDependencies;
      vad = deps.vadEngine;
      micBuf = deps.micBuffer;
      sysBuf = deps.systemBuffer;
      hpFilter = deps.filter;
    } else {
      vad = vadOrDeps as SileroVADEngine | undefined;
      micBuf = micBuffer;
      sysBuf = systemBuffer;
      hpFilter = filter;
    }

    this.vadEngine = vad ?? new SileroVADEngine({ channel: 'mic' });
    this.micBuffer = micBuf ?? new CircularAudioBuffer(16000 * 30);
    this.systemBuffer = sysBuf ?? new CircularAudioBuffer(16000 * 30);
    this.filter = hpFilter ?? new HighPassFilter(80, 16000);

    this.bindVadHandlers();
  }

  // Type-safe EventEmitter overloads
  public override on<K extends keyof AudioCaptureServiceEvents>(
    event: K,
    listener: AudioCaptureServiceEvents[K]
  ): this;
  public override on(event: string | symbol, listener: (...args: any[]) => void): this {
    return super.on(event, listener);
  }

  public override once<K extends keyof AudioCaptureServiceEvents>(
    event: K,
    listener: AudioCaptureServiceEvents[K]
  ): this;
  public override once(event: string | symbol, listener: (...args: any[]) => void): this {
    return super.once(event, listener);
  }

  public override emit<K extends keyof AudioCaptureServiceEvents>(
    event: K,
    ...args: Parameters<AudioCaptureServiceEvents[K]>
  ): boolean;
  public override emit(event: string | symbol, ...args: any[]): boolean {
    return super.emit(event, ...args);
  }

  public override removeListener<K extends keyof AudioCaptureServiceEvents>(
    event: K,
    listener: AudioCaptureServiceEvents[K]
  ): this;
  public override removeListener(event: string | symbol, listener: (...args: any[]) => void): this {
    return super.removeListener(event, listener);
  }

  public override off<K extends keyof AudioCaptureServiceEvents>(
    event: K,
    listener: AudioCaptureServiceEvents[K]
  ): this;
  public override off(event: string | symbol, listener: (...args: any[]) => void): this {
    return super.off(event, listener);
  }

  /**
   * Whether audio capture is currently active.
   */
  public isCapturing(): boolean {
    return this.capturing;
  }

  /**
   * Starts audio capture session with optional configuration.
   */
  public async startCapture(config?: AudioCaptureConfig): Promise<boolean> {
    this.captureConfig = {
      enableMic: config?.enableMic ?? true,
      enableSystem: config?.enableSystem ?? true,
      sampleRate: config?.sampleRate ?? 16000
    };
    this.capturing = true;
    return true;
  }

  /**
   * Stops audio capture session.
   */
  public async stopCapture(): Promise<boolean> {
    if (!this.capturing) {
      return false;
    }
    this.capturing = false;
    return true;
  }

  /**
   * Calculates perceptual RMS audio level normalized cleanly between 0.0 and 1.0.
   * Returns 0.0 for empty or all-zero silent signals.
   *
   * @param samples Float32 PCM audio samples
   * @returns Normalized RMS level from 0.0 to 1.0
   */
  public calculateRmsLevel(samples: Float32Array): number {
    if (!samples || samples.length === 0) {
      return 0.0;
    }

    const len = samples.length;
    let sumSquares = 0;
    let validCount = 0;

    for (let i = 0; i < len; i++) {
      const val = samples[i];
      if (Number.isFinite(val)) {
        sumSquares += val * val;
        validCount++;
      }
    }

    if (validCount === 0 || sumSquares <= 0) {
      return 0.0;
    }

    const rms = Math.sqrt(sumSquares / validCount);

    if (rms < 1e-6) {
      return 0.0;
    }

    const normalized = Math.min(1.0, Math.max(0.0, rms));
    return Math.round(normalized * 10000) / 10000;
  }

  /**
   * Feeds an incoming audio chunk from microphone or system loopback channel.
   * Performs resampling, high-pass filtering (for mic), ring buffer writes,
   * RMS level computation, VAD frame processing, and telemetry emission.
   *
   * @param channel Channel identifier ('mic' or 'system')
   * @param pcmData Float32 PCM audio data
   * @param sampleRate Source sample rate in Hz
   */
  public feedAudioChunk(channel: 'mic' | 'system', pcmData: Float32Array, sampleRate: number): void {
    if (!pcmData || pcmData.length === 0) {
      return;
    }

    // 1. Downsamples to 16kHz if sampleRate !== 16000 via downsampleTo16k
    const resampled = sampleRate !== 16000 ? downsampleTo16k(pcmData, sampleRate) : pcmData;

    if (channel === 'mic') {
      if (this.captureConfig?.enableMic === false) return;

      // 2. Filters mic channel via HighPassFilter.process()
      const filtered = this.filter.process(resampled);

      // 3. Rolling circular buffer: make room if full to keep latest 30s
      if (this.micBuffer.freeSpace() < filtered.length) {
        this.micBuffer.skip(filtered.length - this.micBuffer.freeSpace());
      }
      this.micBuffer.write(filtered);

      // 4. Computes level and updates current micLevel
      this.micLevel = this.calculateRmsLevel(filtered);

      // 5. Slices audio into 512-sample frames and runs SileroVADEngine.processFrame()
      const frameSize = this.vadEngine?.getConfig?.()?.frameSize ?? 512;

      let combined: Float32Array;
      if (this.micRemainder.length > 0) {
        combined = new Float32Array(this.micRemainder.length + filtered.length);
        combined.set(this.micRemainder, 0);
        combined.set(filtered, this.micRemainder.length);
      } else {
        combined = filtered;
      }

      let offset = 0;
      while (offset + frameSize <= combined.length) {
        const frame = combined.slice(offset, offset + frameSize);
        const vadResult = this.vadEngine.processFrame(frame);
        this.emit('speech-chunk', frame, vadResult?.isSpeech ?? false);
        offset += frameSize;
      }

      if (offset < combined.length) {
        this.micRemainder = combined.slice(offset);
      } else {
        this.micRemainder = new Float32Array(0);
      }

      // 6. Emits 'telemetry' event with { micLevel, systemLevel, isSpeaking, timestamp }
      const telemetry: AudioTelemetry = {
        micLevel: this.micLevel,
        systemLevel: this.systemLevel,
        isSpeaking: this.vadEngine?.isSpeaking ?? false,
        timestamp: Date.now()
      };
      this.emit('telemetry', telemetry);

    } else if (channel === 'system') {
      if (this.captureConfig?.enableSystem === false) return;

      // Rolling circular buffer for system audio: make room if full
      if (this.systemBuffer.freeSpace() < resampled.length) {
        this.systemBuffer.skip(resampled.length - this.systemBuffer.freeSpace());
      }
      this.systemBuffer.write(resampled);

      // Computes level and updates current systemLevel
      this.systemLevel = this.calculateRmsLevel(resampled);

      // Emits 'telemetry' event with { micLevel, systemLevel, isSpeaking, timestamp }
      const telemetry: AudioTelemetry = {
        micLevel: this.micLevel,
        systemLevel: this.systemLevel,
        isSpeaking: this.vadEngine?.isSpeaking ?? false,
        timestamp: Date.now()
      };
      this.emit('telemetry', telemetry);
    }
  }

  /**
   * Flushes in-progress speech segment from VAD engine and returns completed SpeechSegment.
   * If speech was not active, returns null.
   */
  public flush(): SpeechSegment | null {
    if (this.micRemainder.length > 0 && this.vadEngine?.isSpeaking) {
      const frameSize = this.vadEngine.getConfig?.()?.frameSize ?? 512;
      const padded = new Float32Array(frameSize);
      padded.set(this.micRemainder);
      const vadResult = this.vadEngine.processFrame(padded);
      this.emit('speech-chunk', padded, vadResult?.isSpeech ?? false);
    }
    this.micRemainder = new Float32Array(0);
    return this.vadEngine?.flush?.() ?? null;
  }

  /**
   * Cleans up all listeners and resources.
   */
  public dispose(): void {
    this.reset();
    this.removeAllListeners();
  }

  /**
   * Resets all internal buffers, filter states, VAD engine states, and levels.
   */
  public reset(): void {
    this.micRemainder = new Float32Array(0);
    this.micLevel = 0;
    this.systemLevel = 0;
    this.capturing = false;
    this.captureConfig = undefined;
    this.micBuffer.clear();
    this.systemBuffer.clear();
    this.filter.reset();
    this.vadEngine.reset();
  }

  /**
   * Access internal VAD engine instance.
   */
  public getVadEngine(): SileroVADEngine {
    return this.vadEngine;
  }

  /**
   * Access internal mic circular buffer.
   */
  public getMicBuffer(): CircularAudioBuffer {
    return this.micBuffer;
  }

  /**
   * Access internal system loopback circular buffer.
   */
  public getSystemBuffer(): CircularAudioBuffer {
    return this.systemBuffer;
  }

  /**
   * Access internal high-pass filter.
   */
  public getFilter(): HighPassFilter {
    return this.filter;
  }

  /**
   * Current microphone RMS level (0.0 to 1.0).
   */
  public getMicLevel(): number {
    return this.micLevel;
  }

  /**
   * Current system audio RMS level (0.0 to 1.0).
   */
  public getSystemLevel(): number {
    return this.systemLevel;
  }

  /**
   * Current capture configuration if active.
   */
  public getCaptureConfig(): AudioCaptureConfig | undefined {
    return this.captureConfig ? { ...this.captureConfig } : undefined;
  }

  private bindVadHandlers(): void {
    if (!this.vadEngine || typeof this.vadEngine.setHandlers !== 'function') {
      return;
    }

    this.vadEngine.setHandlers({
      onSpeechStart: (timestamp: number) => {
        this.emit('speech-start', timestamp);
      },
      onSpeechEnd: (segment: SpeechSegment) => {
        this.emit('speech-end', segment);
      }
    });
  }
}

export const audioCaptureService = new AudioCaptureService();
export default audioCaptureService;
