import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as path from 'path';
import * as fs from 'fs';
import * as os from 'os';
import { DatabaseService } from '../src/modules/transcriptor/main/database/database.service';
import { StoredSegment, TranscriptionSession, SearchFilters } from '../src/modules/transcriptor/shared/database.types';

describe('DatabaseService (SQLite WAL + FTS5)', () => {
  let dbService: DatabaseService;

  beforeEach(() => {
    dbService = new DatabaseService(':memory:');
  });

  afterEach(() => {
    if (dbService && dbService.isOpen()) {
      dbService.close();
    }
  });

  describe('Initialization and Schema', () => {
    it('should initialize an open database and enable foreign keys', () => {
      expect(dbService.isOpen()).toBe(true);
      const fk = (dbService as any).db.pragma('foreign_keys', { simple: true });
      expect(fk).toBe(1);
    });

    it('should enable WAL mode on disk-based database', () => {
      const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tyn-test-wal-'));
      const tempDbPath = path.join(tempDir, 'test_wal.db');
      try {
        const diskService = new DatabaseService(tempDbPath);
        expect(diskService.isOpen()).toBe(true);
        const journalMode = (diskService as any).db.pragma('journal_mode', { simple: true });
        expect(journalMode).toBe('wal');
        diskService.close();
      } finally {
        fs.rmSync(tempDir, { recursive: true, force: true });
      }
    });

    it('should create required tables, index and FTS5 virtual table with triggers', () => {
      const db = (dbService as any).db;

      // Verify tables
      const tables = db
        .prepare("SELECT name FROM sqlite_master WHERE type='table'")
        .all()
        .map((r: any) => r.name);

      expect(tables).toContain('transcription_sessions');
      expect(tables).toContain('transcript_segments');
      expect(tables).toContain('transcript_segments_fts');

      // Verify index
      const indexes = db
        .prepare("SELECT name FROM sqlite_master WHERE type='index'")
        .all()
        .map((r: any) => r.name);
      expect(indexes).toContain('idx_segments_session');

      // Verify triggers
      const triggers = db
        .prepare("SELECT name FROM sqlite_master WHERE type='trigger'")
        .all()
        .map((r: any) => r.name);

      expect(triggers).toContain('trg_segments_ai');
      expect(triggers).toContain('trg_segments_ad');
      expect(triggers).toContain('trg_segments_au');
    });
  });

  describe('Session Management & Cascade Deletion', () => {
    it('should create, retrieve, and list sessions', () => {
      const now = Date.now();
      const sessionData: Omit<TranscriptionSession, 'updatedAt' | 'durationSeconds'> = {
        id: 'session-123',
        mode: 'dual_meeting',
        title: 'Entrevista de Arquitectura',
        createdAt: now,
        sourceLanguage: 'es',
        targetLanguage: 'en',
        engineUsed: 'whisper_vulkan',
        metadataJson: JSON.stringify({ sampleRate: 16000 })
      };

      const created = dbService.createSession(sessionData);
      expect(created.id).toBe('session-123');
      expect(created.durationSeconds).toBe(0);
      expect(created.updatedAt).toBe(now);

      const retrieved = dbService.getSession('session-123');
      expect(retrieved).not.toBeNull();
      expect(retrieved?.title).toBe('Entrevista de Arquitectura');
      expect(retrieved?.mode).toBe('dual_meeting');
      expect(retrieved?.engineUsed).toBe('whisper_vulkan');
      expect(retrieved?.sourceLanguage).toBe('es');
      expect(retrieved?.targetLanguage).toBe('en');

      const list = dbService.listSessions(10, 0);
      expect(list.length).toBe(1);
      expect(list[0].id).toBe('session-123');
    });

    it('should save segments and update session duration and updatedAt', () => {
      const now = 1700000000000;
      dbService.createSession({
        id: 'session-abc',
        mode: 'persistent',
        title: 'Daily Meeting',
        createdAt: now,
        engineUsed: 'sherpa_onnx'
      });

      const seg1: StoredSegment = {
        id: 'seg-1',
        sessionId: 'session-abc',
        speaker: 'TÚ',
        startTime: 0.0,
        endTime: 4.5,
        originalText: 'Buenos días a todos en el equipo',
        translatedText: 'Good morning everyone on the team',
        confidence: 0.98,
        createdAt: now + 5000
      };

      const seg2: StoredSegment = {
        id: 'seg-2',
        sessionId: 'session-abc',
        speaker: 'INTERLOCUTOR',
        startTime: 4.8,
        endTime: 9.2,
        originalText: 'Comenzamos revisando los entregables de hoy',
        translatedText: 'We begin by reviewing today deliverables',
        confidence: 0.95,
        createdAt: now + 10000
      };

      dbService.saveSegment(seg1);
      dbService.saveSegment(seg2);

      const segments = dbService.getSessionSegments('session-abc');
      expect(segments).toHaveLength(2);
      expect(segments[0].id).toBe('seg-1');
      expect(segments[1].id).toBe('seg-2');

      const updatedSession = dbService.getSession('session-abc');
      expect(updatedSession?.durationSeconds).toBe(9.2);
      expect(updatedSession?.updatedAt).toBeGreaterThanOrEqual(now);
    });

    it('should cascade delete segments and clean up FTS5 when a session is deleted', () => {
      dbService.createSession({
        id: 'session-del',
        mode: 'ghost',
        title: 'To be deleted',
        createdAt: Date.now(),
        engineUsed: 'groq_cloud'
      });

      dbService.saveSegment({
        id: 'seg-del-1',
        sessionId: 'session-del',
        speaker: 'SYSTEM',
        startTime: 0.0,
        endTime: 2.0,
        originalText: 'PalabraClaveUnicaParaBorrar',
        createdAt: Date.now()
      });

      expect(dbService.getSessionSegments('session-del')).toHaveLength(1);
      const searchBefore = dbService.searchSegments('PalabraClaveUnicaParaBorrar');
      expect(searchBefore).toHaveLength(1);

      const deleted = dbService.deleteSession('session-del');
      expect(deleted).toBe(true);

      expect(dbService.getSession('session-del')).toBeNull();
      expect(dbService.getSessionSegments('session-del')).toHaveLength(0);

      // Verify FTS table cleaned up
      const searchAfter = dbService.searchSegments('PalabraClaveUnicaParaBorrar');
      expect(searchAfter).toHaveLength(0);
    });
  });

  describe('FTS5 Full-Text Search and Sub-millisecond Execution', () => {
    beforeEach(() => {
      dbService.createSession({
        id: 'session-search',
        mode: 'dual_meeting',
        title: 'Sesión de Prueba de Búsqueda',
        createdAt: 1000,
        engineUsed: 'whisper_vulkan'
      });

      dbService.saveSegment({
        id: 'seg-fts-1',
        sessionId: 'session-search',
        speaker: 'TÚ',
        startTime: 1.0,
        endTime: 3.5,
        originalText: 'La arquitectura de software distribuida ofrece alta escalabilidad',
        translatedText: 'Distributed software architecture provides high scalability',
        confidence: 0.99,
        createdAt: 2000
      });

      dbService.saveSegment({
        id: 'seg-fts-2',
        sessionId: 'session-search',
        speaker: 'INTERLOCUTOR',
        startTime: 4.0,
        endTime: 6.5,
        originalText: 'El microservicio de transcripción almacena datos en SQLite',
        translatedText: 'The transcription microservice stores data in SQLite',
        confidence: 0.97,
        createdAt: 3000
      });
    });

    it('should find segments by exact word in originalText', () => {
      const results = dbService.searchSegments('arquitectura');
      expect(results).toHaveLength(1);
      expect(results[0].id).toBe('seg-fts-1');
      expect(results[0].originalText).toContain('arquitectura');
    });

    it('should find segments by prefix query (query*)', () => {
      const results = dbService.searchSegments('escalabi*');
      expect(results).toHaveLength(1);
      expect(results[0].id).toBe('seg-fts-1');

      const results2 = dbService.searchSegments('transcrip*');
      expect(results2).toHaveLength(1);
      expect(results2[0].id).toBe('seg-fts-2');
    });

    it('should find segments by translatedText query', () => {
      const results = dbService.searchSegments('scalability');
      expect(results).toHaveLength(1);
      expect(results[0].id).toBe('seg-fts-1');

      const results2 = dbService.searchSegments('microservice');
      expect(results2).toHaveLength(1);
      expect(results2[0].id).toBe('seg-fts-2');
    });

    it('should filter search results by sessionId and speaker', () => {
      const filters: SearchFilters = {
        sessionId: 'session-search',
        speaker: 'TÚ'
      };
      const results = dbService.searchSegments('software', filters);
      expect(results).toHaveLength(1);
      expect(results[0].speaker).toBe('TÚ');

      const noMatchSpeaker = dbService.searchSegments('software', {
        sessionId: 'session-search',
        speaker: 'INTERLOCUTOR'
      });
      expect(noMatchSpeaker).toHaveLength(0);
    });

    it('should execute FTS5 search in sub-millisecond average time', () => {
      // Warm up
      dbService.searchSegments('SQLite');

      const iterations = 50;
      const start = performance.now();
      for (let i = 0; i < iterations; i++) {
        dbService.searchSegments('scalability');
      }
      const totalTimeMs = performance.now() - start;
      const avgTimeMs = totalTimeMs / iterations;

      // Sub-millisecond target: avg time should be under 1ms
      expect(avgTimeMs).toBeLessThan(1.0);
    });
  });

  describe('In-place Translation Update and Trigger Synchronization', () => {
    it('should update segment translation in-place and update FTS5 index', () => {
      dbService.createSession({
        id: 'session-trans',
        mode: 'persistent',
        title: 'Translation Test',
        createdAt: 1000,
        engineUsed: 'whisper_vulkan'
      });

      dbService.saveSegment({
        id: 'seg-trans-1',
        sessionId: 'session-trans',
        speaker: 'TÚ',
        startTime: 0.0,
        endTime: 2.0,
        originalText: 'El cliente solicitó una reunión urgente',
        translatedText: 'The customer requested a meeting',
        createdAt: 1000
      });

      // Verify old translation in FTS
      expect(dbService.searchSegments('customer')).toHaveLength(1);
      expect(dbService.searchSegments('stakeholder')).toHaveLength(0);

      // Update translation in-place
      dbService.updateSegmentTranslation('seg-trans-1', 'The key stakeholder requested an urgent sync');

      // Verify database segment row updated
      const segments = dbService.getSessionSegments('session-trans');
      expect(segments[0].translatedText).toBe('The key stakeholder requested an urgent sync');

      // Verify FTS updated via trigger
      const oldSearch = dbService.searchSegments('customer');
      expect(oldSearch).toHaveLength(0);

      const newSearch = dbService.searchSegments('stakeholder');
      expect(newSearch).toHaveLength(1);
      expect(newSearch[0].id).toBe('seg-trans-1');
    });
  });
});
