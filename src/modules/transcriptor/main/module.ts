import { globalShortcut, shell } from "electron";
import type {
  DesktopModule,
  ModuleContext,
  InvokeHandler,
} from "../../../platform/contracts/module";
import { TranscriptorController } from "./controller";
export function createTranscriptorModule(
  context: ModuleContext,
): DesktopModule {
  const controller = new TranscriptorController(context);
  const methods = [
    "snapshot",
    "clear",
    "testAudio",
    "translatePrevious",
    "reconnectInput",
    "settings",
    "sources",
    "install",
    "removeComponent",
    "start",
    "stop",
    "selectFiles",
    "addFiles",
    "runFiles",
    "cancelJob",
    "retryJob",
    "removeJob",
    "export",
    "history",
    "openSession",
    "deleteSession",
    "retryTranslations",
  ] as const;
  const handlers: Record<string, InvokeHandler> = {};
  for (const method of methods)
    handlers[`transcriptor:workspace:${method}`] = (_event, ...args) =>
      (controller[method] as (...args: unknown[]) => unknown).apply(
        controller,
        args,
      );
  handlers["transcriptor:workspace:cancelInstall"] = (_event, id) =>
    controller.components.cancel(id);
  handlers["overlay:open"] = (_event, layout) => {
    if (layout !== undefined && layout !== "subtitles" && layout !== "columns")
      throw new Error("Vista de overlay inválida");
    controller.overlay.openOverlay(layout);
  };
  handlers["overlay:state"] = () => controller.overlay.state();
  handlers["transcriptor:workspace:translationLicense"] = () =>
    shell.openExternal("https://ai.google.dev/gemma/terms");
  handlers["transcriptor:workspace:gpuHelp"] = () =>
    shell.openExternal("https://www.nvidia.com/es-la/software/nvidia-app/");
  handlers["overlay:close"] = () => controller.overlay.closeOverlay();
  handlers["overlay:toggle-lock"] = () =>
    controller.overlay.toggleClickThrough();
  handlers["overlay:is-locked"] = () =>
    controller.overlay.isClickThroughLocked();
  handlers["overlay:set-ignore-mouse"] = (_event, value) => {
    if (typeof value !== "boolean") throw new Error("Bloqueo inválido");
    controller.overlay.setClickThrough(value);
  };
  handlers["permissions:check-mic"] = () => ({
    granted: true,
    details: "Windows administra el acceso al abrir el dispositivo.",
  });
  handlers["permissions:open-settings"] = () =>
    shell.openExternal("ms-settings:privacy-microphone");
  const shortcut = "Alt+Shift+O";
  let registered = false;
  try {
    registered = globalShortcut.register(shortcut, () =>
      controller.overlay.toggleClickThrough(),
    );
  } catch {}
  return {
    handlers,
    dispose: async () => {
      if (registered) globalShortcut.unregister(shortcut);
      await controller.dispose();
    },
  };
}
