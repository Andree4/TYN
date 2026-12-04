import React from "react";
import { describe, it, expect } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import TranscriptorView from "../src/modules/transcriptor/renderer/views/TranscriptorView";
import GhostOverlayView from "../src/modules/transcriptor/renderer/views/GhostOverlayView";
import { workspaceFixture } from "./workspace-fixture";
describe("Live reading surfaces", () => {
  it("shows independent output/microphone meters and labels even a microphone-only paragraph", async () => {
    const f = workspaceFixture();
    f.snapshot.state.status = "listening";
    f.snapshot.state.inputs = [
      { source: "system", name: "Llamada" },
      { source: "mic", name: "USB microphone" },
    ];
    f.snapshot.state.inputLevels = { system: 0.2, mic: 0.8 };
    f.snapshot.segments = [
      {
        id: "m",
        sessionId: "s",
        source: "mic",
        start: 0,
        end: 1,
        text: "My words",
        final: true,
        language: "en",
        translationStatus: "off",
      },
    ];
    render(<TranscriptorView initialMode="persistent" />);
    const microphone = await screen.findByRole("progressbar", {
      name: "Nivel del micrófono",
    });
    expect(microphone.getAttribute("value")).toBe("0.8");
    expect(
      screen
        .getByRole("progressbar", { name: "Nivel de salida" })
        .getAttribute("value"),
    ).toBe("0.2");
    expect(screen.getByText("TÚ · Mi micrófono · EN")).toBeTruthy();
  });
  it("offers an explicit audio test before capture", async () => {
    const f = workspaceFixture();
    f.snapshot.state.settings.includeMicrophone = true;
    render(<TranscriptorView initialMode="persistent" />);
    fireEvent.click(
      await screen.findByRole("button", { name: "Probar entradas · 8 s" }),
    );
    expect(f.api.testAudio).toHaveBeenCalled();
    fireEvent.click(
      screen.getByRole("button", { name: "Probar micrófono · 8 s" }),
    );
    expect(f.api.testAudio).toHaveBeenCalledWith("mic");
  });
  it("offers per-file detection without a history selector and clears only via the dedicated action", async () => {
    const f = workspaceFixture();
    f.snapshot.state.settings.fileLanguage = "auto";
    f.snapshot.state.settings.translate = true;
    render(<TranscriptorView initialMode="batch_files" />);
    expect(await screen.findByLabelText(/Idioma del lote/)).toBeTruthy();
    expect(screen.queryByLabelText("Guardar en historial")).toBeNull();
    expect(
      await screen.findByLabelText(/Traducir los archivos a/),
    ).toBeTruthy();
  });
  it("exposes clear for a stopped transcript", async () => {
    const f = workspaceFixture();
    f.snapshot.segments = [
      {
        id: "1",
        sessionId: "s",
        source: "system",
        start: 0,
        end: 1,
        text: "Texto",
        final: true,
        language: "es",
        translationStatus: "off",
      },
    ];
    render(<TranscriptorView initialMode="persistent" />);
    fireEvent.click(
      await screen.findByRole("button", { name: "Limpiar transcripción" }),
    );
    expect(f.api.clear).toHaveBeenCalled();
  });
  it("swaps the recognition and translation languages together", async () => {
    const f = workspaceFixture();
    f.snapshot.state.settings.translate = true;
    f.snapshot.state.settings.display = "both";
    render(<TranscriptorView initialMode="persistent" />);
    fireEvent.click(
      await screen.findByRole("button", { name: "Intercambiar idiomas" }),
    );
    expect(f.api.settings).toHaveBeenCalledWith(
      expect.objectContaining({
        sourceLanguage: "en-US",
        targetLanguage: "es",
      }),
    );
  });
  it("switches captions to columns without stopping or restarting capture", async () => {
    const f = workspaceFixture();
    f.snapshot.state.status = "listening";
    render(<TranscriptorView initialMode="ghost" />);
    fireEvent.click(
      await screen.findByRole("button", { name: "Lectura en columnas" }),
    );
    expect(await screen.findByText("Tu transcripción")).toBeTruthy();
    expect(
      (screen.getByRole("button", { name: "Archivos" }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
    expect(f.api.start).not.toHaveBeenCalled();
    expect(f.api.stop).not.toHaveBeenCalled();
    fireEvent.click(
      screen.getByRole("button", { name: "Overlay en columnas" }),
    );
    expect(f.overlay.open).toHaveBeenCalledWith("columns");
  });
  it("renders an accumulated scrollable bilingual overlay", async () => {
    const f = workspaceFixture();
    f.snapshot.state.settings.display = "both";
    f.overlay.state.mockResolvedValue({
      visible: true,
      locked: false,
      layout: "columns",
    });
    f.snapshot.segments = [
      {
        id: "1",
        sessionId: "s",
        source: "system",
        start: 0,
        end: 1,
        text: "Hola",
        translation: "Hello",
        final: true,
        language: "es",
        translationStatus: "ready",
      },
    ];
    render(<GhostOverlayView />);
    expect(await screen.findByLabelText("Seguir texto")).toBeTruthy();
    expect(screen.getByText("Hola")).toBeTruthy();
    expect(screen.getByText("Hello")).toBeTruthy();
    fireEvent.wheel(screen.getByLabelText("Transcripción completa"));
    expect(
      (screen.getByLabelText("Seguir texto") as HTMLInputElement).checked,
    ).toBe(false);
  });
});

