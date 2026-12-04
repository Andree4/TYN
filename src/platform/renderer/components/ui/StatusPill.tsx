import React from "react";

export type StatusPillVariant =
  "online" | "ready" | "upcoming" | "busy" | "error";

export interface StatusPillProps {
  variant?: StatusPillVariant;
  label: string;
  className?: string;
  showDot?: boolean;
  "data-testid"?: string;
}

const variantStyles: Record<
  StatusPillVariant,
  { container: string; dot: string; text: string }
> = {
  online: {
    container: "bg-[#34D399]/10 border-[#1F2C28]",
    dot: "bg-[#34D399]",
    text: "text-[#34D399]",
  },
  ready: {
    container: "bg-[#181C1B] border-[#1F2C28]",
    dot: "bg-[#34D399]",
    text: "text-[#889993]",
  },
  upcoming: {
    container: "bg-[#181C1B] border-[#1F2C28]",
    dot: "bg-[#566560]",
    text: "text-[#566560]",
  },
  busy: {
    container: "bg-[#F59E0B]/10 border-[#F59E0B]/30",
    dot: "bg-[#F59E0B]",
    text: "text-[#F59E0B]",
  },
  error: {
    container: "bg-[#FB7185]/10 border-[#FB7185]/30",
    dot: "bg-[#FB7185]",
    text: "text-[#FB7185]",
  },
};

export const StatusPill: React.FC<StatusPillProps> = ({
  variant = "ready",
  label,
  className = "",
  showDot = true,
  "data-testid": testId,
}) => {
  const styles = variantStyles[variant];

  return (
    <span
      data-testid={testId}
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[11px] font-mono select-none tracking-tight ${styles.container} ${styles.text} ${className}`}
    >
      {showDot && (
        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${styles.dot}`} />
      )}
      <span>{label}</span>
    </span>
  );
};
