import React from "react";
import { beforeEach, describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { GeneralSettings } from "../src/platform/renderer/components/GeneralSettings";
import { loadAppearance } from "../src/platform/renderer/preferences";
import { ModelSettingsPanel } from "../src/modules/transcriptor/renderer/components/workspace/ModelSettingsPanel";
import { workspaceFixture } from "./workspace-fixture";
describe("Visible settings ownership", () => {
  beforeEach(() => {
    localStorage.clear();
  });
  it("persists the light theme and compact density and applies them immediately", () => {
    workspaceFixture();
    render(<GeneralSettings onClose={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Apariencia"), {
      target: { value: "light" },
    });
    fireEvent.change(screen.getByLabelText("Densidad"), {
      target: { value: "compact" },
    });
    expect(loadAppearance().theme).toBe("light");
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(document.documentElement.dataset.density).toBe("compact");
    fireEvent.click(
      screen.getByRole("button", { name: "Restablecer apariencia" }),
    );
    expect(loadAppearance().theme).toBe("dark");
  });
  it("offers explicit GPU light and CPU compact models and a separate file profile", () => {
    const { snapshot } = workspaceFixture(),
      change = vi.fn().mockResolvedValue(undefined);
    render(
      <ModelSettingsPanel
        state={snapshot.state}
        busy={false}
        onChange={change}
        onDownloads={vi.fn()}
      />,
    );
    fireEvent.change(screen.getByLabelText("Modelo y dispositivo"), {
      target: { value: "dml-light" },
    });
    expect(change).toHaveBeenCalledWith({
      translationDevice: "dml",
      translationModel: "light",
    });
    fireEvent.change(screen.getByLabelText(/Perfil para archivos/), {
      target: { value: "context" },
    });
    expect(change).toHaveBeenCalledWith({ fileProfile: "context" });
  });
});
