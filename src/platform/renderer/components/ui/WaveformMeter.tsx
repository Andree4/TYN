import React from "react";

export interface WaveformMeterProps {
  level: number; // 0.0 to 1.0 (normalized RMS level)
  barCount?: number;
  label?: string;
  isActive?: boolean;
  className?: string;
}

export const WaveformMeter: React.FC<WaveformMeterProps> = ({
  level,
  barCount = 16,
  label = "NIVEL DE AUDIO",
  isActive = true,
  className = "",
}) => {
  const clampedLevel = Math.max(0, Math.min(1, level));
  const activeCount = isActive ? Math.round(clampedLevel * barCount) : 0;

  return (
    <div
      className={`inline-flex items-center gap-2.5 select-none ${className}`}
    >
      {label && (
        <span className="font-mono text-[10px] text-[#566560] tracking-wider shrink-0 uppercase">
          {label}
        </span>
      )}
      <div
        className="flex items-center gap-[3px] h-6 px-1.5 py-1 bg-[#0E1412] border border-[#1F2C28] rounded"
        data-testid="waveform-meter"
        aria-label={`Nivel de audio: ${Math.round(clampedLevel * 100)}%`}
      >
        {Array.from({ length: barCount }).map((_, index) => {
          const isBarActive = index < activeCount;
          // Calculate natural audio visualizer taper heights
          const targetHeight = isBarActive
            ? Math.max(
                4,
                Math.min(
                  18,
                  Math.round(
                    4 + ((index + 1) / barCount) * 12 + (index % 3) * 2,
                  ),
                ),
              )
            : 3;

          return (
            <div
              key={index}
              data-testid={`waveform-bar-${index}`}
              className={`w-[3px] rounded-full transition-all duration-75 ${
                isBarActive ? "bg-[#34D399]" : "bg-[#1F2C28]"
              }`}
              style={{ height: `${targetHeight}px` }}
            />
          );
        })}
      </div>
    </div>
  );
};
