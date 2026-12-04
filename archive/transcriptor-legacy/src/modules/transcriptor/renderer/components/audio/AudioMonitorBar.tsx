import React, { useEffect } from 'react';
import { Mic, Square } from 'lucide-react';
import { useAudioStore } from '../../store/useAudioStore';
import { WaveformMeter, StatusPill, Button, Card } from '../../../../../platform/renderer/components/ui/index';

export interface AudioMonitorBarProps {
  className?: string;
}

export const AudioMonitorBar: React.FC<AudioMonitorBarProps> = ({ className = '' }) => {
  const {
    isCapturing,
    micLevel,
    isSpeaking,
    startCapture,
    stopCapture,
    initAudioListeners
  } = useAudioStore();

  useEffect(() => {
    const cleanup = initAudioListeners();
    return () => {
      if (typeof cleanup === 'function') {
        cleanup();
      }
    };
  }, [initAudioListeners]);

  const handleToggle = async () => {
    if (isCapturing) {
      await stopCapture();
    } else {
      await startCapture();
    }
  };

  const pillVariant = !isCapturing ? 'upcoming' : isSpeaking ? 'online' : 'ready';
  const pillLabel = !isCapturing ? 'DETENIDO' : isSpeaking ? 'HABLANDO' : 'EN ESPERA';

  return (
    <Card
      level={1}
      data-testid="audio-monitor-bar"
      className={`p-3 flex flex-col sm:flex-row items-center justify-between gap-3 ${className}`}
    >
      <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto justify-between sm:justify-start">
        <WaveformMeter
          level={micLevel}
          label="MICRÓFONO EN VIVO"
          barCount={18}
          isActive={isCapturing}
        />
        <StatusPill
          data-testid="audio-status-pill"
          variant={pillVariant}
          label={pillLabel}
        />
      </div>

      <Button
        data-testid="audio-toggle-btn"
        variant={isCapturing ? 'destructive' : 'secondary'}
        size="sm"
        icon={isCapturing ? <Square className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
        onClick={handleToggle}
      >
        {isCapturing ? 'Detener' : 'Iniciar Prueba'}
      </Button>
    </Card>
  );
};

export default AudioMonitorBar;
