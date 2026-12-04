import Database, {
  type Database as DatabaseType,
  type Statement,
} from "better-sqlite3";
import type {
  TranscriptionSession,
  StoredSegment,
  SearchFilters,
} from "../../shared/database.types";

export class DatabaseService {
  private db: DatabaseType;
  private stmtCache: Map<string, Statement> = new Map();

  // Prepared statements for high-frequency operations
  private stmtInsertSession: Statement;
  private stmtGetSession: Statement;
  private stmtListSessions: Statement;
  private stmtDeleteSession: Statement;
  private stmtUpsertSegment: Statement;
  private stmtUpdateSessionAfterSegment: Statement;
  private stmtUpdateSegmentTranslation: Statement;
  private stmtGetSessionSegments: Statement;
  private saveSegmentTx: (segment: StoredSegment) => void;

  constructor(dbPath: string = ":memory:", options?: Database.Options) {
    // v13 ships a Node-API addon shared by Node and Electron; no ABI-specific copies.
    this.db = new Database(dbPath, options);

    // SQLite WAL and Pragmas
    try {
      this.db.pragma("journal_mode = WAL");
    } catch {
      // In-memory or environments that don't support WAL
    }
    this.db.pragma("foreign_keys = ON");

    // DDL Execution
    this.initSchema();
    const columns = new Set(
      (
        this.db.pragma("table_info(transcript_segments)") as { name: string }[]
      ).map((column) => column.name),
    );
    for (const name of ["language", "target_language", "metadata_json"])
      if (!columns.has(name))
        this.db.exec(
          "ALTER TABLE transcript_segments ADD COLUMN " + name + " TEXT",
        );

    // Prepare common statements
    this.stmtInsertSession = this.db.prepare(`
      INSERT INTO transcription_sessions (
        id, mode, title, created_at, updated_at, duration_seconds, source_language, target_language, engine_used, metadata_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    this.stmtGetSession = this.db.prepare(`
      SELECT * FROM transcription_sessions WHERE id = ?
    `);

    this.stmtListSessions = this.db.prepare(`
      SELECT * FROM transcription_sessions ORDER BY created_at DESC LIMIT ? OFFSET ?
    `);

    this.stmtDeleteSession = this.db.prepare(`
      DELETE FROM transcription_sessions WHERE id = ?
    `);

    this.stmtUpsertSegment = this.db.prepare(`
      INSERT INTO transcript_segments (
        id, session_id, speaker, start_time, end_time, original_text, translated_text, confidence, audio_offset_ms, created_at, language, target_language, metadata_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        session_id = excluded.session_id,
        speaker = excluded.speaker,
        start_time = excluded.start_time,
        end_time = excluded.end_time,
        original_text = excluded.original_text,
        translated_text = excluded.translated_text,
        confidence = excluded.confidence,
        audio_offset_ms = excluded.audio_offset_ms,
        created_at = excluded.created_at,
        language = excluded.language,
        target_language = excluded.target_language,
        metadata_json = excluded.metadata_json
    `);

    this.stmtUpdateSessionAfterSegment = this.db.prepare(`
      UPDATE transcription_sessions
      SET duration_seconds = MAX(duration_seconds, ?),
          updated_at = ?
      WHERE id = ?
    `);

    this.stmtUpdateSegmentTranslation = this.db.prepare(`
      UPDATE transcript_segments
      SET translated_text = ?
      WHERE id = ?
    `);

    this.stmtGetSessionSegments = this.db.prepare(`
      SELECT * FROM transcript_segments WHERE session_id = ? ORDER BY start_time ASC
    `);

    this.saveSegmentTx = this.db.transaction((segment: StoredSegment) => {
      this.stmtUpsertSegment.run(
        segment.id,
        segment.sessionId,
        segment.speaker,
        segment.startTime,
        segment.endTime,
        segment.originalText,
        segment.translatedText ?? null,
        segment.confidence ?? 1.0,
        segment.audioOffsetMs ?? null,
        segment.createdAt,
        segment.language ?? null,
        segment.targetLanguage ?? null,
        segment.metadataJson ?? null,
      );

      const updatedAt = Math.max(segment.createdAt, Date.now());
      this.stmtUpdateSessionAfterSegment.run(
        segment.endTime,
        updatedAt,
        segment.sessionId,
      );
    });
  }

  private initSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS transcription_sessions (
        id TEXT PRIMARY KEY,
        mode TEXT NOT NULL,
        title TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        duration_seconds REAL DEFAULT 0,
        source_language TEXT DEFAULT 'auto',
        target_language TEXT,
        engine_used TEXT NOT NULL,
        metadata_json TEXT
      );

      CREATE TABLE IF NOT EXISTS transcript_segments (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL REFERENCES transcription_sessions(id) ON DELETE CASCADE,
        speaker TEXT NOT NULL DEFAULT 'SYSTEM',
        start_time REAL NOT NULL,
        end_time REAL NOT NULL,
        original_text TEXT NOT NULL,
        translated_text TEXT,
        confidence REAL DEFAULT 1.0,
        audio_offset_ms INTEGER,
        created_at INTEGER NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_segments_session ON transcript_segments(session_id);

      CREATE VIRTUAL TABLE IF NOT EXISTS transcript_segments_fts USING fts5(
        segment_id UNINDEXED,
        session_id UNINDEXED,
        original_text,
        translated_text,
        tokenize='unicode61 remove_diacritics 2'
      );

      CREATE TRIGGER IF NOT EXISTS trg_segments_ai AFTER INSERT ON transcript_segments BEGIN
        INSERT INTO transcript_segments_fts(segment_id, session_id, original_text, translated_text)
        VALUES (new.id, new.session_id, new.original_text, new.translated_text);
      END;

      CREATE TRIGGER IF NOT EXISTS trg_segments_ad AFTER DELETE ON transcript_segments BEGIN
        DELETE FROM transcript_segments_fts WHERE segment_id = old.id;
      END;

      CREATE TRIGGER IF NOT EXISTS trg_segments_au AFTER UPDATE ON transcript_segments BEGIN
        DELETE FROM transcript_segments_fts WHERE segment_id = old.id;
        INSERT INTO transcript_segments_fts(segment_id, session_id, original_text, translated_text)
        VALUES (new.id, new.session_id, new.original_text, new.translated_text);
      END;
    `);
  }

  private getCachedStatement(sql: string): Statement {
    let stmt = this.stmtCache.get(sql);
    if (!stmt) {
      stmt = this.db.prepare(sql);
      this.stmtCache.set(sql, stmt);
    }
    return stmt;
  }

  private mapSessionRow(row: any): TranscriptionSession {
    return {
      id: row.id,
      mode: row.mode,
      title: row.title,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      durationSeconds: row.duration_seconds,
      sourceLanguage: row.source_language,
      targetLanguage: row.target_language,
      engineUsed: row.engine_used,
      metadataJson: row.metadata_json,
    };
  }

  private mapSegmentRow(row: any): StoredSegment {
    return {
      language: row.language ?? undefined,
      targetLanguage: row.target_language,
      metadataJson: row.metadata_json,
      id: row.id,
      sessionId: row.session_id,
      speaker: row.speaker,
      startTime: row.start_time,
      endTime: row.end_time,
      originalText: row.original_text,
      translatedText: row.translated_text,
      confidence: row.confidence,
      audioOffsetMs: row.audio_offset_ms,
      createdAt: row.created_at,
    };
  }

  public isOpen(): boolean {
    return !!this.db && this.db.open;
  }

  public createSession(
    data: Omit<TranscriptionSession, "updatedAt" | "durationSeconds">,
  ): TranscriptionSession {
    const updatedAt = (data as any).updatedAt ?? data.createdAt ?? Date.now();
    const session: TranscriptionSession = {
      id: data.id,
      mode: data.mode,
      title: data.title,
      createdAt: data.createdAt,
      updatedAt,
      durationSeconds: 0,
      sourceLanguage: data.sourceLanguage ?? "auto",
      targetLanguage: data.targetLanguage ?? null,
      engineUsed: data.engineUsed,
      metadataJson: data.metadataJson ?? null,
    };

    this.stmtInsertSession.run(
      session.id,
      session.mode,
      session.title,
      session.createdAt,
      session.updatedAt,
      session.durationSeconds,
      session.sourceLanguage,
      session.targetLanguage,
      session.engineUsed,
      session.metadataJson,
    );

    return session;
  }
  public updateSessionLanguages(
    id: string,
    source: string,
    target: string | null,
    metadata: string,
  ): void {
    this.db
      .prepare(
        "UPDATE transcription_sessions SET source_language = ?, target_language = ?, metadata_json = ?, updated_at = ? WHERE id = ?",
      )
      .run(source, target, metadata, Date.now(), id);
  }

  public getSession(id: string): TranscriptionSession | null {
    const row = this.stmtGetSession.get(id);
    if (!row) {
      return null;
    }
    return this.mapSessionRow(row);
  }

  public listSessions(limit = 50, offset = 0): TranscriptionSession[] {
    const rows = this.stmtListSessions.all(limit, offset) as any[];
    return rows.map((r) => this.mapSessionRow(r));
  }

  public searchSessions(
    query = "",
    limit = 500,
    offset = 0,
    from = 0,
    to = 8640000000000000,
  ): TranscriptionSession[] {
    const text = query.trim();
    const literal = text
      .split(/\s+/u)
      .map((word) => '"' + word.replaceAll('"', '""') + '"*')
      .join(" AND ");
    const title = "%" + text.replace(/[\\%_]/g, (value) => "\\" + value) + "%";
    const search = text
      ? " AND (title LIKE ? ESCAPE '\\' OR id IN (SELECT session_id FROM transcript_segments_fts WHERE transcript_segments_fts MATCH ?))"
      : "";
    const params: (string | number)[] = [from, to];
    if (text) params.push(title, literal);
    params.push(limit, offset);
    const rows = this.getCachedStatement(
      "SELECT * FROM transcription_sessions WHERE created_at >= ? AND created_at < ?" +
        search +
        " ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?",
    ).all(...params) as any[];
    return rows.map((row) => this.mapSessionRow(row));
  }

  public deleteSession(id: string): boolean {
    const info = this.stmtDeleteSession.run(id);
    return info.changes > 0;
  }

  public saveSegment(segment: StoredSegment): void {
    this.saveSegmentTx(segment);
  }

  public updateSegmentTranslation(
    segmentId: string,
    translatedText: string,
  ): void {
    this.stmtUpdateSegmentTranslation.run(translatedText, segmentId);
  }

  public getSessionSegments(sessionId: string): StoredSegment[] {
    const rows = this.stmtGetSessionSegments.all(sessionId) as any[];
    return rows.map((r) => this.mapSegmentRow(r));
  }

  public searchSegments(
    query: string,
    filters?: SearchFilters,
  ): StoredSegment[] {
    if (!query || !query.trim()) {
      return [];
    }

    const trimmedQuery = query.trim();
    const limit = filters?.limit ?? 50;

    let sql = `
      SELECT s.*
      FROM transcript_segments s
      JOIN transcript_segments_fts ON transcript_segments_fts.segment_id = s.id
    `;

    const params: any[] = [];

    if (filters?.mode) {
      sql += ` JOIN transcription_sessions sess ON s.session_id = sess.id`;
    }

    sql += ` WHERE transcript_segments_fts MATCH ?`;
    params.push(trimmedQuery);

    if (filters?.sessionId) {
      sql += ` AND s.session_id = ?`;
      params.push(filters.sessionId);
    }

    if (filters?.speaker) {
      sql += ` AND s.speaker = ?`;
      params.push(filters.speaker);
    }

    if (filters?.mode) {
      sql += ` AND sess.mode = ?`;
      params.push(filters.mode);
    }

    sql += ` ORDER BY transcript_segments_fts.rank LIMIT ?`;
    params.push(limit);

    try {
      const stmt = this.getCachedStatement(sql);
      const rows = stmt.all(...params) as any[];
      return rows.map((row) => this.mapSegmentRow(row));
    } catch {
      return [];
    }
  }

  public close(): void {
    this.stmtCache.clear();
    if (this.db && this.db.open) {
      this.db.close();
    }
  }
}
