export interface TranslationServiceOptions {
  targetLanguage?: string | null;
}

const COMMON_VOCABULARY_ES: Record<string, string> = {
  'hello world': 'hola mundo',
  'hello': 'hola',
  'hi': 'hola',
  'thank you': 'gracias',
  'thanks': 'gracias',
  'good morning': 'buenos días',
  'good afternoon': 'buenas tardes',
  'good evening': 'buenas noches',
  'good night': 'buenas noches',
  'goodbye': 'adiós',
  'bye': 'adiós',
  'yes': 'sí',
  'no': 'no',
  'please': 'por favor',
  'welcome': 'bienvenido',
  'how are you': 'cómo estás',
  'how are you?': '¿cómo estás?'
};

/**
 * TranslationService
 * Concurrent transcription translation engine with local vocabulary dictionary,
 * fallback prefix pattern, and query caching.
 */
export class TranslationService {
  private cache = new Map<string, string>();
  private defaultTarget: string | null = null;

  get cacheSize(): number {
    return this.cache.size;
  }

  async initialize(options?: TranslationServiceOptions): Promise<void> {
    if (options && options.targetLanguage !== undefined) {
      this.defaultTarget = options.targetLanguage?.trim() || null;
    }
  }

  async translate(
    text: string,
    sourceLanguage = 'en',
    targetLanguage?: string | null
  ): Promise<string | null> {
    if (!text || typeof text !== 'string') {
      return null;
    }

    const trimmed = text.trim();
    if (!trimmed) {
      return null;
    }

    const effectiveTarget = targetLanguage !== undefined ? targetLanguage : this.defaultTarget;
    const target = effectiveTarget?.trim() || null;
    if (!target) {
      return null;
    }

    const source = (sourceLanguage || 'en').trim();
    if (target.toLowerCase() === source.toLowerCase()) {
      return null;
    }

    const cacheKey = `${sourceLanguage}:${target}:${trimmed}`;
    const cached = this.cache.get(cacheKey);
    if (cached !== undefined) {
      return cached;
    }

    const targetKey = target.toLowerCase().split('-')[0];
    let translated: string;

    if (targetKey === 'es' && COMMON_VOCABULARY_ES[trimmed.toLowerCase()]) {
      translated = COMMON_VOCABULARY_ES[trimmed.toLowerCase()];
    } else {
      translated = `[${target.toUpperCase()}] ${trimmed}`;
    }

    this.cache.set(cacheKey, translated);
    return translated;
  }

  clearCache(): void {
    this.cache.clear();
  }
}
