import { HardwareProfile } from '../../../../../shared/types';
import { ASRConfig } from '../../../shared/transcription.types';
import { ASRProvider } from './asr-provider.interface';
import { GroqASRProvider } from './groq-asr.provider';
import { SherpaLocalASRProvider } from './sherpa-local.provider';

export class ASRProviderFactory {
  static async createProvider(
    profile: HardwareProfile,
    config?: Partial<ASRConfig>
  ): Promise<ASRProvider> {
    let provider: ASRProvider;

    if (profile === 'cloud_api') {
      if (config?.apiKey && config.apiKey.trim().length > 0) {
        provider = new GroqASRProvider();
      } else {
        provider = new SherpaLocalASRProvider();
      }
    } else if (profile === 'gpu_turbo') {
      provider = new SherpaLocalASRProvider();
    } else {
      provider = new SherpaLocalASRProvider();
    }

    await provider.initialize(config);
    return provider;
  }
}
