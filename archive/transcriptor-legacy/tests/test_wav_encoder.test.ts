import { describe, it, expect } from 'vitest'
import { pcmToWavBuffer } from '../src/modules/transcriptor/main/transcription/wav-encoder.service'
import type {
  TranscriptionMode,
  SpeakerLabel,
  TranscribedSegment,
  ASRProviderType,
  ASRConfig,
  ASRTranscriptionResult
} from '../src/modules/transcriptor/shared/transcription.types'

describe('WAV Encoder (pcmToWavBuffer)', () => {
  it('creates a valid 44-byte RIFF/WAVE header for empty Float32Array', () => {
    const emptySamples = new Float32Array(0)
    const wavBuffer = pcmToWavBuffer(emptySamples, 16000)

    expect(wavBuffer).toBeInstanceOf(Buffer)
    expect(wavBuffer.length).toBe(44)

    // RIFF Chunk
    expect(wavBuffer.toString('ascii', 0, 4)).toBe('RIFF')
    expect(wavBuffer.readUInt32LE(4)).toBe(36) // 36 + 0
    expect(wavBuffer.toString('ascii', 8, 12)).toBe('WAVE')

    // fmt subchunk
    expect(wavBuffer.toString('ascii', 12, 16)).toBe('fmt ')
    expect(wavBuffer.readUInt32LE(16)).toBe(16) // Subchunk1Size (16 for PCM)
    expect(wavBuffer.readUInt16LE(20)).toBe(1) // AudioFormat (1 = PCM)
    expect(wavBuffer.readUInt16LE(22)).toBe(1) // NumChannels (1 = Mono)
    expect(wavBuffer.readUInt32LE(24)).toBe(16000) // SampleRate
    expect(wavBuffer.readUInt32LE(28)).toBe(32000) // ByteRate (16000 * 1 * 2)
    expect(wavBuffer.readUInt16LE(32)).toBe(2) // BlockAlign (1 * 2)
    expect(wavBuffer.readUInt16LE(34)).toBe(16) // BitsPerSample (16)

    // data subchunk
    expect(wavBuffer.toString('ascii', 36, 40)).toBe('data')
    expect(wavBuffer.readUInt32LE(40)).toBe(0) // Subchunk2Size (data length in bytes)
  })

  it('correctly sets custom sample rates and calculates byteRate', () => {
    const samples = new Float32Array(10)
    const wavBuffer48k = pcmToWavBuffer(samples, 48000)

    expect(wavBuffer48k.length).toBe(44 + 20)
    expect(wavBuffer48k.readUInt32LE(24)).toBe(48000) // SampleRate
    expect(wavBuffer48k.readUInt32LE(28)).toBe(96000) // ByteRate = 48000 * 2
    expect(wavBuffer48k.readUInt32LE(40)).toBe(20) // 10 samples * 2 bytes
    expect(wavBuffer48k.readUInt32LE(4)).toBe(36 + 20) // 56
  })

  it('defaults to 16000 Hz when sampleRate is omitted', () => {
    const samples = new Float32Array(5)
    const wavBuffer = pcmToWavBuffer(samples)

    expect(wavBuffer.readUInt32LE(24)).toBe(16000)
    expect(wavBuffer.readUInt32LE(28)).toBe(32000)
  })

  it('correctly encodes 16-bit PCM samples with little-endian format', () => {
    const samples = new Float32Array([0.0, 1.0, -1.0, 0.5, -0.5])
    const wavBuffer = pcmToWavBuffer(samples, 16000)

    expect(wavBuffer.length).toBe(44 + 5 * 2)

    // Check sample values at offset 44
    expect(wavBuffer.readInt16LE(44)).toBe(0)
    expect(wavBuffer.readInt16LE(46)).toBe(32767)
    expect(wavBuffer.readInt16LE(48)).toBe(-32768)
    expect(wavBuffer.readInt16LE(50)).toBe(Math.round(0.5 * 32767))
    expect(wavBuffer.readInt16LE(52)).toBe(Math.round(-0.5 * 32768))
  })

  it('clamps out-of-range samples to prevent 16-bit integer overflow', () => {
    // Values outside [-1.0, 1.0]
    const samples = new Float32Array([1.5, 2.0, 100.0, -1.8, -3.5, -999.0])
    const wavBuffer = pcmToWavBuffer(samples, 16000)

    expect(wavBuffer.readInt16LE(44)).toBe(32767)
    expect(wavBuffer.readInt16LE(46)).toBe(32767)
    expect(wavBuffer.readInt16LE(48)).toBe(32767)
    expect(wavBuffer.readInt16LE(50)).toBe(-32768)
    expect(wavBuffer.readInt16LE(52)).toBe(-32768)
    expect(wavBuffer.readInt16LE(54)).toBe(-32768)
  })

  it('operates 100% in-memory without file operations', () => {
    const samples = new Float32Array(1600) // 100ms at 16kHz
    const wavBuffer = pcmToWavBuffer(samples, 16000)

    expect(wavBuffer).toBeInstanceOf(Buffer)
    expect(wavBuffer.length).toBe(44 + 3200)
  })
})

describe('Transcription Types verification', () => {
  it('allows valid type assignments', () => {
    const mode: TranscriptionMode = 'ghost'
    const speaker: SpeakerLabel = 'TÚ'
    const provider: ASRProviderType = 'whisper_vulkan'

    const config: ASRConfig = {
      provider,
      apiKey: 'test-key',
      modelName: 'whisper-base',
      language: 'es',
      targetLanguage: 'en',
      temperature: 0.2
    }

    const segment: TranscribedSegment = {
      id: 'seg-1',
      sessionId: 'session-123',
      speaker,
      startTime: 0.0,
      endTime: 2.5,
      text: 'Hola mundo',
      translatedText: 'Hello world',
      confidence: 0.98,
      language: 'es',
      isPartial: false,
      timestamp: Date.now()
    }

    const result: ASRTranscriptionResult = {
      text: 'Hola mundo',
      language: 'es',
      confidence: 0.98,
      durationMs: 2500
    }

    expect(mode).toBe('ghost')
    expect(speaker).toBe('TÚ')
    expect(config.provider).toBe('whisper_vulkan')
    expect(segment.id).toBe('seg-1')
    expect(result.durationMs).toBe(2500)
  })
})
