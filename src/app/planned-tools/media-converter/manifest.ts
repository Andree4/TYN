import { ToolManifest } from "../../../platform/contracts/tool";

export const mediaConverterManifest: ToolManifest = {
  id: "media-converter",
  name: "Media Converter",
  description:
    "Conversión rápida de formatos de audio y video con aceleración por hardware (NVENC/VAAPI).",
  icon: "Film",
  status: "coming_soon",
  badge: "FFmpeg",
  footer: "Aceleración por HW",
  category: "media",
};

export default mediaConverterManifest;
