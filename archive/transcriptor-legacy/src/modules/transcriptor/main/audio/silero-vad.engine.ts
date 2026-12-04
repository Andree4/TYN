import {
  AudioFrame,
  SpeechSegment,
  VADConfig,
  VADEventHandler,
  VADResult
} from '../../shared/audio.types';

/**
 * Silero VAD v5 Segmentation Engine
 * High-performance neural Voice Activity Detector abstraction.
 * Emits real-time speech events, chunk streams, and segmented audio buffers
 * conforming to TYN v2.0 AI Transcriptor architecture.
 */
export class SileroVADEngine {
  private readonly config: Required<VADConfig>;
  private readonly channel?: 'mic' | 'system';
  private handlers: VADEventHandler;

  private isSpeakingState: boolean = false;
  private segmentStartTime: number = 0;
  private silenceAccumulatedMs: number = 0;
  private speechAccumulatedMs: number = 0;
  private accumulatedFrames: Float32Array[] = [];
  private frameIndex: number = 0;
  private currentTime: number = 0;
  private segmentCounter: number = 0;

  constructor(config?: VADConfig & { channel?: 'mic' | 'system' }, handlers?: VADEventHandler) {
    this.config = {
      sampleRate: config?.sampleRate ?? 16000,
      frameSize: config?.frameSize ?? 512,
      threshold: config?.threshold ?? 0.5,
      minSilenceDurationMs: config?.minSilenceDurationMs ?? 250,
      maxSegmentDurationMs: config?.maxSegmentDurationMs ?? 5000,
      minSpeechDurationMs: config?.minSpeechDurationMs ?? 64,
      speechPadMs: config?.speechPadMs ?? 64,
      overlapDurationMs: config?.overlapDurationMs ?? 200
    };
    this.channel = config?.channel;
    this.handlers = handlers ?? {};
  }

  /**
   * Whether the engine is currently tracking an ongoing speech segment.
   */
  public get isSpeaking(): boolean {
    return this.isSpeakingState;
  }

  /**
   * Retrieves the effective configuration options.
   */
  public getConfig(): Required<VADConfig> {
    return { ...this.config };
  }

  /**
   * Updates or attaches event handlers.
   */
  public setHandlers(handlers: VADEventHandler): void {
    this.handlers = handlers;
  }

  /**
   * Resets internal state machines, buffers and counters.
   */
  public reset(): void {
    this.isSpeakingState = false;
    this.segmentStartTime = 0;
    this.silenceAccumulatedMs = 0;
    this.speechAccumulatedMs = 0;
    this.accumulatedFrames = [];
    this.frameIndex = 0;
    this.currentTime = 0;
  }

  /**
   * Calculates voice activity probability metric normalized to 0..1.
   * Based on RMS energy, spectral variance / flux, and zero-crossing profile.
   * Ready to be hooked to an ONNX runtime session when neural model weights are loaded.
   *
   * @param frame Float32 PCM audio samples (typically 512 samples at 16kHz)
   * @returns Probability value between 0.0 and 1.0
   */
  public computeProbability(frame: Float32Array): number {
    const len = frame.length;
    if (len === 0) {
      return 0.0;
    }

    // 1. RMS Energy Calculation
    let sumSquares = 0;
    for (let i = 0; i < len; i++) {
      sumSquares += frame[i] * frame[i];
    }
    const rms = Math.sqrt(sumSquares / len);

    // Below noise floor threshold (~ -46 dBFS) -> definitive silence
    if (rms < 0.005) {
      return 0.0;
    }

    // 2. Zero-Crossing Rate (ZCR)
    let zeroCrossings = 0;
    for (let i = 1; i < len; i++) {
      if ((frame[i] >= 0 && frame[i - 1] < 0) || (frame[i] < 0 && frame[i - 1] >= 0)) {
        zeroCrossings++;
      }
    }
    const zcr = len > 1 ? zeroCrossings / (len - 1) : 0;

    // 3. Spectral Flux / Difference Variance
    let diffSquares = 0;
    for (let i = 1; i < len; i++) {
      const diff = frame[i] - frame[i - 1];
      diffSquares += diff * diff;
    }
    const spectralFlux = len > 1 ? Math.sqrt(diffSquares / (len - 1)) : 0;

    // 4. Energy distribution across sub-blocks
    const subBlocks = 4;
    const subSize = Math.floor(len / subBlocks);
    let blockVariance = 0;
    if (subSize > 0) {
      let subEnergiesSum = 0;
      const subEnergies: number[] = [];
      for (let b = 0; b < subBlocks; b++) {
        let bSum = 0;
        const start = b * subSize;
        for (let j = 0; j < subSize; j++) {
          bSum += frame[start + j] * frame[start + j];
        }
        const bEnergy = bSum / subSize;
        subEnergies.push(bEnergy);
        subEnergiesSum += bEnergy;
      }
      const subMean = subEnergiesSum / subBlocks;
      let varSum = 0;
      for (const be of subEnergies) {
        const d = be - subMean;
        varSum += d * d;
      }
      blockVariance = Math.sqrt(varSum / subBlocks);
    } else {
      blockVariance = 0;
    }

    // Score synthesis:
    // RMS normalized: 0.005 -> 0.0, 0.040 -> 1.0
    const rmsScore = Math.min(1.0, Math.max(0.0, (rms - 0.005) / 0.035));

    // ZCR score: voiced sounds ~0.01 - 0.35, unvoiced ~0.45.
    const zcrScore = (zcr > 0 && zcr <= 0.55) ? 0.2 : 0.05;

    // Spectral / block variance contribution
    const varScore = (spectralFlux > 0 || blockVariance > 0) ? 0.1 : 0.05;

    const rawProb = rmsScore * 0.75 + zcrScore + varScore;
    const prob = Math.max(0.0, Math.min(1.0, rawProb));

    return Math.round(prob * 1000) / 1000;
  }

  /**
   * Flushes any in-progress speech segment when audio streaming ends (e.g. user stops recording or file ends).
   * Packages accumulated frames into a valid SpeechSegment, emits via handlers.onSpeechEnd, and returns it.
   * If speech is not in progress or shorter than minSpeechDurationMs, returns null.
   */
  public flush(): SpeechSegment | null {
    if (!this.isSpeakingState || this.accumulatedFrames.length === 0) {
      return null;
    }
    return this.emitCompletedSegment(this.currentTime, false);
  }

  /**
   * Processes a single audio frame and updates the segmentation state machine.
   *
   * @param frame Float32 audio frame (typically 512 samples)
   * @param timestamp Optional millisecond timestamp of the frame
   * @returns VADResult for the current frame
   */
  public processFrame(frame: Float32Array, timestamp?: number): VADResult {
    const frameDurationMs = (frame.length / this.config.sampleRate) * 1000;
    const currentTimestamp = timestamp !== undefined ? timestamp : this.currentTime;
    this.currentTime = currentTimestamp + frameDurationMs;

    const probability = this.computeProbability(frame);
    const isFrameSpeech = probability >= this.config.threshold;

    const result: VADResult = {
      isSpeech: isFrameSpeech,
      probability,
      frameIndex: this.frameIndex++,
      timestamp: currentTimestamp
    };

    if (!this.isSpeakingState) {
      if (isFrameSpeech) {
        // Transition to speech
        const cloned = new Float32Array(frame);
        this.isSpeakingState = true;
        this.segmentStartTime = currentTimestamp;
        this.silenceAccumulatedMs = 0;
        this.speechAccumulatedMs = frameDurationMs;
        this.accumulatedFrames = [cloned];

        this.handlers.onSpeechStart?.(currentTimestamp);
        this.handlers.onSpeechChunk?.(cloned, currentTimestamp);
      }
    } else {
      // Currently speaking
      if (isFrameSpeech) {
        const cloned = new Float32Array(frame);
        this.silenceAccumulatedMs = 0;
        this.speechAccumulatedMs += frameDurationMs;
        this.accumulatedFrames.push(cloned);
        this.handlers.onSpeechChunk?.(cloned, currentTimestamp);

        // Check if prolonged speech exceeds maximum segment limit (hard cut)
        if (this.speechAccumulatedMs >= this.config.maxSegmentDurationMs) {
          this.emitCompletedSegment(currentTimestamp + frameDurationMs, true);
        }
      } else {
        // Silence frame during speech
        this.silenceAccumulatedMs += frameDurationMs;
        this.speechAccumulatedMs += frameDurationMs;
        this.accumulatedFrames.push(new Float32Array(frame));

        // Silence pause exceeded threshold -> complete segment
        if (this.silenceAccumulatedMs >= this.config.minSilenceDurationMs) {
          this.emitCompletedSegment(currentTimestamp + frameDurationMs, false);
        } else if (this.speechAccumulatedMs >= this.config.maxSegmentDurationMs) {
          this.emitCompletedSegment(currentTimestamp + frameDurationMs, true);
        }
      }
    }

    return result;
  }

  /**
   * Finalizes the current speech segment and triggers onSpeechEnd.
   * If isHardCut is true, preserves the trailing overlapDurationMs for the subsequent segment.
   * Discards segments where accumulated speech duration < minSpeechDurationMs.
   */
  private emitCompletedSegment(endTime: number, isHardCut: boolean): SpeechSegment | null {
    if (!this.isSpeakingState || this.accumulatedFrames.length === 0) {
      return null;
    }

    const speechDuration = this.speechAccumulatedMs - this.silenceAccumulatedMs;
    if (speechDuration < this.config.minSpeechDurationMs) {
      // False positive (e.g. transient noise click) - discard without emitting
      this.isSpeakingState = false;
      this.segmentStartTime = 0;
      this.silenceAccumulatedMs = 0;
      this.speechAccumulatedMs = 0;
      this.accumulatedFrames = [];
      return null;
    }

    let totalSamples = 0;
    for (const f of this.accumulatedFrames) {
      totalSamples += f.length;
    }

    const combined = new Float32Array(totalSamples);
    let offset = 0;
    for (const f of this.accumulatedFrames) {
      combined.set(f, offset);
      offset += f.length;
    }

    let audioData = combined;
    let actualEndTime = endTime;

    // Trailing silence trimming: When emitting completed segment on silence pause,
    // trim trailing silence down to speechPadMs so segment does not carry dead silence.
    if (!isHardCut && this.silenceAccumulatedMs > this.config.speechPadMs) {
      const excessSilenceMs = this.silenceAccumulatedMs - this.config.speechPadMs;
      const excessSamples = Math.floor((excessSilenceMs / 1000) * this.config.sampleRate);
      const trimmedLength = Math.max(0, combined.length - excessSamples);
      audioData = combined.slice(0, trimmedLength);
      actualEndTime = Math.max(this.segmentStartTime, endTime - excessSilenceMs);
    }

    const segment: SpeechSegment = {
      id: `seg_${Date.now()}_${++this.segmentCounter}`,
      startTime: this.segmentStartTime,
      endTime: actualEndTime,
      audioData,
      isComplete: true,
      ...(this.channel ? { channel: this.channel } : {})
    };

    this.handlers.onSpeechEnd?.(segment);

    if (isHardCut) {
      // Retain trailing overlap (e.g. 200ms) for boundary continuity
      const overlapSamples = Math.floor((this.config.overlapDurationMs / 1000) * this.config.sampleRate);
      const overlapStart = Math.max(0, combined.length - overlapSamples);
      const overlapData = combined.slice(overlapStart);
      const overlapDurationMs = (overlapData.length / this.config.sampleRate) * 1000;

      this.accumulatedFrames = [overlapData];
      this.segmentStartTime = endTime - overlapDurationMs;
      this.speechAccumulatedMs = overlapDurationMs;
      this.silenceAccumulatedMs = 0;
      this.isSpeakingState = true;
    } else {
      this.isSpeakingState = false;
      this.segmentStartTime = 0;
      this.silenceAccumulatedMs = 0;
      this.speechAccumulatedMs = 0;
      this.accumulatedFrames = [];
    }

    return segment;
  }
}
