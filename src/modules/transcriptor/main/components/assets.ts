import { join } from "node:path";
import type { ComponentDefinition } from "../../../../platform/main/components/component-manager";
import { translationAssets } from "./translation-assets";
import { lightTranslationFiles } from "./translation-light";
import { compactTranslationFiles } from "./translation-compact";
export function components(seedRoot: string): ComponentDefinition[] {
  return [
    {
      id: "translation-advanced",
      name: "TranslateGemma 4B · GPU avanzada",
      license: "Gemma Terms of Use · Google · conversión GGUF mradermacher",
      files: [
        {
          path: "translation-advanced/translategemma.gguf",
          url: "https://huggingface.co/mradermacher/translategemma-4b-it-GGUF/resolve/d37868f759d2f817a43d28dd80cf9f982ffa62fd/translategemma-4b-it.Q4_K_M.gguf",
          bytes: 2489909760,
          sha256:
            "81200d03e843d2ec1ece6eeafe7d13cb6e5211e1fcd336ade55790b683a08330",
        },
      ],
    },
    {
      id: "translation-light",
      name: "Traducción ligera GPU · FP16",
      license: "Apache-2.0 · OPUS-MT",
      files: [
        ...translationAssets.flatMap((a) =>
          a.files
            .filter((f) => !f.path.includes("/onnx/"))
            .map((f) => ({
              ...f,
              path: f.path.replace("translation/", "translation-light/"),
            })),
        ),
        ...lightTranslationFiles.map((f) => ({
          ...f,
          path: f.path.replace("translation/", "translation-light/"),
        })),
      ],
    },
    {
      id: "asr",
      name: "Nemotron 3.5 · reconocimiento GPU",
      license: "NVIDIA Open Model License",
      files: [
        {
          path: "asr/nemotron.gguf",
          bytes: 742090464,
          sha256:
            "3fc991d3badad7277c11030a7519832cddaf2057aafed6d4b25147e953a070b1",
          url: "https://huggingface.co/nvidia/nemotron-3.5-asr-streaming-0.6b/resolve/ea30d66debe3740a08b573244286791d423d6b3e/nemotron-3.5-asr-streaming-0.6b.q8_0.gguf",
          seed: join(seedRoot, "models/nemotron.gguf"),
        },
      ],
    },
    {
      id: "translation",
      name: "Traducción español ↔ inglés",
      license: "Apache-2.0 · OPUS-MT",
      files: translationAssets.flatMap((asset) => asset.files),
    },
    {
      id: "translation-compact",
      name: "Traducción compacta español ↔ inglés · CPU Q8",
      license: "Apache-2.0 · OPUS-MT",
      files: [
        ...translationAssets.flatMap((asset) =>
          asset.files
            .filter((f) => !f.path.includes("/onnx/"))
            .map((f) => ({
              ...f,
              path: f.path.replace("translation/", "translation-compact/"),
            })),
        ),
        ...compactTranslationFiles.map((f) => ({
          ...f,
          path: f.path.replace("translation/", "translation-compact/"),
        })),
      ],
    },
  ].sort(
    (a, b) =>
      [
        "asr",
        "translation",
        "translation-light",
        "translation-compact",
        "translation-advanced",
      ].indexOf(a.id) -
      [
        "asr",
        "translation",
        "translation-light",
        "translation-compact",
        "translation-advanced",
      ].indexOf(b.id),
  );
}
