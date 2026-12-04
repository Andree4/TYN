import React, { useRef, useEffect } from "react";
import { Search, X } from "lucide-react";

export interface OmnibarProps {
  value: string;
  onChange: (val: string) => void;
  onClear?: () => void;
  placeholder?: string;
}

export const Omnibar: React.FC<OmnibarProps> = ({
  value,
  onChange,
  onClear,
  placeholder = "Buscar herramienta o comando...",
}) => {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleClear = (): void => {
    if (onClear) {
      onClear();
    } else {
      onChange("");
    }
    inputRef.current?.focus();
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent): void => {
      // Ctrl+K or Cmd+K
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        inputRef.current?.focus();
      } else if (e.key === "Escape") {
        if (document.activeElement === inputRef.current || value) {
          e.preventDefault();
          if (onClear) {
            onClear();
          } else {
            onChange("");
          }
          inputRef.current?.blur();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onChange, onClear, value]);

  return (
    <div className="relative w-full">
      <div className="group flex items-center w-full h-12 px-4 rounded-xl bg-[#131A18] border border-[rgba(255,255,255,0.08)] hover:border-[rgba(255,255,255,0.16)] focus-within:!border-[#34D399] focus-within:ring-1 focus-within:ring-[#34D399] transition-all shadow-lg shadow-black/20">
        <Search className="w-5 h-5 text-[#9EAAA4] group-focus-within:text-[#34D399] transition-colors shrink-0 mr-3" />

        <input
          ref={inputRef}
          type="text"
          data-testid="omnibar-input"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="flex-1 bg-transparent text-sm text-[#FFFFFF] placeholder-[#56615C] outline-none border-none font-sans"
        />

        {value ? (
          <button
            type="button"
            aria-label="Limpiar búsqueda"
            onClick={handleClear}
            className="flex items-center justify-center h-6 w-6 rounded-md text-[#9EAAA4] hover:text-white hover:bg-[#1E2925] transition-colors cursor-pointer mr-2"
          >
            <X className="w-4 h-4" />
          </button>
        ) : null}

        <kbd className="hidden sm:inline-flex items-center px-2 py-0.5 text-[11px] font-mono font-medium text-[#9EAAA4] bg-[#19221F] border border-[rgba(255,255,255,0.06)] rounded shadow-inner select-none shrink-0">
          Ctrl+K
        </kbd>
      </div>
    </div>
  );
};

export default Omnibar;
