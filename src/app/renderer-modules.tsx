import { lazy } from "react";
import type { RendererModule } from "../platform/renderer/AppShell";
import type { TranscriptionMode } from "../modules/transcriptor/shared/transcription.types";
import { transcriptorManifest } from "../modules/transcriptor/manifest";

const View = lazy(
  () => import("../modules/transcriptor/renderer/views/TranscriptorView"),
);
const Overlay = lazy(
  () => import("../modules/transcriptor/renderer/views/GhostOverlayView"),
);
export const rendererModules: RendererModule[] = [
  {
    manifest: transcriptorManifest,
    View: (props) => (
      <View
        {...props}
        initialMode={props.initialMode as TranscriptionMode | undefined}
      />
    ),
    Overlay,
  },
];
