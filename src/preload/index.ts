import { workspaceBridge } from "../modules/transcriptor/preload/workspace";
import { contextBridge, ipcRenderer, webFrame } from "electron";
import type {
  TynAPI,
  HardwareProfile,
  AppInfo,
  SetupStatus,
  MicrophonePermissionStatus,
} from "../shared/types";

export const tynAPI: TynAPI = {
  workspace: workspaceBridge,
  setZoom: (factor) => {
    if ([0.9, 1, 1.1, 1.2].includes(factor)) webFrame.setZoomFactor(factor);
  },
  getAppInfo: (): Promise<AppInfo> => ipcRenderer.invoke("app:get-info"),
  getSetupStatus: (): Promise<SetupStatus> =>
    ipcRenderer.invoke("setup:get-status"),
  completeSetup: (profile: HardwareProfile): Promise<SetupStatus> =>
    ipcRenderer.invoke("setup:complete", profile),
  checkMicrophonePermission: (): Promise<MicrophonePermissionStatus> =>
    ipcRenderer.invoke("permissions:check-mic"),
  openPrivacySettings: (): Promise<void> =>
    ipcRenderer.invoke("permissions:open-settings"),
  minimize: (): void => ipcRenderer.send("window:minimize"),
  maximize: (): void => ipcRenderer.send("window:maximize"),
  close: (): void => ipcRenderer.send("window:close"),
  overlay: {
    state: () => ipcRenderer.invoke("overlay:state"),
    onStateChanged: (callback) => {
      const listener = (
        _event: Electron.IpcRendererEvent,
        state: { visible: boolean; locked: boolean },
      ) => callback(state);
      ipcRenderer.on("overlay:state-changed", listener);
      return () =>
        ipcRenderer.removeListener("overlay:state-changed", listener);
    },
    open: (layout?: "subtitles" | "columns") =>
      ipcRenderer.invoke("overlay:open", layout),
    close: () => ipcRenderer.invoke("overlay:close"),
    toggleLock: () => ipcRenderer.invoke("overlay:toggle-lock"),
    isLocked: () => ipcRenderer.invoke("overlay:is-locked"),
    setIgnoreMouse: (ignore) =>
      ipcRenderer.invoke("overlay:set-ignore-mouse", ignore),
    onLockChanged: (callback) => {
      const listener = (_event: Electron.IpcRendererEvent, locked: boolean) =>
        callback(locked);
      ipcRenderer.on("overlay:lock-changed", listener);
      return () => ipcRenderer.removeListener("overlay:lock-changed", listener);
    },
  },
  modules: {
    list: () => ipcRenderer.invoke("modules:list"),
    activate: (id: string) => ipcRenderer.invoke("modules:activate", id),
  },
};

try {
  contextBridge.exposeInMainWorld("tynAPI", tynAPI);
} catch {
  // Fallback if context isolation is disabled or in testing environment
  // @ts-ignore
  window.tynAPI = tynAPI;
}
