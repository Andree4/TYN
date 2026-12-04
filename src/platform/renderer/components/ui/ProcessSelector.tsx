import React from "react";
import { RefreshCw, Monitor } from "lucide-react";

export interface AudioProcess {
  pid: number;
  displayName: string;
  icon?: string;
}

export interface ProcessSelectorProps {
  processes: AudioProcess[];
  selectedPid: number;
  onSelect: (process: AudioProcess) => void;
  onRefresh?: () => void;
  isLoading?: boolean;
  label?: string;
  disabled?: boolean;
  className?: string;
}

export const ProcessSelector: React.FC<ProcessSelectorProps> = ({
  processes,
  selectedPid,
  onSelect,
  onRefresh,
  isLoading = false,
  label = "Escuchar:",
  disabled = false,
  className = "",
}) => {
  const handleChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const pid = parseInt(e.target.value, 10);
    const proc = processes.find((p) => p.pid === pid) || {
      pid,
      displayName: "Desconocido",
    };
    onSelect(proc);
  };

  return (
    <div className={`inline-flex items-center gap-2 select-none ${className}`}>
      {label && (
        <label className="text-xs font-medium text-[#889993] shrink-0">
          {label}
        </label>
      )}
      <div className="relative inline-flex items-center">
        <Monitor className="w-3.5 h-3.5 text-[#566560] absolute left-2.5 pointer-events-none" />
        <select
          value={selectedPid}
          onChange={handleChange}
          disabled={disabled || isLoading}
          className="bg-[#0E1412] border border-[#1F2C28] text-[#E2E8F0] text-xs pl-8 pr-7 py-1.5 rounded-md outline-none focus:border-[#34D399] transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed min-w-[200px]"
        >
          {processes.length === 0 ? (
            <option value={0}>
              {isLoading
                ? "Escaneando aplicaciones..."
                : "Sin procesos detectados"}
            </option>
          ) : (
            processes.map((p) => (
              <option key={p.pid} value={p.pid}>
                {p.displayName} {p.pid > 0 ? `(PID: ${p.pid})` : ""}
              </option>
            ))
          )}
        </select>
      </div>

      {onRefresh && (
        <button
          type="button"
          onClick={onRefresh}
          disabled={isLoading || disabled}
          title="Actualizar lista de aplicaciones activas"
          className="p-1.5 text-[#889993] hover:text-[#E2E8F0] hover:bg-white/[0.04] border border-[#1F2C28] rounded-md transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed outline-none focus-visible:ring-1 focus-visible:ring-[#34D399]"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${isLoading ? "animate-spin text-[#34D399]" : ""}`}
          />
        </button>
      )}
    </div>
  );
};
