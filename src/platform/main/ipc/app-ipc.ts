import { app, BrowserWindow, ipcMain } from "electron";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { SetupStatus, HardwareProfile } from "../../shared/app.types";
import type { ModuleHost } from "../modules/module-host";

export function registerAppIpc(host: ModuleHost, dataRoot: string): void {
  const settingsPath = join(dataRoot, "platform-settings.json");
  let setup: SetupStatus = { isComplete: false };
  try {
    const saved = JSON.parse(readFileSync(settingsPath, "utf8"));
    if (typeof saved.isComplete === "boolean") setup = saved;
  } catch {
    /* First launch: onboarding remains incomplete. */
  }
  ipcMain.handle("app:get-info", () => ({
    version: app.getVersion(),
    name: app.getName(),
  }));
  ipcMain.handle("setup:get-status", () => setup);
  ipcMain.handle("setup:complete", (_event, profile: HardwareProfile) => {
    if (!["gpu_turbo", "cpu_light", "cloud_api"].includes(profile))
      throw new Error("Invalid setup profile");
    const next = { isComplete: true, hardwareProfile: profile };
    writeFileSync(settingsPath, JSON.stringify(next), "utf8");
    setup = next;
    return setup;
  });
  ipcMain.handle("modules:list", () => host.list());
  ipcMain.handle("modules:activate", async (_event, id: string) => {
    if (typeof id !== "string") throw new Error("Invalid module id");
    await host.activate(id);
    return host.list().find((module) => module.id === id);
  });
  ipcMain.on("window:minimize", (e) =>
    BrowserWindow.fromWebContents(e.sender)?.minimize(),
  );
  ipcMain.on("window:maximize", (e) => {
    const win = BrowserWindow.fromWebContents(e.sender);
    if (win?.isMaximized()) win.unmaximize();
    else win?.maximize();
  });
  ipcMain.on("window:close", (e) =>
    BrowserWindow.fromWebContents(e.sender)?.close(),
  );
}
