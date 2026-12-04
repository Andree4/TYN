import React, { useEffect, useRef, useCallback } from 'react';
import { Users, Trash2, Mic, Square, ArrowLeft, MessageSquare } from 'lucide-react';
import { WaveformMeter, Button, StatusPill, Card, ProcessSelector } from '../../../../platform/renderer/components/ui/index';
import { useTranscriptorStore } from '../store/useTranscriptorStore';
import { useAudioStore } from '../store/useAudioStore';

export interface DualMeetingViewProps {
  onBackToHub?: () => void;
}

export const DualMeetingView: React.FC<DualMeetingViewProps> = ({ onBackToHub }) => {
  const {
    segments,
    partialSegment,
    isActive,
    startTranscription,
    stopTranscription,
    clearSegments,
    initTranscriptorListeners
  } = useTranscriptorStore();

  const {
    micLevel,
    systemLevel,
    initAudioListeners,
    processes,
    selectedPid,
    setSelectedPid,
    fetchProcesses,
    isLoadingProcesses
  } = useAudioStore();

  const conversationEndRef = useRef<HTMLDivElement>(null);

  // Subscribe to listeners on mount, unsubscribe on unmount
  useEffect(() => {
    const unsubTranscriptor = initTranscriptorListeners();
    const unsubAudio = initAudioListeners();

    return () => {
      if (typeof unsubTranscriptor === 'function') {
        unsubTranscriptor();
      }
      if (typeof unsubAudio === 'function') {
        unsubAudio();
      }
    };
  }, [initTranscriptorListeners, initAudioListeners]);

  // Auto-scroll to bottom when new segments or partial speech arrive
  useEffect(() => {
    if (typeof conversationEndRef.current?.scrollIntoView === 'function') {
      conversationEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [segments, partialSegment]);

  const handleToggleRecording = useCallback(async () => {
    if (isActive) {
      await stopTranscription();
    } else {
      await startTranscription();
    }
  }, [isActive, startTranscription, stopTranscription]);

  const formatTime = (ts: number): string => {
    if (!ts) return '';
    const date = new Date(ts);
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  };

  const hasPartialText = Boolean(partialSegment?.text && partialSegment.text.trim().length > 0);

  return (
    <div className="flex flex-col h-full bg-[#0B0F0E] text-[#E2E8F0] select-none">
      {/* 1. Telemetry Header */}
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-4 border-b border-[#1F2C28] bg-[#0E1412] shrink-0">
        <div className="flex items-center gap-3">
          {onBackToHub && (
            <Button
              variant="ghost"
              size="sm"
              onClick={onBackToHub}
              icon={<ArrowLeft className="w-4 h-4" />}
              aria-label="Volver"
            >
              Volver
            </Button>
          )}
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-lg bg-[#19221F] border border-[#2D3E39] text-[#34D399] shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-base font-semibold text-[#E2E8F0]">
                  Grabador de Reuniones (Pista Dual)
                </h1>
                <StatusPill
                  variant={isActive ? 'online' : 'ready'}
                  label={isActive ? 'GRABANDO' : 'LISTO'}
                />
              </div>
              <p className="text-xs text-[#889993] mt-0.5">
                Separación física de canales: Micrófono local (Tú) y Audio del sistema / Loopback (Interlocutor)
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {segments.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={clearSegments}
              icon={<Trash2 className="w-4 h-4" />}
            >
              Limpiar
            </Button>
          )}
          <Button
            variant={isActive ? 'destructive' : 'primary'}
            size="sm"
            onClick={handleToggleRecording}
            icon={isActive ? <Square className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          >
            {isActive ? 'Detener Grabación' : 'Iniciar Grabación'}
          </Button>
        </div>
      </header>

      {/* 2. Dual Waveform Panel */}
      <div className="px-5 py-3 bg-[#0B0F0E] border-b border-[#1F2C28] flex flex-wrap items-center justify-between gap-4 shrink-0">
        <div className="flex flex-wrap items-center gap-6">
          <WaveformMeter
            level={micLevel}
            label="MICRÓFONO LOCAL (TÚ)"
            barCount={16}
            isActive={isActive}
          />
          <div className="h-6 w-px bg-[#1F2C28] hidden sm:block" />
          <WaveformMeter
            level={systemLevel}
            label="INTERLOCUTOR (WASAPI LOOPBACK)"
            barCount={16}
            isActive={isActive}
          />
        </div>

        <div className="flex items-center gap-3">
          <ProcessSelector
            processes={processes}
            selectedPid={selectedPid}
            onSelect={(p) => setSelectedPid(p.pid)}
            onRefresh={fetchProcesses}
            isLoading={isLoadingProcesses}
            disabled={isActive}
            label="Fuente Altavoz:"
          />
        </div>
      </div>

      {/* 3. Conversation Flow */}
      <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-4">
        {segments.length === 0 && !hasPartialText && (
          <div className="h-full min-h-[320px] flex flex-col items-center justify-center text-center p-8 select-none">
            <div className="w-12 h-12 rounded-full bg-[#131A18] border border-[#1F2C28] flex items-center justify-center text-[#566560] mb-3">
              <MessageSquare className="w-6 h-6" />
            </div>
            <p className="text-sm font-medium text-[#889993]">
              No hay transcripciones registradas
            </p>
            <p className="text-xs text-[#566560] mt-1 max-w-sm">
              Inicie la grabación para capturar y separar en tiempo real las pistas de audio locales y remotas.
            </p>
          </div>
        )}

        {segments.map((seg) => {
          const isUser = seg.speaker === 'TÚ';

          return (
            <div
              key={seg.id}
              className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
            >
              <Card
                level={isUser ? 2 : 1}
                className={`max-w-[85%] md:max-w-[75%] p-4 shadow-sm ${
                  isUser
                    ? 'border-l-2 border-l-[#34D399]'
                    : 'border-l-2 border-l-[#566560]'
                }`}
              >
                <div className="flex items-center justify-between gap-4 mb-1.5">
                  <span
                    className={`text-xs font-mono font-bold tracking-wide ${
                      isUser ? 'text-[#34D399]' : 'text-[#889993]'
                    }`}
                  >
                    {seg.speaker}
                  </span>
                  <span className="text-[11px] font-mono text-[#566560]">
                    {formatTime(seg.timestamp)}
                  </span>
                </div>
                <p className="text-sm text-[#E2E8F0] leading-relaxed break-words whitespace-pre-wrap select-text">
                  {seg.text}
                </p>
                {seg.translatedText && (
                  <div className="mt-2.5 pt-2 border-t border-[#2D3E39]/60">
                    <p className="text-xs md:text-sm text-[#34D399] italic leading-relaxed break-words whitespace-pre-wrap select-text">
                      {seg.translatedText}
                    </p>
                  </div>
                )}
              </Card>
            </div>
          );
        })}

        {/* Live partial segment card */}
        {hasPartialText && partialSegment && (
          <div
            className={`flex ${
              partialSegment.speaker === 'TÚ' ? 'justify-end' : 'justify-start'
            }`}
          >
            <div
              className={`max-w-[85%] md:max-w-[75%] p-4 rounded-lg border border-dashed border-[#34D399]/40 bg-[#131A18]/80 shadow-sm transition-all`}
            >
              <div className="flex items-center justify-between gap-4 mb-1.5">
                <span
                  className={`text-xs font-mono font-bold tracking-wide ${
                    partialSegment.speaker === 'TÚ' ? 'text-[#34D399]' : 'text-[#889993]'
                  }`}
                >
                  {partialSegment.speaker}
                </span>
                <div className="inline-flex items-center gap-1.5 text-[11px] font-mono text-[#34D399]/80">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#34D399] animate-pulse" />
                  <span>Transcribiendo en vivo...</span>
                </div>
              </div>
              <p className="text-sm text-[#E2E8F0]/90 leading-relaxed break-words whitespace-pre-wrap select-text">
                {partialSegment.text}
                <span className="inline-block w-1.5 h-3.5 bg-[#34D399] animate-pulse ml-1 align-middle" />
              </p>
            </div>
          </div>
        )}

        <div ref={conversationEndRef} />
      </div>
    </div>
  );
};

export default DualMeetingView;
