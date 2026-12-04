import { describe, it, expect, vi, beforeEach } from 'vitest'
import { EventEmitter } from 'events'

const mockSpawn = vi.fn()

vi.mock('child_process', async (importOriginal) => {
  const actual = await importOriginal<typeof import('child_process')>()
  return {
    ...actual,
    default: {
      ...actual,
      spawn: (...args: any[]) => mockSpawn(...args)
    },
    spawn: (...args: any[]) => mockSpawn(...args)
  }
})

vi.mock('node:child_process', async (importOriginal) => {
  const actual = await importOriginal<typeof import('child_process')>()
  return {
    ...actual,
    default: {
      ...actual,
      spawn: (...args: any[]) => mockSpawn(...args)
    },
    spawn: (...args: any[]) => mockSpawn(...args)
  }
})

import {
  MediaDecoderService,
  AudioSlice,
  isSupportedMediaFile,
  parseDurationFromStderr,
  pcm16ToFloat32,
  sliceAudioIntoFrames
} from '../src/modules/transcriptor/main/batch/media-decoder.service'

describe('MediaDecoderService and Audio Utilities', () => {
  describe('isSupportedMediaFile', () => {
    it('returns true for supported audio and video formats', () => {
      const supportedFormats = [
        'audio.mp3',
        'voice.wav',
        'recording.m4a',
        'sound.ogg',
        'music.flac',
        'video.mp4',
        'movie.mkv',
        'clip.mov',
        'stream.webm',
        'classic.avi',
        'podcast.aac'
      ]

      for (const file of supportedFormats) {
        expect(isSupportedMediaFile(file)).toBe(true)
        const service = new MediaDecoderService()
        expect(service.isSupportedMediaFile(file)).toBe(true)
      }
    })

    it('returns true for case-insensitive uppercase extensions', () => {
      expect(isSupportedMediaFile('AUDIO.MP3')).toBe(true)
      expect(isSupportedMediaFile('VIDEO.MKV')).toBe(true)
      expect(isSupportedMediaFile('TRACK.WAV')).toBe(true)
    })

    it('returns false for unsupported formats and non-media files', () => {
      const unsupported = [
        'document.pdf',
        'notes.txt',
        'installer.exe',
        'photo.png',
        'image.jpg',
        'style.css',
        'no_extension',
        ''
      ]

      for (const file of unsupported) {
        expect(isSupportedMediaFile(file)).toBe(false)
        const service = new MediaDecoderService()
        expect(service.isSupportedMediaFile(file)).toBe(false)
      }
    })
  })

  describe('parseDurationFromStderr', () => {
    it('correctly parses duration string to seconds', () => {
      const stderr = 'Duration: 00:03:45.60, start: 0.000000, bitrate: 128 kb/s'
      // 0*3600 + 3*60 + 45.60 = 180 + 45.60 = 225.6 seconds
      expect(parseDurationFromStderr(stderr)).toBeCloseTo(225.6, 2)

      const service = new MediaDecoderService()
      expect(service.parseDurationFromStderr(stderr)).toBeCloseTo(225.6, 2)
    })

    it('parses duration with hours, minutes, seconds and decimals', () => {
      const stderr = '  Duration: 01:23:45.67, bitrate: 320 kb/s'
      // 1*3600 + 23*60 + 45.67 = 3600 + 1380 + 45.67 = 5025.67 seconds
      expect(parseDurationFromStderr(stderr)).toBeCloseTo(5025.67, 2)
    })

    it('returns 0 for invalid or missing duration strings', () => {
      expect(parseDurationFromStderr('Stream #0:0: Audio: mp3, 44100 Hz, stereo')).toBe(0)
      expect(parseDurationFromStderr('Duration: N/A, start: 0.000000')).toBe(0)
      expect(parseDurationFromStderr('')).toBe(0)
    })
  })

  describe('pcm16ToFloat32', () => {
    it('converts 4-byte buffer [0, 32767] to Float32Array [0.0, ~1.0]', () => {
      const buffer = Buffer.alloc(4)
      buffer.writeInt16LE(0, 0)
      buffer.writeInt16LE(32767, 2)

      const result = pcm16ToFloat32(buffer)
      expect(result).toBeInstanceOf(Float32Array)
      expect(result.length).toBe(2)
      expect(result[0]).toBeCloseTo(0.0, 4)
      expect(result[1]).toBeCloseTo(1.0, 3)

      const service = new MediaDecoderService()
      const serviceResult = service.pcm16ToFloat32(buffer)
      expect(serviceResult[0]).toBeCloseTo(0.0, 4)
      expect(serviceResult[1]).toBeCloseTo(1.0, 3)
    })

    it('converts negative int16 (-32768) to -1.0', () => {
      const buffer = Buffer.alloc(2)
      buffer.writeInt16LE(-32768, 0)

      const result = pcm16ToFloat32(buffer)
      expect(result.length).toBe(1)
      expect(result[0]).toBeCloseTo(-1.0, 4)
    })

    it('handles empty buffer and odd byte lengths safely', () => {
      expect(pcm16ToFloat32(Buffer.alloc(0)).length).toBe(0)

      // 5 bytes has 2 full 16-bit samples, ignores trailing byte
      const oddBuffer = Buffer.alloc(5)
      oddBuffer.writeInt16LE(16384, 0)
      oddBuffer.writeInt16LE(-16384, 2)
      const oddResult = pcm16ToFloat32(oddBuffer)
      expect(oddResult.length).toBe(2)
      expect(oddResult[0]).toBeCloseTo(0.5, 2)
      expect(oddResult[1]).toBeCloseTo(-0.5, 2)
    })
  })

  describe('sliceAudioIntoFrames', () => {
    it('slices 160,000 samples (10s @ 16kHz) with offset progression and overlap', () => {
      const sampleRate = 16000
      const totalSamples = 160000 // 10s
      const audio = new Float32Array(totalSamples)
      for (let i = 0; i < totalSamples; i++) {
        audio[i] = i / totalSamples
      }

      // window: 4s (64,000 samples), overlap: 1s (16,000 samples) -> step: 3s (48,000 samples)
      const slices: AudioSlice[] = sliceAudioIntoFrames(audio, 4, 1, sampleRate)

      expect(slices.length).toBe(3)

      // Frame 0: 0s -> 4s
      expect(slices[0].startTime).toBeCloseTo(0.0, 2)
      expect(slices[0].endTime).toBeCloseTo(4.0, 2)
      expect(slices[0].audioData.length).toBe(64000)
      expect(slices[0].audioData[0]).toBe(audio[0])

      // Frame 1: 3s -> 7s
      expect(slices[1].startTime).toBeCloseTo(3.0, 2)
      expect(slices[1].endTime).toBeCloseTo(7.0, 2)
      expect(slices[1].audioData.length).toBe(64000)
      expect(slices[1].audioData[0]).toBe(audio[48000])

      // Frame 2: 6s -> 10s
      expect(slices[2].startTime).toBeCloseTo(6.0, 2)
      expect(slices[2].endTime).toBeCloseTo(10.0, 2)
      expect(slices[2].audioData.length).toBe(64000)
      expect(slices[2].audioData[0]).toBe(audio[96000])
    })

    it('slices audio with 0 overlap correctly', () => {
      const sampleRate = 16000
      const totalSamples = 160000 // 10s
      const audio = new Float32Array(totalSamples)

      // window: 5s, overlap: 0s -> 2 equal slices of 5s each
      const slices = sliceAudioIntoFrames(audio, 5, 0, sampleRate)
      expect(slices.length).toBe(2)

      expect(slices[0].startTime).toBeCloseTo(0.0, 2)
      expect(slices[0].endTime).toBeCloseTo(5.0, 2)
      expect(slices[0].audioData.length).toBe(80000)

      expect(slices[1].startTime).toBeCloseTo(5.0, 2)
      expect(slices[1].endTime).toBeCloseTo(10.0, 2)
      expect(slices[1].audioData.length).toBe(80000)
    })

    it('handles empty audio and edge cases', () => {
      expect(sliceAudioIntoFrames(new Float32Array(0), 4, 1).length).toBe(0)
      expect(sliceAudioIntoFrames(new Float32Array(100), 0, 0).length).toBe(0)

      // Audio shorter than window
      const shortAudio = new Float32Array(8000) // 0.5s @ 16kHz
      const slices = sliceAudioIntoFrames(shortAudio, 4, 1, 16000)
      expect(slices.length).toBe(1)
      expect(slices[0].startTime).toBe(0)
      expect(slices[0].endTime).toBeCloseTo(0.5, 2)
      expect(slices[0].audioData.length).toBe(8000)
    })
  })

  describe('decodeToMemory', () => {
    let mockChild: any

    beforeEach(() => {
      vi.clearAllMocks()
      mockChild = new EventEmitter()
      mockChild.stdout = new EventEmitter()
      mockChild.stderr = new EventEmitter()
      mockSpawn.mockReturnValue(mockChild)
    })

    it('spawns FFmpeg with correct arguments for pure in-memory streaming', async () => {
      const service = new MediaDecoderService()
      const decodePromise = service.decodeToMemory('test_video.mp4')

      expect(mockSpawn).toHaveBeenCalledWith('ffmpeg', [
        '-v',
        'error',
        '-stats',
        '-i',
        'test_video.mp4',
        '-vn',
        '-acodec',
        'pcm_s16le',
        '-ac',
        '1',
        '-ar',
        '16000',
        '-f',
        's16le',
        'pipe:1'
      ])

      // Simulate output of 32,000 bytes (1 second of 16kHz mono 16-bit PCM)
      const pcmChunk = Buffer.alloc(32000)
      mockChild.stdout.emit('data', pcmChunk)
      mockChild.emit('close', 0)

      const result = await decodePromise
      expect(result.audio).toBeInstanceOf(Float32Array)
      expect(result.audio.length).toBe(16000)
      expect(result.duration).toBeCloseTo(1.0, 2)
    })

    it('uses custom ffmpeg path if provided in constructor', async () => {
      const service = new MediaDecoderService('C:\\tools\\ffmpeg.exe')
      const decodePromise = service.decodeToMemory('sample.wav')

      expect(mockSpawn).toHaveBeenCalledWith('C:\\tools\\ffmpeg.exe', expect.any(Array))

      mockChild.stdout.emit('data', Buffer.alloc(0))
      mockChild.emit('close', 0)

      await decodePromise
    })

    it('parses duration and time from stderr to emit progress callbacks', async () => {
      const onProgress = vi.fn()
      const service = new MediaDecoderService()
      const decodePromise = service.decodeToMemory('clip.mov', onProgress)

      // Emit duration from stderr
      mockChild.stderr.emit('data', 'Duration: 00:01:40.00, start: 0.000000...\n')
      // Emit stats time: 50 seconds processed (should be ~50%)
      mockChild.stderr.emit('data', 'size= 1600KiB time=00:00:50.00 bitrate= 256.0kbits/s\n')

      expect(onProgress).toHaveBeenCalledWith(50, 50.0)

      // Emit 10 seconds of PCM audio
      mockChild.stdout.emit('data', Buffer.alloc(320000))
      mockChild.emit('close', 0)

      const result = await decodePromise
      expect(result.duration).toBeCloseTo(100.0, 2) // Duration was parsed from stderr as 100s
      expect(onProgress).toHaveBeenCalledWith(100, 100.0)
    })

    it('rejects if FFmpeg exits with non-zero code', async () => {
      const service = new MediaDecoderService()
      const decodePromise = service.decodeToMemory('corrupted.mp3')

      mockChild.stderr.emit('data', 'Invalid data found when processing input\n')
      mockChild.emit('close', 1)

      await expect(decodePromise).rejects.toThrow('FFmpeg exited with code 1')
    })

    it('rejects if FFmpeg process emits error', async () => {
      const service = new MediaDecoderService()
      const decodePromise = service.decodeToMemory('missing.mp3')

      mockChild.emit('error', new Error('spawn ENOENT'))

      await expect(decodePromise).rejects.toThrow('Failed to start FFmpeg process: spawn ENOENT')
    })
  })
})
