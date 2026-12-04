import React from "react";

export interface HeroProps {
  title?: string;
  subtitle?: string;
}

export const Hero: React.FC<HeroProps> = ({
  title = "Herramientas que necesitas para trabajar más rápido",
  subtitle = "Procesamiento local, privado y de ultra-baja latencia sin suscripciones en la nube.",
}) => {
  return (
    <div className="flex flex-col items-center text-center max-w-2xl mx-auto pt-6 pb-2 px-4 select-none">
      <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#E2E8F0]">
        {title}
      </h1>
      <p className="mt-2 text-sm text-[#889993] max-w-lg leading-relaxed">
        {subtitle}
      </p>
    </div>
  );
};

export default Hero;
