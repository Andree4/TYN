import React from "react";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "destructive";
export type ButtonSize = "sm" | "md" | "lg";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: React.ReactNode;
  iconPosition?: "left" | "right";
  isLoading?: boolean;
}

const variantStyles: Record<ButtonVariant, string> = {
  primary:
    "bg-[#34D399] text-[#0B0F0E] font-medium hover:bg-[#2BB381] active:bg-[#249B6F] border border-transparent shadow-none",
  secondary:
    "bg-[#131A18] text-[#E2E8F0] border border-[#1F2C28] hover:bg-[#19221F] hover:border-[#2D3E39] active:bg-[#101413]",
  ghost:
    "bg-transparent text-[#889993] hover:text-[#E2E8F0] hover:bg-white/[0.04] active:bg-white/[0.06] border border-transparent",
  destructive:
    "bg-[#FB7185]/10 text-[#FB7185] border border-[#FB7185]/30 hover:bg-[#FB7185]/20 active:bg-[#FB7185]/25",
};

const sizeStyles: Record<ButtonSize, string> = {
  sm: "px-2.5 py-1 text-xs gap-1.5 rounded",
  md: "px-3.5 py-1.5 text-xs gap-2 rounded-md",
  lg: "px-4 py-2 text-sm gap-2.5 rounded-lg",
};

export const Button: React.FC<ButtonProps> = ({
  variant = "secondary",
  size = "md",
  icon,
  iconPosition = "left",
  isLoading = false,
  disabled,
  children,
  className = "",
  ...props
}) => {
  const isDisabled = disabled || isLoading;

  return (
    <button
      disabled={isDisabled}
      className={`inline-flex items-center justify-center transition-colors select-none outline-none focus-visible:ring-1 focus-visible:ring-[#34D399] ${
        variantStyles[variant]
      } ${sizeStyles[size]} ${isDisabled ? "opacity-40 cursor-not-allowed pointer-events-none" : "cursor-pointer"} ${className}`}
      {...props}
    >
      {isLoading ? (
        <span className="w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin shrink-0" />
      ) : (
        icon &&
        iconPosition === "left" && <span className="shrink-0">{icon}</span>
      )}
      {children && <span>{children}</span>}
      {!isLoading && icon && iconPosition === "right" && (
        <span className="shrink-0">{icon}</span>
      )}
    </button>
  );
};
