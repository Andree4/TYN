import { app, BrowserWindow, ipcMain } from "electron";
import { mkdirSync } from "node:fs";
import type { ModuleRegistration } from "../contracts/module";
import { ModuleHost } from "./modules/module-host";
import { registerAppIpc } from "./ipc/app-ipc";
import { createMainWindow } from "./windows/main-window";

export async function startDesktop(
  registrations: readonly ModuleRegistration[],
): Promise<void> {
  if (!app.requestSingleInstanceLock()) {
    app.quit();
    return;
  }
  let mainWindow: BrowserWindow | undefined;
  app.on("second-instance", () => {
    if (mainWindow?.isDestroyed()) return;
    if (mainWindow?.isMinimized()) mainWindow.restore();
    mainWindow?.show();
    mainWindow?.focus();
  });
  await app.whenReady();
  const dataRoot = app.getPath("userData");
  mkdirSync(dataRoot, { recursive: true });
  const host = new ModuleHost({
    dataRoot,
    broadcast: (channel, payload) => {
      for (const win of BrowserWindow.getAllWindows()) {
        if (!win.isDestroyed() && !win.webContents.isDestroyed())
          win.webContents.send(channel, payload);
      }
    },
  });
  registerAppIpc(host, dataRoot);
  for (const registration of registrations) {
    host.register(registration);
    const id = registration.manifest.id;
    for (const channel of registration.invokeChannels)
      ipcMain.handle(channel, (event, ...args) =>
        host.invoke(id, channel, event, args),
      );
    for (const channel of registration.messageChannels ?? [])
      ipcMain.on(channel, (event, ...args) => {
        void host
          .message(id, channel, event, args)
          .catch((error) => console.error(`[${id}] ${channel}:`, error));
      });
  }
  let shuttingDown = false;
  let shutdownComplete = false;
  const openPrimary = () => {
    const window = createMainWindow();
    // Auxiliary windows must never keep the tool running after its main window closes.
    window.on("closed", () => {
      if (mainWindow === window) mainWindow = undefined;
      if (!shuttingDown) app.quit();
    });
    return window;
  };
  mainWindow = openPrimary();
  app.on("activate", () => {
    if (!BrowserWindow.getAllWindows().length) mainWindow = openPrimary();
  });
  app.on("before-quit", (event) => {
    if (shutdownComplete) return;
    event.preventDefault();
    if (shuttingDown) return;
    shuttingDown = true;
    void host
      .dispose()
      .catch((error) => console.error("TYN shutdown:", error))
      .finally(() => {
        shutdownComplete = true;
        app.quit();
      });
  });
  app.on("window-all-closed", () => {
    if (process.platform !== "darwin" && !shuttingDown) app.quit();
  });
}
