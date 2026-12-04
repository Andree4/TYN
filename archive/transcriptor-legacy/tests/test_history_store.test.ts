import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  formatSecondsToTime,
  exportToSrt,
  exportToTxt,
  exportToJson,
  exportSegments
} from '../src/modules/transcriptor/main/database/format-exporters';
import { useHistoryStore } from '../src/modules/transcriptor/renderer/store/useHistoryStore';
import type { StoredSegment, TranscriptionSession } from '../src/modules/transcriptor/shared/database.types';

describe('Phase 5 Task 4: Format Exporters & useHistoryStore', () => {
  const sampleSegments: StoredSegment[] = [
    {
      id: 'seg-1',
      sessionId: 'sess-100',
      speaker: 'TÚ',
      startTime: 1.5,
      endTime: 3.8,
      originalText: 'Hola mundo',
      translatedText: 'Hello world',
      confidence: 0.95,
      createdAt: 1700000001000
    },
    {
      id: 'seg-2',
      sessionId: 'sess-100',
      speaker: 'INTERLOCUTOR',
      startTime: 4.0,
      endTime: 6.25,
      originalText: 'Cómo estás hoy?',
      translatedText: null,
      confidence: 0.91,
      createdAt: 1700000004000
    },
    {
      id: 'seg-3',
      sessionId: 'sess-100',
      speaker: 'TÚ',
      startTime: 3661.12,
      endTime: 3665.5,
      originalText: 'Todo excelente, gracias',
      translatedText: 'Everything great, thanks',
      confidence: 0.98,
      createdAt: 1700003661000
    }
  ];

  const sampleSessions: TranscriptionSession[] = [
    {
      id: 'sess-100',
      mode: 'dual_meeting',
      title: 'Reunión de Planificación',
      createdAt: 1700000000000,
      updatedAt: 1700003700000,
      durationSeconds: 3700,
      sourceLanguage: 'es',
      targetLanguage: 'en',
      engineUsed: 'whisper_vulkan'
    },
    {
      id: 'sess-200',
      mode: 'ghost',
      title: 'Nota Rápida',
      createdAt: 1700010000000,
      updatedAt: 1700010120000,
      durationSeconds: 120,
      sourceLanguage: 'es',
      targetLanguage: null,
      engineUsed: 'sherpa_onnx'
    }
  ];

  // ==========================================
  // 1. FORMAT SECONDS TO TIME
  // ==========================================
  describe('formatSecondsToTime', () => {
    it('formats 0 seconds correctly with dot and comma', () => {
      expect(formatSecondsToTime(0, false)).toBe('00:00:00.000');
      expect(formatSecondsToTime(0, true)).toBe('00:00:00,000');
    });

    it('formats fractional seconds accurately', () => {
      expect(formatSecondsToTime(1.5, true)).toBe('00:00:01,500');
      expect(formatSecondsToTime(1.5, false)).toBe('00:00:01.500');
      expect(formatSecondsToTime(3.8, true)).toBe('00:00:03,800');
      expect(formatSecondsToTime(4.025, true)).toBe('00:00:04,025');
    });

    it('formats minutes and hours with zero-padding', () => {
      // 1 hour, 1 minute, 1 second, 120 ms = 3661.12s
      expect(formatSecondsToTime(3661.12, true)).toBe('01:01:01,120');
      expect(formatSecondsToTime(3661.12, false)).toBe('01:01:01.120');
      // 10 hours, 25 minutes, 30 seconds
      expect(formatSecondsToTime(37530, true)).toBe('10:25:30,000');
    });

    it('handles negative or invalid seconds safely', () => {
      expect(formatSecondsToTime(-5, true)).toBe('00:00:00,000');
      expect(formatSecondsToTime(NaN, true)).toBe('00:00:00,000');
    });
  });

  // ==========================================
  // 2. EXPORT TO SRT
  // ==========================================
  describe('exportToSrt', () => {
    it('returns empty string for empty segments array', () => {
      expect(exportToSrt([])).toBe('');
    });

    it('formats single segment with speaker tag and translatedText in parentheses', () => {
      const srt = exportToSrt([sampleSegments[0]]);
      const expected = [
        '1',
        '00:00:01,500 --> 00:00:03,800',
        '[TÚ] Hola mundo',
        '(Hello world)'
      ].join('\n');
      expect(srt).toBe(expected);
    });

    it('omits parentheses line when translatedText is null or empty', () => {
      const srt = exportToSrt([sampleSegments[1]]);
      const expected = [
        '1',
        '00:00:04,000 --> 00:00:06,250',
        '[INTERLOCUTOR] Cómo estás hoy?'
      ].join('\n');
      expect(srt).toBe(expected);
    });

    it('formats multiple segments with sequential indices and double-newline separation', () => {
      const srt = exportToSrt(sampleSegments);
      const blocks = srt.split('\n\n');
      expect(blocks).toHaveLength(3);

      expect(blocks[0]).toBe(
        '1\n00:00:01,500 --> 00:00:03,800\n[TÚ] Hola mundo\n(Hello world)'
      );
      expect(blocks[1]).toBe(
        '2\n00:00:04,000 --> 00:00:06,250\n[INTERLOCUTOR] Cómo estás hoy?'
      );
      expect(blocks[2]).toBe(
        '3\n01:01:01,120 --> 01:01:05,500\n[TÚ] Todo excelente, gracias\n(Everything great, thanks)'
      );
    });
  });

  // ==========================================
  // 3. EXPORT TO TXT
  // ==========================================
  describe('exportToTxt', () => {
    it('returns empty string for empty segments array', () => {
      expect(exportToTxt([])).toBe('');
    });

    it('formats clean conversational lines with [HH:MM:SS] SPEAKER: Text | Translation', () => {
      const txt = exportToTxt([sampleSegments[0]]);
      expect(txt).toBe('[00:00:01] TÚ: Hola mundo | Hello world');
    });

    it('formats without pipe when translation is absent', () => {
      const txt = exportToTxt([sampleSegments[1]]);
      expect(txt).toBe('[00:00:04] INTERLOCUTOR: Cómo estás hoy?');
    });

    it('formats multiple segments separated by single newline', () => {
      const txt = exportToTxt(sampleSegments);
      const lines = txt.split('\n');
      expect(lines).toHaveLength(3);
      expect(lines[0]).toBe('[00:00:01] TÚ: Hola mundo | Hello world');
      expect(lines[1]).toBe('[00:00:04] INTERLOCUTOR: Cómo estás hoy?');
      expect(lines[2]).toBe('[01:01:01] TÚ: Todo excelente, gracias | Everything great, thanks');
    });
  });

  // ==========================================
  // 4. EXPORT TO JSON & DISPATCHER
  // ==========================================
  describe('exportToJson & exportSegments', () => {
    it('returns indented JSON string and parses back to identical data', () => {
      const jsonStr = exportToJson(sampleSegments);
      expect(jsonStr).toBe(JSON.stringify(sampleSegments, null, 2));
      const parsed = JSON.parse(jsonStr);
      expect(parsed).toEqual(sampleSegments);
    });

    it('exportSegments dispatches properly to srt, txt, and json', () => {
      expect(exportSegments(sampleSegments, 'srt')).toBe(exportToSrt(sampleSegments));
      expect(exportSegments(sampleSegments, 'txt')).toBe(exportToTxt(sampleSegments));
      expect(exportSegments(sampleSegments, 'json')).toBe(exportToJson(sampleSegments));
    });

    it('throws error on unsupported export format', () => {
      // @ts-ignore
      expect(() => exportSegments(sampleSegments, 'docx')).toThrow('Unsupported export format');
    });
  });

  // ==========================================
  // 5. USE HISTORY STORE
  // ==========================================
  describe('useHistoryStore', () => {
    beforeEach(() => {
      vi.clearAllMocks();
      // Reset store to initial state
      useHistoryStore.setState({
        sessions: [],
        activeSessionId: null,
        activeSegments: [],
        searchQuery: '',
        searchResults: [],
        isLoading: false
      });
      // Clear window.tynAPI
      // @ts-ignore
      delete window.tynAPI;
    });

    afterEach(() => {
      // @ts-ignore
      delete window.tynAPI;
    });

    it('initializes with default state', () => {
      const state = useHistoryStore.getState();
      expect(state.sessions).toEqual([]);
      expect(state.activeSessionId).toBeNull();
      expect(state.activeSegments).toEqual([]);
      expect(state.searchQuery).toBe('');
      expect(state.searchResults).toEqual([]);
      expect(state.isLoading).toBe(false);
    });

    describe('loadSessions', () => {
      it('calls window.tynAPI.database.getSessions and updates store', async () => {
        const mockGetSessions = vi.fn().mockResolvedValue(sampleSessions);
        // @ts-ignore
        window.tynAPI = {
          database: {
            getSessions: mockGetSessions
          }
        } as any;

        const promise = useHistoryStore.getState().loadSessions();
        expect(useHistoryStore.getState().isLoading).toBe(true);

        await promise;
        expect(mockGetSessions).toHaveBeenCalledTimes(1);
        expect(useHistoryStore.getState().sessions).toEqual(sampleSessions);
        expect(useHistoryStore.getState().isLoading).toBe(false);
      });

      it('handles API rejection gracefully without throwing', async () => {
        const mockGetSessions = vi.fn().mockRejectedValue(new Error('DB read error'));
        // @ts-ignore
        window.tynAPI = {
          database: {
            getSessions: mockGetSessions
          }
        } as any;

        await useHistoryStore.getState().loadSessions();
        expect(mockGetSessions).toHaveBeenCalledTimes(1);
        expect(useHistoryStore.getState().sessions).toEqual([]);
        expect(useHistoryStore.getState().isLoading).toBe(false);
      });

      it('gracefully handles missing window.tynAPI fallback', async () => {
        expect(window.tynAPI).toBeUndefined();
        await useHistoryStore.getState().loadSessions();
        expect(useHistoryStore.getState().sessions).toEqual([]);
        expect(useHistoryStore.getState().isLoading).toBe(false);
      });
    });

    describe('selectSession', () => {
      it('calls window.tynAPI.database.getSessionSegments and updates activeSegments', async () => {
        const mockGetSegments = vi.fn().mockResolvedValue(sampleSegments);
        // @ts-ignore
        window.tynAPI = {
          database: {
            getSessionSegments: mockGetSegments
          }
        } as any;

        await useHistoryStore.getState().selectSession('sess-100');

        expect(mockGetSegments).toHaveBeenCalledWith('sess-100');
        expect(useHistoryStore.getState().activeSessionId).toBe('sess-100');
        expect(useHistoryStore.getState().activeSegments).toEqual(sampleSegments);
        expect(useHistoryStore.getState().isLoading).toBe(false);
      });

      it('handles getSessionSegments error gracefully', async () => {
        const mockGetSegments = vi.fn().mockRejectedValue(new Error('Segment read error'));
        // @ts-ignore
        window.tynAPI = {
          database: {
            getSessionSegments: mockGetSegments
          }
        } as any;

        await useHistoryStore.getState().selectSession('sess-100');

        expect(useHistoryStore.getState().activeSessionId).toBe('sess-100');
        expect(useHistoryStore.getState().activeSegments).toEqual([]);
        expect(useHistoryStore.getState().isLoading).toBe(false);
      });

      it('gracefully handles missing window.tynAPI fallback', async () => {
        expect(window.tynAPI).toBeUndefined();
        await useHistoryStore.getState().selectSession('sess-100');
        expect(useHistoryStore.getState().activeSessionId).toBe('sess-100');
        expect(useHistoryStore.getState().activeSegments).toEqual([]);
        expect(useHistoryStore.getState().isLoading).toBe(false);
      });
    });

    describe('deleteSession', () => {
      beforeEach(() => {
        useHistoryStore.setState({
          sessions: sampleSessions,
          activeSessionId: 'sess-100',
          activeSegments: sampleSegments
        });
      });

      it('deletes active session, removes from sessions, and resets active state', async () => {
        const mockDelete = vi.fn().mockResolvedValue(true);
        // @ts-ignore
        window.tynAPI = {
          database: {
            deleteSession: mockDelete
          }
        } as any;

        await useHistoryStore.getState().deleteSession('sess-100');

        expect(mockDelete).toHaveBeenCalledWith('sess-100');
        const state = useHistoryStore.getState();
        expect(state.sessions).toHaveLength(1);
        expect(state.sessions[0].id).toBe('sess-200');
        expect(state.activeSessionId).toBeNull();
        expect(state.activeSegments).toEqual([]);
      });

      it('deletes non-active session without resetting active state', async () => {
        const mockDelete = vi.fn().mockResolvedValue(true);
        // @ts-ignore
        window.tynAPI = {
          database: {
            deleteSession: mockDelete
          }
        } as any;

        await useHistoryStore.getState().deleteSession('sess-200');

        expect(mockDelete).toHaveBeenCalledWith('sess-200');
        const state = useHistoryStore.getState();
        expect(state.sessions).toHaveLength(1);
        expect(state.sessions[0].id).toBe('sess-100');
        expect(state.activeSessionId).toBe('sess-100');
        expect(state.activeSegments).toEqual(sampleSegments);
      });

      it('handles delete failure gracefully', async () => {
        const mockDelete = vi.fn().mockRejectedValue(new Error('Locked DB'));
        // @ts-ignore
        window.tynAPI = {
          database: {
            deleteSession: mockDelete
          }
        } as any;

        await useHistoryStore.getState().deleteSession('sess-100');
        expect(mockDelete).toHaveBeenCalledWith('sess-100');
        // Still removes from state or logs error safely
        expect(useHistoryStore.getState().sessions).toHaveLength(1);
      });

      it('gracefully handles missing window.tynAPI fallback', async () => {
        expect(window.tynAPI).toBeUndefined();
        await useHistoryStore.getState().deleteSession('sess-100');
        expect(useHistoryStore.getState().sessions).toHaveLength(1);
        expect(useHistoryStore.getState().activeSessionId).toBeNull();
      });
    });

    describe('search and clearSearch', () => {
      it('executes search query and updates searchResults', async () => {
        const matchedSegments = [sampleSegments[0]];
        const mockSearch = vi.fn().mockResolvedValue(matchedSegments);
        // @ts-ignore
        window.tynAPI = {
          database: {
            searchSegments: mockSearch
          }
        } as any;

        const promise = useHistoryStore.getState().search('Hola');
        expect(useHistoryStore.getState().isLoading).toBe(true);
        expect(useHistoryStore.getState().searchQuery).toBe('Hola');

        await promise;
        expect(mockSearch).toHaveBeenCalledWith('Hola');
        expect(useHistoryStore.getState().searchResults).toEqual(matchedSegments);
        expect(useHistoryStore.getState().isLoading).toBe(false);
      });

      it('clears search results when query is empty string or only whitespace', async () => {
        const mockSearch = vi.fn();
        // @ts-ignore
        window.tynAPI = {
          database: {
            searchSegments: mockSearch
          }
        } as any;

        useHistoryStore.setState({
          searchQuery: 'something',
          searchResults: [sampleSegments[0]]
        });

        await useHistoryStore.getState().search('   ');

        expect(mockSearch).not.toHaveBeenCalled();
        expect(useHistoryStore.getState().searchQuery).toBe('   ');
        expect(useHistoryStore.getState().searchResults).toEqual([]);
        expect(useHistoryStore.getState().isLoading).toBe(false);
      });

      it('handles search API rejection gracefully', async () => {
        const mockSearch = vi.fn().mockRejectedValue(new Error('FTS syntax error'));
        // @ts-ignore
        window.tynAPI = {
          database: {
            searchSegments: mockSearch
          }
        } as any;

        await useHistoryStore.getState().search('invalid*');
        expect(useHistoryStore.getState().searchResults).toEqual([]);
        expect(useHistoryStore.getState().isLoading).toBe(false);
      });

      it('clearSearch resets searchQuery and searchResults', () => {
        useHistoryStore.setState({
          searchQuery: 'mundo',
          searchResults: [sampleSegments[0]]
        });

        useHistoryStore.getState().clearSearch();

        const state = useHistoryStore.getState();
        expect(state.searchQuery).toBe('');
        expect(state.searchResults).toEqual([]);
      });
    });
  });
});
