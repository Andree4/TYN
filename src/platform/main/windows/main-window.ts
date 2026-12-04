import { BrowserWindow } from "electron";
import { createLoadingWindow } from "./loading-window";
import { appFile } from "../paths";

export function createMainWindow(): BrowserWindow {
  const loading = createLoadingWindow();
  const mainWindow = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 920,
    minHeight: 620,
    show: false,
    backgroundColor: "#0d0d0f",
    frame: false,
    autoHideMenuBar: true,
    title: "TYN • Workspace",
    webPreferences: {
      preload: appFile("out/preload/index.js"),
      sandbox: false,
      contextIsolation: true,
    },
  });

  let loaded = false;
  loading.on("close", () => {
    if (!loaded && !mainWindow.isDestroyed()) mainWindow.close();
  });
  mainWindow.on("closed", () => {
    loaded = true;
    if (!loading.isDestroyed()) loading.destroy();
  });
  mainWindow.once("ready-to-show", () => {
    loaded = true;
    if (!loading.isDestroyed()) loading.destroy();
    mainWindow.show();
    mainWindow.focus();
  });

  if (
    mainWindow.webContents &&
    typeof mainWindow.webContents.on === "function"
  ) {
    mainWindow.webContents.on(
      "did-fail-load",
      (_event, errorCode, errorDescription) => {
        console.error("[RENDERER LOAD ERROR]:", errorCode, errorDescription);
      },
    );
  }

  let mainStarted = false;
  const loadMain = () => {
    if (mainStarted || mainWindow.isDestroyed()) return;
    mainStarted = true;
    if (process.env["ELECTRON_RENDERER_URL"])
      void mainWindow.loadURL(process.env["ELECTRON_RENDERER_URL"]);
    else void mainWindow.loadFile(appFile("out/renderer/index.html"));
  };
  // Paint the lightweight window before starting the application renderer.
  loading.once("ready-to-show", () => setTimeout(loadMain, 32));
  loading.webContents.once("did-fail-load", loadMain);
  return mainWindow;
}
