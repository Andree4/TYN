import React from "react";
import { describe, it, expect } from "vitest";
import { render, screen, act, fireEvent } from "@testing-library/react";
import TranscriptorView from "../src/modules/transcriptor/renderer/views/TranscriptorView";
import { workspaceFixture } from "./workspace-fixture";
describe("Cross-window overlay and reading feedback", () => {
  it("updates the show action when the overlay hides itself", async () => {
    const f = workspaceFixture();
    render(<TranscriptorView initialMode="ghost" />);
    await screen.findByRole("button", { name: "Mostrar overlay" });
    act(() => f.emitOverlay({ visible: true, locked: false }));
    expect(
      screen.getByRole("button", { name: "Ocultar overlay" }),
    ).toBeTruthy();
    act(() => f.emitOverlay({ visible: false, locked: false }));
    expect(
      screen.getByRole("button", { name: "Mostrar overlay" }),
    ).toBeTruthy();
  });
  it("can close a history reading without leaving the history section", async () => {
    const f = workspaceFixture();
    (f.api.history as any).mockResolvedValue([
      {
        id: "h",
        title: "Lectura de prueba",
        createdAt: 1,
        durationSeconds: 12,
      },
    ]);
    (f.api.openSession as any).mockResolvedValue([
      {
        id: "1",
        sessionId: "h",
        source: "file",
        text: "Texto guardado",
        start: 0,
        end: 2,
        final: true,
        language: "es",
        translationStatus: "off",
      },
    ]);
    render(<TranscriptorView initialMode="history" />);
    fireEvent.click(
      await screen.findByRole("button", { name: "Leer Lectura de prueba" }),
    );
    expect(await screen.findByText("Texto guardado")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Cerrar lectura" }));
    expect(screen.queryByText("Texto guardado")).toBeNull();
    expect(screen.getByText("Tu historial")).toBeTruthy();
  });
});
