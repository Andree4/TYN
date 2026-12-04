import React, { useEffect, useState } from 'react';
import { Search, X, Trash2, Download, Clock, Database, FileText } from 'lucide-react';
import { useHistoryStore } from '../store/useHistoryStore';
import { Button, Card, useToast } from '../../../../platform/renderer/components/ui/index';
import type { ExportFormat, StoredSegment } from '../../shared/database.types';

/**
 * Formats seconds into HH:MM:SS or HH:MM:SS.mmm string.
 */
export function formatSecondsToTime(seconds: number, includeMillis = false): string {
  const validSecs = Math.max(0, isNaN(seconds) ? 0 : seconds);
  const totalMs = Math.round(validSecs * 1000);

  const hours = Math.floor(totalMs / 3600000);
  const minutes = Math.floor((totalMs % 3600000) / 60000);
  const secs = Math.floor((totalMs % 60000) / 1000);
  const millis = totalMs % 1000;

  const hh = String(hours).padStart(2, '0');
  const mm = String(minutes).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');

  if (includeMillis) {
    const mmm = String(millis).padStart(3, '0');
    return `${hh}:${mm}:${ss}.${mmm}`;
  }
  return `${hh}:${mm}:${ss}`;
}

export interface HistoryViewProps {
  autoLoad?: boolean;
}

export const HistoryView: React.FC<HistoryViewProps> = ({ autoLoad = true }) => {
  const {
    sessions,
    activeSessionId,
    activeSegments,
    searchQuery,
    searchResults,
    isLoading,
    loadSessions,
    selectSession,
    deleteSession,
    search,
    clearSearch
  } = useHistoryStore();

  const { toast } = useToast();
  const [isExporting, setIsExporting] = useState<ExportFormat | null>(null);

  useEffect(() => {
    if (autoLoad && sessions.length === 0) {
      loadSessions();
    }
  }, [autoLoad, sessions.length, loadSessions]);

  const activeSession = sessions.find((s) => s.id === activeSessionId);

  const handleExport = async (format: ExportFormat): Promise<void> => {
    if (!activeSessionId) return;
    setIsExporting(format);
    try {
      const content = await window.tynAPI?.database?.exportSession?.(activeSessionId, format);
      if (content !== undefined) {
        if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(content).catch(() => {});
        }
        if (
          typeof window !== 'undefined' &&
          typeof window.URL !== 'undefined' &&
          typeof window.URL.createObjectURL === 'function'
        ) {
          try {
            const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
            const url = window.URL.createObjectURL(blob);

            // In JSDOM unit test runner, skip anchor navigation to prevent jsdom navigation warning
            if (typeof process === 'undefined' || process.env?.NODE_ENV !== 'test') {
              const link = document.createElement('a');
              link.href = url;
              link.download = `sesion-${activeSessionId}.${format}`;
              document.body.appendChild(link);
              link.click();
              document.body.removeChild(link);
              window.URL.revokeObjectURL(url);
            }
          } catch {
            // Ignore download DOM errors in non-standard test environments
          }
        }
        toast.success(`Exportado a .${format.toUpperCase()} con éxito`);
      }
    } catch (err) {
      console.error('Failed to export session:', err);
      toast.error(`Error al exportar sesión como ${format.toUpperCase()}`);
    } finally {
      setIsExporting(null);
    }
  };

  const handleDeleteSession = async (e: React.MouseEvent, sessionId: string): Promise<void> => {
    e.stopPropagation();
    try {
      await deleteSession(sessionId);
      toast.info('Sesión eliminada');
    } catch (err) {
      console.error('Error al eliminar sesión:', err);
      toast.error('No se pudo eliminar la sesión');
    }
  };

  const renderSegmentItem = (seg: StoredSegment): React.ReactNode => {
    const isUser = seg.speaker === 'TÚ';
    const isInterlocutor = seg.speaker === 'INTERLOCUTOR';

    return (
      <Card
        key={seg.id}
        level={isUser ? 2 : 1}
        className={`p-3.5 shadow-sm ${
          isUser
            ? 'border-l-2 border-l-[#34D399]'
            : isInterlocutor
            ? 'border-l-2 border-l-[#60A5FA]'
            : 'border-l-2 border-l-[#A78BFA]'
        }`}
      >
        <div className="flex items-center justify-between gap-4 mb-1.5">
          <span
            className={`text-[10px] font-mono font-bold tracking-wide px-2 py-0.5 rounded border ${
              isUser
                ? 'bg-[#34D399]/10 text-[#34D399] border-[#34D399]/30'
                : isInterlocutor
                ? 'bg-[#60A5FA]/10 text-[#60A5FA] border-[#60A5FA]/30'
                : 'bg-[#A78BFA]/10 text-[#A78BFA] border-[#A78BFA]/30'
            }`}
          >
            {seg.speaker}
          </span>
          <span className="text-[11px] font-mono text-[#566560]">
            {formatSecondsToTime(seg.startTime)}
          </span>
        </div>
        <p className="text-sm text-[#E2E8F0] leading-relaxed break-words whitespace-pre-wrap select-text">
          {seg.originalText}
        </p>
        {seg.translatedText && (
          <div className="mt-2 pt-1.5 border-t border-[#1F2C28]">
            <p className="text-xs text-[#889993] italic leading-relaxed break-words whitespace-pre-wrap select-text">
              {seg.translatedText}
            </p>
          </div>
        )}
      </Card>
    );
  };

  const isSearchActive = searchQuery.trim().length > 0;

  return (
    <div
      data-testid="history-view"
      className="flex h-full w-full bg-[#0B0F0E] text-[#E2E8F0] select-none overflow-hidden"
    >
      {/* LEFT PANE: Sessions List */}
      <aside className="w-80 shrink-0 border-r border-[#1F2C28] bg-[#101413] flex flex-col overflow-hidden">
        {/* Left Header */}
        <div className="p-3.5 border-b border-[#1F2C28] flex items-center justify-between shrink-0 bg-[#0E1412]">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-[#34D399]" />
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#E2E8F0]">
              Sesiones Guardadas
            </h2>
          </div>
          <span className="px-2 py-0.5 text-xs font-mono font-medium rounded bg-[#19221F] text-[#889993] border border-[#1F2C28]">
            {sessions.length}
          </span>
        </div>

        {/* Sessions Scrollable List */}
        <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
          {isLoading && sessions.length === 0 ? (
            <div className="flex flex-col items-center justify-center p-6 text-center text-[#889993] h-48">
              <div className="w-5 h-5 border-2 border-[#34D399] border-t-transparent rounded-full animate-spin mb-2" />
              <span className="text-xs text-[#889993]">Cargando transcripciones...</span>
            </div>
          ) : sessions.length === 0 ? (
            <div className="flex flex-col items-center justify-center p-6 text-center text-[#889993] h-48">
              <Clock className="w-8 h-8 text-[#566560] mb-2" />
              <p className="text-xs font-medium text-[#889993]">
                No hay transcripciones guardadas
              </p>
              <p className="text-[11px] text-[#566560] mt-1">
                Las sesiones de grabación aparecerán aquí automáticamente.
              </p>
            </div>
          ) : (
            sessions.map((session) => {
              const isSelected = session.id === activeSessionId;
              return (
                <div
                  key={session.id}
                  onClick={() => selectSession(session.id)}
                  className={`group relative p-3 rounded-lg border transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-[#19221F] border-[#34D399] shadow-sm'
                      : 'bg-[#131A18] border-[#1F2C28] hover:border-[#2D3E39] hover:bg-[#161E1B]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3
                      className={`text-xs font-semibold leading-snug line-clamp-1 break-all ${
                        isSelected ? 'text-[#34D399]' : 'text-[#E2E8F0]'
                      }`}
                    >
                      {session.title || 'Sesión sin título'}
                    </h3>
                    <button
                      type="button"
                      aria-label="Eliminar sesión"
                      onClick={(e) => handleDeleteSession(e, session.id)}
                      className="opacity-60 group-hover:opacity-100 p-1 text-[#889993] hover:text-[#FB7185] hover:bg-white/[0.04] rounded transition-all shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center gap-2 mt-2 text-[11px] text-[#889993]">
                    <span>{new Date(session.createdAt).toLocaleDateString()}</span>
                    <span>•</span>
                    <span className="font-mono">
                      {formatSecondsToTime(session.durationSeconds)}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 mt-2">
                    <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-[#101413] text-[#889993] border border-[#1F2C28]">
                      {session.mode}
                    </span>
                    <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-[#101413] text-[#34D399] border border-[#2D3E39]">
                      {session.engineUsed}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </aside>

      {/* RIGHT PANE: Details & Search */}
      <section className="flex-1 flex flex-col bg-[#0B0F0E] overflow-hidden">
        {/* Top Toolbar */}
        <div className="p-3.5 border-b border-[#1F2C28] flex items-center justify-between gap-4 bg-[#0E1412] shrink-0">
          {/* Search bar */}
          <div className="relative flex-1 max-w-md flex items-center">
            <Search className="absolute left-3 w-4 h-4 text-[#889993] pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => search(e.target.value)}
              placeholder="Buscar en todas las transcripciones (FTS5)..."
              className="w-full pl-9 pr-9 py-1.5 text-xs bg-[#131A18] border border-[#1F2C28] rounded-md text-[#E2E8F0] placeholder-[#566560] outline-none focus:border-[#34D399] transition-all"
            />
            {isSearchActive && (
              <button
                type="button"
                aria-label="Limpiar búsqueda"
                onClick={clearSearch}
                className="absolute right-2.5 p-0.5 text-[#889993] hover:text-[#E2E8F0] transition-colors rounded"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Right Toolbar Controls: FTS5 Badge + Export Buttons */}
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs font-mono text-[#34D399] bg-[#131A18] px-2 py-1 rounded border border-[#1F2C28]">
              FTS5
            </span>

            {activeSessionId && !isSearchActive && (
              <div className="flex items-center gap-1.5 ml-2 border-l border-[#1F2C28] pl-3">
                <span className="text-[11px] font-mono text-[#889993] mr-1 flex items-center gap-1">
                  <Download className="w-3 h-3" />
                  Exportar:
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  isLoading={isExporting === 'srt'}
                  onClick={() => handleExport('srt')}
                >
                  SRT
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  isLoading={isExporting === 'vtt'}
                  onClick={() => handleExport('vtt')}
                >
                  VTT
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  isLoading={isExporting === 'txt'}
                  onClick={() => handleExport('txt')}
                >
                  TXT
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  isLoading={isExporting === 'json'}
                  onClick={() => handleExport('json')}
                >
                  JSON
                </Button>
              </div>
            )}
          </div>
        </div>

        {/* Main Content Area */}
        <div className="flex-1 flex flex-col overflow-hidden">
          {isSearchActive ? (
            /* SEARCH RESULTS VIEW */
            <div className="flex-1 flex flex-col overflow-hidden">
              <div className="p-3 bg-[#101413] border-b border-[#1F2C28] flex items-center justify-between text-xs text-[#889993] shrink-0">
                <div className="flex items-center gap-2">
                  <Search className="w-3.5 h-3.5 text-[#34D399]" />
                  <span>
                    Resultados FTS5 para &apos;<strong className="text-[#E2E8F0]">{searchQuery}</strong>&apos; ({searchResults.length})
                  </span>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-3">
                {searchResults.length === 0 ? (
                  <div className="flex flex-col items-center justify-center p-12 text-center text-[#889993]">
                    <Search className="w-8 h-8 text-[#566560] mb-2" />
                    <p className="text-xs font-medium text-[#889993]">
                      No se encontraron coincidencias para &quot;{searchQuery}&quot;
                    </p>
                    <p className="text-[11px] text-[#566560] mt-1">
                      Intente buscar con otros términos clave o palabras parciales.
                    </p>
                  </div>
                ) : (
                  searchResults.map((seg) => renderSegmentItem(seg))
                )}
              </div>
            </div>
          ) : activeSession ? (
            /* ACTIVE SESSION VIEW */
            <div className="flex-1 flex flex-col overflow-hidden">
              {/* Session Meta Header */}
              <div className="p-4 border-b border-[#1F2C28] bg-[#101413]/50 flex items-center justify-between shrink-0">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-semibold text-[#E2E8F0]">
                      {activeSession.title || 'Sesión sin título'}
                    </h2>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#19221F] text-[#889993] border border-[#1F2C28]">
                      {activeSession.mode}
                    </span>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#19221F] text-[#34D399] border border-[#2D3E39]">
                      {activeSession.engineUsed}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 text-xs text-[#889993] mt-1">
                    <span>{new Date(activeSession.createdAt).toLocaleDateString()}</span>
                    <span>•</span>
                    <span>Duración: {formatSecondsToTime(activeSession.durationSeconds)}</span>
                  </div>
                </div>
              </div>

              {/* Segments Feed */}
              <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-3">
                {activeSegments.length === 0 ? (
                  <div className="flex flex-col items-center justify-center p-12 text-center text-[#889993]">
                    <FileText className="w-8 h-8 text-[#566560] mb-2" />
                    <p className="text-xs font-medium text-[#889993]">
                      Esta sesión no contiene segmentos de transcripción
                    </p>
                  </div>
                ) : (
                  activeSegments.map((seg) => renderSegmentItem(seg))
                )}
              </div>
            </div>
          ) : (
            /* EMPTY INITIAL STATE */
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-[#889993]">
              <div className="w-12 h-12 rounded-full bg-[#131A18] border border-[#1F2C28] flex items-center justify-center text-[#566560] mb-3">
                <Search className="w-6 h-6" />
              </div>
              <p className="text-sm font-medium text-[#E2E8F0]">
                Selecciona una sesión del historial o busca términos clave con FTS5
              </p>
              <p className="text-xs text-[#566560] mt-1 max-w-sm">
                Búsqueda de texto completo de ultra-baja latencia sobre todas las conversaciones y reuniones guardadas.
              </p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};

export default HistoryView;
