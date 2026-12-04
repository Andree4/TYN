/**
 * In-memory WAV encoder service.
 * Converts PCM Float32Array audio samples into standard 16-bit PCM RIFF/WAVE Buffer.
 */

/**
 * Converts mono Float32Array PCM samples to a 16-bit linear PCM WAV Buffer in memory.
 *
 * @param samples Float32Array containing audio samples normalized between -1.0 and 1.0.
 * @param sampleRate Audio sample rate in Hz (defaults to 16000 Hz).
 * @returns Buffer containing the complete WAV file (44-byte header + 16-bit PCM data).
 */
export function pcmToWavBuffer(samples: Float32Array, sampleRate = 16000): Buffer {
  const numChannels = 1;
  const bitsPerSample = 16;
  const bytesPerSample = bitsPerSample / 8;
  const dataByteLength = samples.length * bytesPerSample;
  const byteRate = sampleRate * numChannels * bytesPerSample;
  const blockAlign = numChannels * bytesPerSample;
  const totalBufferLength = 44 + dataByteLength;

  const buffer = Buffer.alloc(totalBufferLength);

  // 1. RIFF Chunk Descriptor
  buffer.write('RIFF', 0, 'ascii');
  buffer.writeUInt32LE(36 + dataByteLength, 4); // ChunkSize: 36 + data length
  buffer.write('WAVE', 8, 'ascii');

  // 2. "fmt " Subchunk
  buffer.write('fmt ', 12, 'ascii');
  buffer.writeUInt32LE(16, 16); // Subchunk1Size: 16 for PCM
  buffer.writeUInt16LE(1, 20); // AudioFormat: 1 (PCM)
  buffer.writeUInt16LE(numChannels, 22); // NumChannels: 1 (Mono)
  buffer.writeUInt32LE(sampleRate, 24); // SampleRate
  buffer.writeUInt32LE(byteRate, 28); // ByteRate: sampleRate * numChannels * bitsPerSample / 8
  buffer.writeUInt16LE(blockAlign, 32); // BlockAlign: numChannels * bitsPerSample / 8
  buffer.writeUInt16LE(bitsPerSample, 34); // BitsPerSample: 16

  // 3. "data" Subchunk
  buffer.write('data', 36, 'ascii');
  buffer.writeUInt32LE(dataByteLength, 40); // Subchunk2Size: data length in bytes

  // 4. Write 16-bit PCM audio samples
  let offset = 44;
  for (let i = 0; i < samples.length; i++) {
    let s = Number.isFinite(samples[i]) ? samples[i] : 0;
    if (s > 1.0) s = 1.0;
    else if (s < -1.0) s = -1.0;

    const intVal = s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7FFF);
    buffer.writeInt16LE(intVal, offset);
    offset += 2;
  }

  return buffer;
}
