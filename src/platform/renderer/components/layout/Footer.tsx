import React from "react";

export const Footer: React.FC = () => {
  return (
    <footer className="h-9 w-full shrink-0 border-t border-[#1F2C28] bg-[#0B0F0E] px-4 flex items-center justify-between text-xs text-[#56615C] select-none z-10">
      <div className="flex items-center gap-1.5 font-mono text-[11px]">
        <span>↑ ↓ Navegar • ↵ Seleccionar • Ctrl+K Buscar • Esc Limpiar</span>
      </div>
      <div className="flex items-center gap-2 font-mono text-[11px] text-[#9EAAA4]">
        <span className="inline-block w-1.5 h-1.5 rounded-full bg-[#34D399]" />
        <span>TYN v2.0 • Native Engine</span>
      </div>
    </footer>
  );
};

export default Footer;
