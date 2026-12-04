/**
 * Circular Audio Buffer Service
 * Provides a high-performance ring buffer for Float32 PCM audio frames
 * with wrapping boundary management and peek/read mechanisms.
 */

export class CircularAudioBuffer {
  private readonly buffer: Float32Array;
  private readonly _capacity: number;
  private readIndex: number = 0;
  private writeIndex: number = 0;
  private size: number = 0;

  constructor(capacity: number) {
    if (!Number.isFinite(capacity) || capacity <= 0) {
      throw new Error(`CircularAudioBuffer: capacity must be a positive integer, received: ${capacity}`);
    }
    this._capacity = Math.floor(capacity);
    this.buffer = new Float32Array(this._capacity);
  }

  /**
   * Maximum capacity of the circular buffer in Float32 samples.
   */
  public capacity(): number {
    return this._capacity;
  }

  /**
   * Number of available Float32 audio samples ready to be read.
   */
  public availableSamples(): number {
    return this.size;
  }

  /**
   * Remaining free space in Float32 samples before filling the buffer.
   */
  public freeSpace(): number {
    return this._capacity - this.size;
  }

  /**
   * Reset read/write pointers and clear the buffer contents.
   */
  public clear(): void {
    this.readIndex = 0;
    this.writeIndex = 0;
    this.size = 0;
    this.buffer.fill(0);
  }

  /**
   * Writes Float32 PCM audio samples to the circular buffer.
   * Handles circular boundary wrap-around without buffer overflow.
   *
   * @param data Audio samples to write.
   * @returns Number of samples successfully written.
   */
  public write(data: Float32Array): number {
    if (!data || data.length === 0) {
      return 0;
    }

    const toWrite = Math.min(data.length, this.freeSpace());
    if (toWrite <= 0) {
      return 0;
    }

    const firstChunk = Math.min(toWrite, this._capacity - this.writeIndex);
    this.buffer.set(data.subarray(0, firstChunk), this.writeIndex);

    const secondChunk = toWrite - firstChunk;
    if (secondChunk > 0) {
      this.buffer.set(data.subarray(firstChunk, toWrite), 0);
    }

    this.writeIndex = (this.writeIndex + toWrite) % this._capacity;
    this.size += toWrite;
    return toWrite;
  }

  /**
   * Advances the read pointer and decrements available samples by length
   * without allocating intermediate heap arrays.
   *
   * @param length Number of samples to skip.
   * @returns Number of samples actually skipped.
   */
  public skip(length: number): number {
    if (!Number.isFinite(length) || length <= 0 || this.size === 0) {
      return 0;
    }

    const toSkip = Math.min(Math.floor(length), this.size);
    this.readIndex = (this.readIndex + toSkip) % this._capacity;
    this.size -= toSkip;
    return toSkip;
  }

  /**
   * Reads Float32 audio samples from the buffer and advances the read pointer.
   *
   * @param length Number of samples requested.
   * @returns Float32Array with the read audio samples.
   */
  public read(length: number): Float32Array {
    if (!Number.isFinite(length) || length <= 0 || this.size === 0) {
      return new Float32Array(0);
    }

    const toRead = Math.min(Math.floor(length), this.size);
    if (toRead <= 0) {
      return new Float32Array(0);
    }

    const output = new Float32Array(toRead);

    const firstChunk = Math.min(toRead, this._capacity - this.readIndex);
    output.set(this.buffer.subarray(this.readIndex, this.readIndex + firstChunk), 0);

    const secondChunk = toRead - firstChunk;
    if (secondChunk > 0) {
      output.set(this.buffer.subarray(0, secondChunk), firstChunk);
    }

    this.readIndex = (this.readIndex + toRead) % this._capacity;
    this.size -= toRead;
    return output;
  }

  /**
   * Peeks Float32 audio samples from the buffer without advancing the read pointer.
   *
   * @param length Number of samples to inspect.
   * @param offset Optional offset from the current read pointer.
   * @returns Float32Array containing inspected samples.
   */
  public peek(length: number, offset: number = 0): Float32Array {
    if (!Number.isFinite(length) || length <= 0 || !Number.isFinite(offset) || this.size === 0) {
      return new Float32Array(0);
    }

    const actualOffset = Math.max(0, Math.floor(offset));
    if (actualOffset >= this.size) {
      return new Float32Array(0);
    }

    const availableFromOffset = this.size - actualOffset;
    const toPeek = Math.min(Math.floor(length), availableFromOffset);
    if (toPeek <= 0) {
      return new Float32Array(0);
    }

    const output = new Float32Array(toPeek);
    const startIdx = (this.readIndex + actualOffset) % this._capacity;

    const firstChunk = Math.min(toPeek, this._capacity - startIdx);
    output.set(this.buffer.subarray(startIdx, startIdx + firstChunk), 0);

    const secondChunk = toPeek - firstChunk;
    if (secondChunk > 0) {
      output.set(this.buffer.subarray(0, secondChunk), firstChunk);
    }

    return output;
  }
}
