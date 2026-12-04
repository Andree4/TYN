import { describe, it, expect } from 'vitest';
import { exportToVtt, exportSegments } from '../src/modules/transcriptor/main/database/format-exporters';
import type { StoredSegment } from '../src/modules/transcriptor/shared/database.types';

describe('Phase 6 - Task 1: WebVTT (.vtt) Subtitle Exporter', () => {
  const sampleSegments: StoredSegment[] = [
    {
      id: 'seg-1',
      sessionId: 'sess-test',
      speaker: 'TÚ',
      startTime: 1.5,
      endTime: 4.8,
      originalText: 'Hola mundo, probando subtítulos.',
      translatedText: 'Hello world, testing subtitles.',
      confidence: 0.95,
      createdAt: 1700000001000
    },
    {
      id: 'seg-2',
      sessionId: 'sess-test',
      speaker: 'INTERLOCUTOR',
      startTime: 5.0,
      endTime: 8.25,
      originalText: 'Respuesta clara y precisa.',
      translatedText: null,
      confidence: 0.92,
      createdAt: 1700000005000
    },
    {
      id: 'seg-3',
      sessionId: 'sess-test',
      speaker: 'TÚ',
      startTime: 3661.12,
      endTime: 3665.5,
      originalText: 'Transcripción a la hora cumplida.',
      translatedText: 'Transcription at the hour mark.',
      confidence: 0.98,
      createdAt: 1700003661000
    }
  ];

  describe('exportToVtt', () => {
    it('returns standard "WEBVTT\\n\\n" header for empty segments array', () => {
      const result = exportToVtt([]);
      expect(result).toBe('WEBVTT\n\n');
    });

    it('returns "WEBVTT\\n\\n" header when segments is null or undefined', () => {
      // @ts-ignore
      expect(exportToVtt(null)).toBe('WEBVTT\n\n');
      // @ts-ignore
      expect(exportToVtt(undefined)).toBe('WEBVTT\n\n');
    });

    it('formats a single segment with dot-separated millisecond timestamps and speaker voice tag', () => {
      const vtt = exportToVtt([sampleSegments[0]]);
      const expected = [
        'WEBVTT',
        '',
        '00:00:01.500 --> 00:00:04.800',
        '<v TÚ>Hola mundo, probando subtítulos.',
        '(Hello world, testing subtitles.)'
      ].join('\n');

      expect(vtt).toBe(expected);
    });

    it('omits translation line when translatedText is null or empty', () => {
      const vtt = exportToVtt([sampleSegments[1]]);
      const expected = [
        'WEBVTT',
        '',
        '00:00:05.000 --> 00:00:08.250',
        '<v INTERLOCUTOR>Respuesta clara y precisa.'
      ].join('\n');

      expect(vtt).toBe(expected);
    });

    it('formats hours correctly with dot millisecond separator', () => {
      const vtt = exportToVtt([sampleSegments[2]]);
      const expected = [
        'WEBVTT',
        '',
        '01:01:01.120 --> 01:01:05.500',
        '<v TÚ>Transcripción a la hora cumplida.',
        '(Transcription at the hour mark.)'
      ].join('\n');

      expect(vtt).toBe(expected);
    });

    it('formats multiple segments joined with double newlines between cue blocks', () => {
      const vtt = exportToVtt(sampleSegments);
      const expected = [
        'WEBVTT',
        '',
        '00:00:01.500 --> 00:00:04.800',
        '<v TÚ>Hola mundo, probando subtítulos.',
        '(Hello world, testing subtitles.)',
        '',
        '00:00:05.000 --> 00:00:08.250',
        '<v INTERLOCUTOR>Respuesta clara y precisa.',
        '',
        '01:01:01.120 --> 01:01:05.500',
        '<v TÚ>Transcripción a la hora cumplida.',
        '(Transcription at the hour mark.)'
      ].join('\n');

      expect(vtt).toBe(expected);
    });

    it('handles segments without speaker gracefully', () => {
      const noSpeakerSegment: StoredSegment = {
        id: 'seg-no-spk',
        sessionId: 'sess-test',
        speaker: '' as any,
        startTime: 0,
        endTime: 2.0,
        originalText: 'Audio sin hablante específico',
        createdAt: 1700000000000
      };

      const vtt = exportToVtt([noSpeakerSegment]);
      const expected = [
        'WEBVTT',
        '',
        '00:00:00.000 --> 00:00:02.000',
        'Audio sin hablante específico'
      ].join('\n');

      expect(vtt).toBe(expected);
    });
  });

  describe('exportSegments dispatcher', () => {
    it('dispatches to exportToVtt when format is "vtt"', () => {
      const result = exportSegments([sampleSegments[0]], 'vtt');
      const expected = [
        'WEBVTT',
        '',
        '00:00:01.500 --> 00:00:04.800',
        '<v TÚ>Hola mundo, probando subtítulos.',
        '(Hello world, testing subtitles.)'
      ].join('\n');

      expect(result).toBe(expected);
    });
  });
});
