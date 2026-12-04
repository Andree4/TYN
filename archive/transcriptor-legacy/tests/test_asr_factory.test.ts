import { describe, it, expect } from 'vitest'
import { ASRProviderFactory } from '../src/modules/transcriptor/main/transcription/providers/asr-factory.service'
import { GroqASRProvider } from '../src/modules/transcriptor/main/transcription/providers/groq-asr.provider'
import { SherpaLocalASRProvider } from '../src/modules/transcriptor/main/transcription/providers/sherpa-local.provider'

describe('ASRProviderFactory', () => {
  it('creates and initializes GroqASRProvider for cloud_api profile when apiKey is provided', async () => {
    const provider = await ASRProviderFactory.createProvider('cloud_api', {
      apiKey: 'gsk_test_api_key'
    })

    expect(provider).toBeInstanceOf(GroqASRProvider)
    expect(provider.providerId).toBe('groq_cloud')
    expect(provider.isReady()).toBe(true)

    await provider.dispose()
  })

  it('falls back to SherpaLocalASRProvider for cloud_api profile if apiKey is missing or empty', async () => {
    const providerNoConfig = await ASRProviderFactory.createProvider('cloud_api')
    expect(providerNoConfig).toBeInstanceOf(SherpaLocalASRProvider)
    expect(providerNoConfig.providerId).toBe('sherpa_onnx')
    expect(providerNoConfig.isReady()).toBe(true)
    await providerNoConfig.dispose()

    const providerEmptyKey = await ASRProviderFactory.createProvider('cloud_api', { apiKey: '   ' })
    expect(providerEmptyKey).toBeInstanceOf(SherpaLocalASRProvider)
    expect(providerEmptyKey.providerId).toBe('sherpa_onnx')
    expect(providerEmptyKey.isReady()).toBe(true)
    await providerEmptyKey.dispose()
  })

  it('creates and initializes SherpaLocalASRProvider for cpu_light profile', async () => {
    const provider = await ASRProviderFactory.createProvider('cpu_light')

    expect(provider).toBeInstanceOf(SherpaLocalASRProvider)
    expect(provider.providerId).toBe('sherpa_onnx')
    expect(provider.isReady()).toBe(true)

    await provider.dispose()
  })

  it('creates and initializes provider for gpu_turbo profile', async () => {
    const provider = await ASRProviderFactory.createProvider('gpu_turbo')

    expect(provider).toBeDefined()
    expect(provider.isReady()).toBe(true)

    await provider.dispose()
  })
})

describe('SherpaLocalASRProvider', () => {
  it('has correct metadata and initial readiness', () => {
    const provider = new SherpaLocalASRProvider()
    expect(provider.name).toBe('Sherpa-ONNX Zipformer (CPU Ultra-Low Latency)')
    expect(provider.providerId).toBe('sherpa_onnx')
    expect(provider.isReady()).toBe(false)
  })

  it('initializes and updates readiness state', async () => {
    const provider = new SherpaLocalASRProvider()
    await provider.initialize()
    expect(provider.isReady()).toBe(true)

    await provider.dispose()
    expect(provider.isReady()).toBe(false)
  })

  it('throws error when transcribe is called without initialization', async () => {
    const provider = new SherpaLocalASRProvider()
    const audio = new Float32Array([0.1, 0.2])

    await expect(provider.transcribe(audio)).rejects.toThrow(
      /SherpaLocalASRProvider/
    )
  })

  it('returns empty transcription immediately for empty audio buffer', async () => {
    const provider = new SherpaLocalASRProvider()
    await provider.initialize()

    const emptyAudio = new Float32Array(0)
    const result = await provider.transcribe(emptyAudio)

    expect(result).toEqual({ text: '', confidence: 1.0 })
    await provider.dispose()
  })

  it('returns expected transcription result in local environment without native binary', async () => {
    const provider = new SherpaLocalASRProvider()
    await provider.initialize()

    const audio = new Float32Array([0.1, 0.2, 0.3])
    const result = await provider.transcribe(audio, { language: 'es' })

    expect(result.text).toBe('')
    expect(result.language).toBe('es')
    expect(result.confidence).toBe(0.95)
    expect(result.durationMs).toBe(25)

    await provider.dispose()
  })
})
