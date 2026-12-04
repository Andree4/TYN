import { BrowserWindow, screen } from "electron";
import { readFileSync, writeFileSync } from "node:fs";
import { appFile } from "../../../../platform/main/paths";

export class OverlayWindowManager {
  private overlayWindow: BrowserWindow | null = null;
  private isLocked = true;
  private visible = false;
  private layout: "subtitles" | "columns" = "subtitles";
  private initialSize: { width: number; height: number } = {
    width: 760,
    height: 220,
  };
  state(): {
    visible: boolean;
    locked: boolean;
    layout: "subtitles" | "columns";
  } {
    return {
      visible: this.visible,
      locked: this.isLocked,
      layout: this.layout,
    };
  }
  private notify(): void {
    this.changed(this.state());
  }
  private positionFile?: string;
  private positionTimer?: ReturnType<typeof setTimeout>;

  configurePersistence(file: string): void {
    this.positionFile = file;
  }
  private savePosition(): void {
    if (
      !this.positionFile ||
      !this.overlayWindow ||
      this.overlayWindow.isDestroyed()
    )
      return;
    try {
      writeFileSync(
        this.positionFile,
        JSON.stringify(this.overlayWindow.getBounds()),
      );
    } catch {}
  }

  constructor(
    private browserWindowConstructor: typeof BrowserWindow = BrowserWindow,
    private changed: (state: {
      visible: boolean;
      locked: boolean;
      layout?: "subtitles" | "columns";
    }) => void = () => {},
  ) {}

  getOrCreateOverlayWindow(): BrowserWindow {
    if (
      this.overlayWindow &&
      (!this.overlayWindow.isDestroyed || !this.overlayWindow.isDestroyed())
    ) {
      return this.overlayWindow;
    }

    let bounds: { x?: number; y?: number; width?: number; height?: number } =
      {};
    if (this.positionFile) {
      try {
        const saved = JSON.parse(readFileSync(this.positionFile, "utf8"));
        if (
          [saved.x, saved.y, saved.width, saved.height].every(Number.isFinite)
        ) {
          const area = screen
            .getAllDisplays()
            .find(
              (d) =>
                saved.x < d.workArea.x + d.workArea.width &&
                saved.x + saved.width > d.workArea.x &&
                saved.y < d.workArea.y + d.workArea.height &&
                saved.y + saved.height > d.workArea.y,
            )?.workArea;
          if (area)
            bounds = {
              width: Math.max(420, Math.min(saved.width, area.width)),
              height: Math.max(90, Math.min(saved.height, area.height)),
              x: Math.max(
                area.x,
                Math.min(
                  saved.x,
                  area.x +
                    area.width -
                    Math.max(420, Math.min(saved.width, area.width)),
                ),
              ),
              y: Math.max(
                area.y,
                Math.min(
                  saved.y,
                  area.y +
                    area.height -
                    Math.max(90, Math.min(saved.height, area.height)),
                ),
              ),
            };
        }
      } catch {}
    }
    this.overlayWindow = new this.browserWindowConstructor({
      ...this.initialSize,
      ...bounds,
      minWidth: 420,
      minHeight: 90,
      frame: false,
      transparent: true,
      hasShadow: false,
      skipTaskbar: true,
      alwaysOnTop: true,
      resizable: true,
      show: false,
      backgroundColor: "#00000000",
      webPreferences: {
        preload: appFile("out/preload/index.js"),
        sandbox: false,
        contextIsolation: true,
      },
    });

    this.overlayWindow.setAlwaysOnTop(true, "screen-saver");
    this.setClickThrough(true);

    if (process.env["ELECTRON_RENDERER_URL"]) {
      this.overlayWindow.loadURL(
        `${process.env["ELECTRON_RENDERER_URL"]}#overlay`,
      );
    } else {
      this.overlayWindow.loadFile(appFile("out/renderer/index.html"), {
        hash: "overlay",
      });
    }

    this.overlayWindow.on("closed", () => {
      this.overlayWindow = null;
      this.isLocked = true;
      this.visible = false;
      this.notify();
    });
    this.overlayWindow.on("show", () => {
      this.visible = true;
      this.notify();
    });
    this.overlayWindow.on("hide", () => {
      this.visible = false;
      this.notify();
    });
    if (this.positionFile) {
      const changed = () => {
        clearTimeout(this.positionTimer);
        this.positionTimer = setTimeout(() => this.savePosition(), 250);
      };
      this.overlayWindow.on("move", changed);
      this.overlayWindow.on("resize", changed);
      this.overlayWindow.on("close", () => {
        clearTimeout(this.positionTimer);
        this.savePosition();
      });
    }

    return this.overlayWindow;
  }

  resize(width: number, height: number): void {
    this.initialSize = { width, height };
    if (!this.overlayWindow || this.overlayWindow.isDestroyed()) return;
    const area = screen.getDisplayMatching(
      this.overlayWindow.getBounds(),
    ).workArea;
    const bounds = this.overlayWindow.getBounds();
    const w = Math.min(width, area.width),
      h = Math.min(height, area.height);
    this.overlayWindow.setBounds({
      width: w,
      height: h,
      x: Math.max(area.x, Math.min(bounds.x, area.x + area.width - w)),
      y: Math.max(area.y, Math.min(bounds.y, area.y + area.height - h)),
    });
    this.savePosition();
  }

  isClickThroughLocked(): boolean {
    return this.isLocked;
  }

  setClickThrough(lock: boolean): boolean {
    this.isLocked = lock;
    this.notify();
    if (
      this.overlayWindow &&
      (!this.overlayWindow.isDestroyed || !this.overlayWindow.isDestroyed())
    ) {
      if (lock) {
        this.overlayWindow.setIgnoreMouseEvents(true, { forward: true });
      } else {
        this.overlayWindow.setIgnoreMouseEvents(false);
      }

      if (
        this.overlayWindow.webContents &&
        (!this.overlayWindow.webContents.isDestroyed ||
          !this.overlayWindow.webContents.isDestroyed())
      ) {
        this.overlayWindow.webContents.send(
          "overlay:lock-changed",
          this.isLocked,
        );
      }
    }
    return this.isLocked;
  }

  toggleClickThrough(): boolean {
    return this.setClickThrough(!this.isLocked);
  }

  openOverlay(layout: "subtitles" | "columns" = "subtitles"): void {
    const changed = layout !== this.layout;
    this.layout = layout;
    this.visible = true;
    const window = this.getOrCreateOverlayWindow();
    if (changed) this.resize(900, layout === "columns" ? 480 : 220);
    if (layout === "columns") this.setClickThrough(false);
    window.show();
    this.notify();
  }

  closeOverlay(): void {
    if (
      this.overlayWindow &&
      (!this.overlayWindow.isDestroyed || !this.overlayWindow.isDestroyed())
    ) {
      this.overlayWindow.hide();
    }
    this.visible = false;
    this.notify();
  }

  getWindow(): BrowserWindow | null {
    return this.overlayWindow;
  }
}

export const overlayWindowManager = new OverlayWindowManager();
