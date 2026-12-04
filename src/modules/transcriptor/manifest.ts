import { ToolManifest } from "../../platform/contracts/tool";

export const transcriptorManifest: ToolManifest = {
  id: "transcriptor",
  name: "AI Transcriptor",
  description:
    "Subtítulos, registro en columnas y archivos con reconocimiento y traducción locales.",
  icon: "Mic",
  status: "beta",
  badge: "GPU local",
  footer: "Componentes desde la app",
  category: "audio",
  modes: [
    {
      id: "ghost",
      name: "Subtítulos Fantasma",
      badge: "Overlay",
      description: "Overlay transparente click-through sin bordes",
      isDefault: true,
    },
    {
      id: "persistent",
      name: "Registro en columnas",
      badge: "Original + traducción",
      description: "Texto acumulativo, filas alineadas y guardado configurable",
    },
    {
      id: "batch_files",
      name: "Por Lotes",
      badge: "Archivos",
      description:
        "Arrastra audios o videos para transcripción acelerada offline",
    },
    {
      id: "history",
      name: "Historial",
      badge: "Búsqueda",
      description: "Buscar, leer, eliminar y exportar sesiones locales",
    },
  ],
  commands: [],
};

export default transcriptorManifest;
