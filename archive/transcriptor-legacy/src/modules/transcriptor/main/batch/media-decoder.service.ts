import { spawn } from 'child_process'
import * as path from 'path'

/**
 * Interface representing a time-sliced audio window from a longer audio track.
 */
export interface AudioSlice {
  startTime: number
  endTime: number
  audioData: Float32Array
}

/**
 * Set of supported multimedia container / audio extensions for batch decoding.
 */
const SUPPORTED_MEDIA_EXTENSIONS = new Set<string>([
  '.mp3',
  '.wav',
  '.m4a',
  '.ogg',
  '.flac',
  '.mp4',
  '.mkv',
  '.mov',
  '.webm',
  '.avi',
  '.aac'
])

/**
 * Checks whether a given filename or path has a supported media file extension.
 *
 * @param fileName Path or filename to check.
 * @returns boolean indicating whether the extension is supported.
 */
export function isSupportedMediaFile(fileName: string): boolean {
  if (!fileName || typeof fileName !== 'string') {
    return false
  }
  const ext = path.extname(fileName).toLowerCase()
  return SUPPORTED_MEDIA_EXTENSIONS.has(ext)
}

/**
 * Parses total duration in seconds from FFmpeg stderr output (e.g., "Duration: 00:03:45.60").
 *
 * @param stderr FFmpeg output string containing metadata.
 * @returns Total duration in seconds, or 0 if not found or invalid.
 */
export function parseDurationFromStderr(stderr: string): number {
  if (!stderr) return 0
  const match = stderr.match(/Duration:\s*(\d{2}):(\d{2}):(\d{2}(?:\.\d+)?)/i)
  if (!match) return 0

  const hours = parseInt(match[1], 10)
  const minutes = parseInt(match[2], 10)
  const seconds = parseFloat(match[3])

  if (isNaN(hours) || isNaN(minutes) || isNaN(seconds)) {
    return 0
  }

  return hours * 3600 + minutes * 60 + seconds
}

/**
 * Converts raw 16-bit signed PCM buffer (little-endian) into normalized Float32Array [-1.0, 1.0].
 *
 * @param buffer Raw PCM Buffer containing 16-bit little-endian samples.
 * @returns Float32Array of normalized audio samples.
 */
export function pcm16ToFloat32(buffer: Buffer): Float32Array {
  const numSamples = Math.floor(buffer.length / 2)
  const float32 = new Float32Array(numSamples)

  for (let i = 0; i < numSamples; i++) {
    const int16 = buffer.readInt16LE(i * 2)
    float32[i] = int16 < 0 ? int16 / 32768 : int16 / 32767
  }

  return float32
}

/**
 * Slices continuous PCM Float32Array audio into overlapping or non-overlapping time windows.
 *
 * @param audio Full Float32Array audio stream.
 * @param windowSeconds Window length in seconds (defaults to 30s).
 * @param overlapSeconds Overlap length between consecutive windows in seconds (defaults to 0s).
 * @param sampleRate Sampling rate in Hz (defaults to 16,000 Hz).
 * @returns Array of AudioSlice objects.
 */
export function sliceAudioIntoFrames(
  audio: Float32Array,
  windowSeconds = 30,
  overlapSeconds = 0,
  sampleRate = 16000
): AudioSlice[] {
  const slices: AudioSlice[] = []
  if (!audio || audio.length === 0 || windowSeconds <= 0 || sampleRate <= 0) {
    return slices
  }

  const windowSamples = Math.round(windowSeconds * sampleRate)
  const validOverlap = Math.max(0, Math.min(overlapSeconds, windowSeconds - 0.001))
  const stepSeconds = windowSeconds - validOverlap
  const stepSamples = Math.max(1, Math.round(stepSeconds * sampleRate))

  let startSample = 0
  while (startSample < audio.length) {
    const endSample = Math.min(startSample + windowSamples, audio.length)
    const audioData = audio.slice(startSample, endSample)

    slices.push({
      startTime: Number((startSample / sampleRate).toFixed(3)),
      endTime: Number((endSample / sampleRate).toFixed(3)),
      audioData
    })

    if (endSample >= audio.length) {
      break
    }

    startSample += stepSamples
  }

  return slices
}

/**
 * MediaDecoderService
 * Decodes audio/video files directly into 16kHz mono Float32Array in memory using FFmpeg streaming.
 * Zero temporary files are written to disk.
 */
export class MediaDecoderService {
  private ffmpegPath: string

  constructor(customFfmpegPath?: string) {
    this.ffmpegPath = customFfmpegPath || 'ffmpeg'
  }

  public isSupportedMediaFile(fileName: string): boolean {
    return isSupportedMediaFile(fileName)
  }

  public parseDurationFromStderr(stderr: string): number {
    return parseDurationFromStderr(stderr)
  }

  public pcm16ToFloat32(buffer: Buffer): Float32Array {
    return pcm16ToFloat32(buffer)
  }

  public sliceAudioIntoFrames(
    audio: Float32Array,
    windowSeconds = 30,
    overlapSeconds = 0,
    sampleRate = 16000
  ): AudioSlice[] {
    return sliceAudioIntoFrames(audio, windowSeconds, overlapSeconds, sampleRate)
  }

  /**
   * Decodes a media file into 16kHz mono Float32Array samples in RAM using FFmpeg stdout pipe.
   *
   * @param filePath Path to the media file.
   * @param onProgress Optional callback emitting progress percentage and processed seconds.
   * @returns Promise resolving to the decoded Float32Array audio and duration in seconds.
   */
  public decodeToMemory(
    filePath: string,
    onProgress?: (percent: number, processedSeconds: number) => void
  ): Promise<{ audio: Float32Array; duration: number }> {
    return new Promise((resolve, reject) => {
      const args = [
        '-v',
        'error',
        '-stats',
        '-i',
        filePath,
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
      ]

      const child = spawn(this.ffmpegPath, args)
      const stdoutChunks: Buffer[] = []
      let accumulatedStderr = ''
      let totalDuration = 0

      child.stdout.on('data', (chunk: Buffer) => {
        stdoutChunks.push(chunk)
      })

      child.stderr.on('data', (data: Buffer | string) => {
        const text = data.toString()
        accumulatedStderr += text

        if (totalDuration === 0) {
          const parsedDur = parseDurationFromStderr(accumulatedStderr)
          if (parsedDur > 0) {
            totalDuration = parsedDur
          }
        }

        const timeMatch = text.match(/time=(\d{2}):(\d{2}):(\d{2}(?:\.\d+)?)/)
        if (timeMatch) {
          const hours = parseInt(timeMatch[1], 10)
          const minutes = parseInt(timeMatch[2], 10)
          const seconds = parseFloat(timeMatch[3])
          const currentSec = hours * 3600 + minutes * 60 + seconds

          const percent =
            totalDuration > 0 ? Math.min(100, Math.round((currentSec / totalDuration) * 100)) : 0

          if (onProgress) {
            onProgress(percent, Number(currentSec.toFixed(2)))
          }
        }
      })

      child.on('error', (err: Error) => {
        reject(new Error(`Failed to start FFmpeg process: ${err.message}`))
      })

      child.on('close', (code: number | null) => {
        if (code !== 0) {
          return reject(new Error(`FFmpeg exited with code ${code}: ${accumulatedStderr}`))
        }

        const fullBuffer = Buffer.concat(stdoutChunks)
        const audio = pcm16ToFloat32(fullBuffer)
        const finalDuration = totalDuration > 0 ? totalDuration : audio.length / 16000

        if (onProgress) {
          onProgress(100, Number(finalDuration.toFixed(2)))
        }

        resolve({
          audio,
          duration: Number(finalDuration.toFixed(2))
        })
      })
    })
  }
}
