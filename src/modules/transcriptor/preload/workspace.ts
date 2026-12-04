import { ipcRenderer, webUtils } from "electron";
import type { WorkspaceAPI, WorkspaceEvent } from "../shared/workspace";
const invoke = (method: string, ...args: unknown[]) =>
  ipcRenderer.invoke(`transcriptor:workspace:${method}`, ...args);
export const workspaceBridge: WorkspaceAPI = {
  snapshot: () => invoke("snapshot"),
  clear: () => invoke("clear"),
  testAudio: (source) => invoke("testAudio", source),
  translatePrevious:()=>invoke("translatePrevious"),
  reconnectInput:(id)=>invoke("reconnectInput",id),
  settings: (s) => invoke("settings", s),
  sources: () => invoke("sources"),
  gpuHelp: () => invoke("gpuHelp"),
  translationLicense: () => invoke("translationLicense"),
  install: (id) => invoke("install", id),
  cancelInstall: (id) => invoke("cancelInstall", id),
  removeComponent: (id) => invoke("removeComponent", id),
  start: (mode) => invoke("start", mode),
  stop: () => invoke("stop"),
  selectFiles: () => invoke("selectFiles"),
  addFiles: (paths) => invoke("addFiles", paths),
  filePaths: (files) =>
    files.map((file) => webUtils.getPathForFile(file)).filter(Boolean),
  runFiles: () => invoke("runFiles"),
  cancelJob: (id) => invoke("cancelJob", id),
  retryJob: (id) => invoke("retryJob", id),
  removeJob: (id) => invoke("removeJob", id),
  export: (request) => invoke("export", request),
  history: (query, options) => invoke("history", query, options),
  openSession: (id) => invoke("openSession", id),
  deleteSession: (id) => invoke("deleteSession", id),
  retryTranslations: (id) => invoke("retryTranslations", id),
  onEvent: (callback) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      event: WorkspaceEvent,
    ) => callback(event);
    ipcRenderer.on("transcriptor:workspace-event", listener);
    return () =>
      ipcRenderer.removeListener("transcriptor:workspace-event", listener);
  },
};
