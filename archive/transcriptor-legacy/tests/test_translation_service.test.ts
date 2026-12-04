import { describe, it, expect, beforeEach } from 'vitest';
import { TranslationService } from '../src/modules/transcriptor/main/transcription/translation.service';

describe('TranslationService', () => {
  let service: TranslationService;

  beforeEach(() => {
    service = new TranslationService();
  });

  describe('Initialization', () => {
    it('initializes with default options without error', async () => {
      await expect(service.initialize()).resolves.toBeUndefined();
    });

    it('initializes with targetLanguage option', async () => {
      await service.initialize({ targetLanguage: 'es' });
      const result = await service.translate('hello');
      expect(result).toBe('hola');
    });
  });

  describe('Translation & Vocabulary Dictionary', () => {
    it('translates common vocabulary words (hello -> hola, thank you -> gracias)', async () => {
      expect(await service.translate('hello', 'en', 'es')).toBe('hola');
      expect(await service.translate('hello world', 'en', 'es')).toBe('hola mundo');
      expect(await service.translate('thank you', 'en', 'es')).toBe('gracias');
    });

    it('falls back to deterministic prefix pattern [TARGET] text for phrases not in dictionary', async () => {
      const translated = await service.translate('custom speech segment', 'en', 'es');
      expect(translated).toBe('[ES] custom speech segment');

      const frenchTrans = await service.translate('unknown sentence', 'en', 'fr');
      expect(frenchTrans).toBe('[FR] unknown sentence');
    });

    it('handles uppercase or mixed-case target language code cleanly in prefix pattern', async () => {
      const result = await service.translate('speed test', 'en', 'pt');
      expect(result).toBe('[PT] speed test');
    });
  });

  describe('Caching Mechanism', () => {
    it('translates text and caches identical query strings (returns identical string on repeat)', async () => {
      const first = await service.translate('hello world', 'en', 'es');
      expect(first).toBe('hola mundo');

      // Second identical call
      const second = await service.translate('hello world', 'en', 'es');
      expect(second).toBe('hola mundo');

      // Custom non-dictionary text caching
      const customFirst = await service.translate('unique arbitrary query', 'en', 'es');
      expect(customFirst).toBe('[ES] unique arbitrary query');

      const customSecond = await service.translate('unique arbitrary query', 'en', 'es');
      expect(customSecond).toBe('[ES] unique arbitrary query');

      // Verify cache hit by checking private cache Map
      const cache = (service as unknown as { cache: Map<string, string> }).cache;
      expect(cache.has('en:es:hello world')).toBe(true);
      expect(cache.get('en:es:hello world')).toBe('hola mundo');
      expect(cache.has('en:es:unique arbitrary query')).toBe(true);
    });

    it('clears cache on clearCache()', async () => {
      await service.translate('hello', 'en', 'es');
      await service.translate('thank you', 'en', 'es');

      const cache = (service as unknown as { cache: Map<string, string> }).cache;
      expect(cache.size).toBe(2);

      service.clearCache();
      expect(cache.size).toBe(0);
      expect(cache.has('en:es:hello')).toBe(false);
    });
  });

  describe('Validation & Null Returns', () => {
    it('returns null if trimmed text is empty', async () => {
      expect(await service.translate('', 'en', 'es')).toBeNull();
      expect(await service.translate('   ', 'en', 'es')).toBeNull();
      expect(await service.translate('\t\n', 'en', 'es')).toBeNull();
    });

    it('returns null if target language equals source language (case-insensitive)', async () => {
      expect(await service.translate('hello', 'en', 'en')).toBeNull();
      expect(await service.translate('hello', 'en', 'EN')).toBeNull();
      expect(await service.translate('hello', 'EN', 'en')).toBeNull();
      expect(await service.translate('hola', 'es', 'es')).toBeNull();
      expect(await service.translate('hola', 'ES', 'es')).toBeNull();
    });

    it('returns null if target language is not provided and no defaultTarget is set', async () => {
      expect(await service.translate('hello', 'en', null)).toBeNull();
      expect(await service.translate('hello', 'en', undefined)).toBeNull();
      expect(await service.translate('hello', 'en', '')).toBeNull();
      expect(await service.translate('hello', 'en', '   ')).toBeNull();
    });
  });

  describe('Default Target & Target Language Override', () => {
    it('uses defaultTarget when targetLanguage argument is not provided to translate()', async () => {
      await service.initialize({ targetLanguage: 'es' });
      const result = await service.translate('hello');
      expect(result).toBe('hola');
    });

    it('custom target language passed to translate() overrides defaultTarget', async () => {
      await service.initialize({ targetLanguage: 'es' });

      // Override with 'fr'
      const overrideFr = await service.translate('hello world', 'en', 'fr');
      expect(overrideFr).toBe('[FR] hello world');

      // Override with 'de'
      const overrideDe = await service.translate('hello world', 'en', 'de');
      expect(overrideDe).toBe('[DE] hello world');

      // Override with same language as source -> returns null
      const overrideSame = await service.translate('hello', 'en', 'en');
      expect(overrideSame).toBeNull();

      // Calling without target still uses defaultTarget 'es'
      const backToDefault = await service.translate('hello');
      expect(backToDefault).toBe('hola');
    });
  });
});
