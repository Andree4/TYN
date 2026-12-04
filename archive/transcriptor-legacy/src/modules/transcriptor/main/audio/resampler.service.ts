/**
 * Resampling and Audio Filtering Service
 * Converts multi-rate audio streams (48kHz, 44.1kHz) to 16kHz mono Float32,
 * and applies a 1st-order IIR high-pass RC filter to eliminate DC offset and rumble.
 */

/**
 * Downsamples an input Float32Array buffer from inputSampleRate down to 16000 Hz.
 * Uses high-precision linear interpolation.
 * Clamps output sample values strictly between -1.0 and 1.0.
 *
 * @param input Float32Array of audio samples
 * @param inputSampleRate Source sample rate in Hz (e.g. 48000, 44100, 16000)
 * @returns Float32Array resampled to 16000 Hz
 */
export function downsampleTo16k(input: Float32Array, inputSampleRate: number): Float32Array {
  if (inputSampleRate <= 0 || !Number.isFinite(inputSampleRate)) {
    throw new Error(`Invalid inputSampleRate: ${inputSampleRate}`);
  }

  // If inputSampleRate is already 16kHz, return a clone of the input array
  if (inputSampleRate === 16000) {
    return new Float32Array(input);
  }

  const targetSampleRate = 16000;
  const outputLength = Math.floor(input.length * (targetSampleRate / inputSampleRate));
  const output = new Float32Array(outputLength);
  const ratio = inputSampleRate / targetSampleRate;

  for (let i = 0; i < outputLength; i++) {
    const srcPos = i * ratio;
    const index = Math.floor(srcPos);
    const fraction = srcPos - index;

    let val: number;
    if (index >= input.length - 1) {
      val = input[input.length - 1] ?? 0;
    } else {
      val = input[index] * (1 - fraction) + input[index + 1] * fraction;
    }

    // Clamps sample values strictly between -1.0 and 1.0
    if (val > 1.0) {
      val = 1.0;
    } else if (val < -1.0) {
      val = -1.0;
    }

    output[i] = val;
  }

  return output;
}

/**
 * 1st-order High-Pass RC Filter (IIR)
 *
 * Implements:
 *   rc = 1 / (2 * Math.PI * cutoffHz)
 *   dt = 1 / sampleRate
 *   alpha = rc / (rc + dt)
 *   y[n] = alpha * (prevY + x[n] - prevX)
 */
export class HighPassFilter {
  private readonly cutoffHz: number;
  private readonly sampleRate: number;
  private readonly alpha: number;
  private prevX: number = 0;
  private prevY: number = 0;

  constructor(cutoffHz: number = 80, sampleRate: number = 16000) {
    if (cutoffHz <= 0 || sampleRate <= 0 || cutoffHz >= sampleRate / 2) {
      throw new Error(
        `Invalid filter parameters: cutoffHz=${cutoffHz}, sampleRate=${sampleRate}. Cutoff must be between 0 and Nyquist (sampleRate/2).`
      );
    }
    this.cutoffHz = cutoffHz;
    this.sampleRate = sampleRate;
    const rc = 1 / (2 * Math.PI * cutoffHz);
    const dt = 1 / sampleRate;
    this.alpha = rc / (rc + dt);
    this.reset();
  }

  /**
   * Processes a chunk of audio samples through the high-pass filter.
   * Maintains state across successive calls until reset() is invoked.
   * Sanitizes non-finite inputs to prevent state poisoning.
   *
   * @param samples Input Float32Array
   * @param output Optional pre-allocated output buffer for zero-allocation performance
   * @returns Filtered Float32Array
   */
  public process(samples: Float32Array, output?: Float32Array): Float32Array {
    const len = samples.length;
    const out = output ?? new Float32Array(len);
    for (let i = 0; i < len; i++) {
      const raw = samples[i];
      const x = Number.isFinite(raw) ? raw : 0;
      const y = this.alpha * (this.prevY + x - this.prevX);
      this.prevX = x;
      this.prevY = Number.isFinite(y) ? y : 0;
      out[i] = Math.max(-1.0, Math.min(1.0, this.prevY));
    }
    return out;
  }

  /**
   * Resets internal filter state (prevX = 0, prevY = 0).
   */
  public reset(): void {
    this.prevX = 0;
    this.prevY = 0;
  }

  public getAlpha(): number {
    return this.alpha;
  }

  public getCutoffHz(): number {
    return this.cutoffHz;
  }

  public getSampleRate(): number {
    return this.sampleRate;
  }
}
