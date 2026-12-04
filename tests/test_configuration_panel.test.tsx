import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { ConfigurationPanel } from "../src/modules/transcriptor/renderer/components/workspace/ConfigurationPanel";
import { defaultSettings } from "../src/modules/transcriptor/shared/workspace";
describe("Independent output policies", () => {
  it("preserves disabled history when translation is enabled", () => {
    Object.defineProperty(window,'innerWidth',{value:1280,writable:true,configurable:true});
    const change = vi.fn().mockResolvedValue(undefined);
    render(
      <ConfigurationPanel
        settings={{ ...defaultSettings, save: "none" }}
        busy={false}
        sources={{ devices: [], processes: [] }}
        onChange={change}
        onRefresh={async () => {}}
      />,
    );
    fireEvent.click(
      screen.getByRole("checkbox", { name: /Traducir localmente/ }),
    );
    expect(change).toHaveBeenCalledWith(
      expect.objectContaining({ translate: true, save: "none" }),
    );
  });
  it("does not offer live audio sources for file processing", () => {
    render(
      <ConfigurationPanel
        settings={defaultSettings}
        busy={false}
        sources={{ devices: [], processes: [] }}
        onChange={async () => {}}
        onRefresh={async () => {}}
        showSource={false}
      />,
    );
    expect(screen.queryByLabelText("Origen de audio")).toBeNull();
    expect(screen.getByLabelText("Idioma original")).toBeTruthy();
  });
});

