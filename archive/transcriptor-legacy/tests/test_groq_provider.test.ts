import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { GroqASRProvider } from '../src/modules/transcriptor/main/transcription/providers/groq-asr.provider'

describe('GroqASRProvider', () => {
  let provider: GroqASRProvider
  const originalFetch = globalThis.fetch

  beforeEach(() => {
    provider = new GroqASRProvider()
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
    vi.restoreAllMocks()
  })

  it('has correct metadata', () => {
    expect(provider.name).toBe('Groq Cloud (Whisper Large-v3 Turbo)')
    expect(provider.providerId).toBe('groq_cloud')
    expect(provider.isReady()).toBe(false)
  })

  it('initializes with API key and updates isReady', async () => {
    await provider.initialize({ apiKey: 'gsk_test_api_key_123' })
    expect(provider.isReady()).toBe(true)
  })

  it('clears apiKey on dispose and isReady becomes false', async () => {
    await provider.initialize({ apiKey: 'gsk_test_api_key_123' })
    expect(provider.isReady()).toBe(true)

    await provider.dispose()
    expect(provider.isReady()).toBe(false)
  })

  it('throws an error if transcribe is called before initializing with valid API key', async () => {
    const audio = new Float32Array([0.1, 0.2, -0.1])
    await expect(provider.transcribe(audio)).rejects.toThrow(
      'GroqASRProvider: API key no configurada o vacía.'
    )
  })

  it('throws an error if apiKey is empty string or only whitespace', async () => {
    await provider.initialize({ apiKey: '   ' })
    expect(provider.isReady()).toBe(false)

    const audio = new Float32Array([0.1, 0.2, -0.1])
    await expect(provider.transcribe(audio)).rejects.toThrow(
      'GroqASRProvider: API key no configurada o vacía.'
    )
  })

  it('returns empty transcription immediately for empty audio buffer without calling fetch', async () => {
    await provider.initialize({ apiKey: 'gsk_test_123' })
    const fetchSpy = vi.fn()
    globalThis.fetch = fetchSpy

    const emptyAudio = new Float32Array(0)
    const result = await provider.transcribe(emptyAudio)

    expect(result).toEqual({ text: '', confidence: 1.0 })
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('sends WAV payload to Groq endpoint and returns parsed transcription', async () => {
    await provider.initialize({ apiKey: 'gsk_valid_key' })

    let capturedUrl = ''
    let capturedOptions: RequestInit | undefined

    globalThis.fetch = vi.fn().mockImplementation(async (url: string, options: RequestInit) => {
      capturedUrl = url
      capturedOptions = options
      return {
        ok: true,
        status: 200,
        json: async () => ({ text: '   Hola mundo desde Groq Whisper   ' })
      } as Response
    })

    const audio = new Float32Array([0.1, -0.2, 0.3, -0.4])
    const result = await provider.transcribe(audio, { language: 'es' })

    expect(capturedUrl).toBe('https://api.groq.com/openai/v1/audio/transcriptions')
    expect(capturedOptions?.method).toBe('POST')

    const headers = capturedOptions?.headers as Record<string, string>
    expect(headers['Authorization']).toBe('Bearer gsk_valid_key')

    const body = capturedOptions?.body as FormData
    expect(body).toBeInstanceOf(FormData)
    expect(body.get('model')).toBe('whisper-large-v3-turbo')
    expect(body.get('response_format')).toBe('json')
    expect(body.get('language')).toBe('es')
    expect(body.get('file')).toBeTruthy()

    expect(result.text).toBe('Hola mundo desde Groq Whisper')
    expect(result.language).toBe('es')
    expect(result.confidence).toBe(0.98)
    expect(typeof result.durationMs).toBe('number')
    expect(result.durationMs).toBeGreaterThanOrEqual(0)
  })

  it('omits language field in FormData if language is "auto" or undefined', async () => {
    await provider.initialize({ apiKey: 'gsk_valid_key' })

    let capturedFormData: FormData | null = null
    globalThis.fetch = vi.fn().mockImplementation(async (_url: string, options: RequestInit) => {
      capturedFormData = options.body as FormData
      return {
        ok: true,
        status: 200,
        json: async () => ({ text: 'Automatic detected speech' })
      } as Response
    })

    const audio = new Float32Array([0.1, 0.2])
    await provider.transcribe(audio, { language: 'auto' })

    expect(capturedFormData).not.toBeNull()
    expect(capturedFormData!.has('language')).toBe(false)
  })

  it('handles rate limits (429) gracefully by throwing descriptive error', async () => {
    await provider.initialize({ apiKey: 'gsk_valid_key' })

    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 429,
      statusText: 'Too Many Requests',
      text: async () => 'Rate limit exceeded: TPM reached'
    } as Response)

    const audio = new Float32Array([0.1, 0.2])
    await expect(provider.transcribe(audio)).rejects.toThrow(
      /429.*Rate limit exceeded/
    )
  })

  it('handles server error (500) gracefully by throwing descriptive error', async () => {
    await provider.initialize({ apiKey: 'gsk_valid_key' })

    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 500,
      statusText: 'Internal Server Error',
      text: async () => 'Groq server error'
    } as Response)

    const audio = new Float32Array([0.1, 0.2])
    await expect(provider.transcribe(audio)).rejects.toThrow(
      /500.*Groq server error/
    )
  })
})
