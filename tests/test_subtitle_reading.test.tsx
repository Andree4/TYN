import React from "react";
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { SubtitleBlock } from "../src/modules/transcriptor/renderer/components/workspace/SubtitleBlock";
import { groupTranscript } from "../src/modules/transcriptor/renderer/components/workspace/TranscriptPanel";
import {
  defaultSettings,
  validateSettings,
  defaultSubtitleStyle,
  type TranscriptItem,
} from "../src/modules/transcriptor/shared/workspace";
import { reduceWorkspace } from "../src/modules/transcriptor/renderer/workspace";
import { workspaceFixture } from "./workspace-fixture";
describe("Subtitle presentation and reading", () => {
  it("previews both languages even before any audio has been captured", () => {
    render(
      <SubtitleBlock
        settings={{ ...defaultSettings, translate: true, display: "both" }}
        preview
      />,
    );
    expect(screen.getByText("Tus palabras, sin perder el hilo.")).toBeTruthy();
    expect(
      screen.getByText("Your words, without losing the thread."),
    ).toBeTruthy();
  });
  it("applies the same validated text colors to actual subtitles", () => {
    const style = {
      ...defaultSubtitleStyle,
      originalColor: "#FFDD00",
      translationColor: "#AAEEFF",
    };
    render(
      <SubtitleBlock
        settings={{ ...defaultSettings, display: "both", subtitleStyle: style }}
        preview
      />,
    );
    expect(
      screen.getByText("Tus palabras, sin perder el hilo.").style.color,
    ).toBe("rgb(255, 221, 0)");
    expect(() =>
      validateSettings({
        ...defaultSettings,
        subtitleStyle: { ...style, originalColor: "url(remote)" },
      }),
    ).toThrow();
  });
  it("joins contiguous phrases while preserving input changes and natural pauses", () => {
    const base: TranscriptItem = {
      id: "1",
      sessionId: "s",
      source: "system",
      start: 0,
      end: 1,
      text: "A",
      final: true,
      language: "es",
      translationStatus: "off",
    };
    const groups = groupTranscript([
      base,
      { ...base, id: "2", start: 2, end: 3, text: "B" },
      { ...base, id: "3", source: "mic", start: 4, end: 5, text: "C" },
      { ...base, id: "4", source: "mic", start: 20, end: 21, text: "D" },
    ]);
    expect(groups).toHaveLength(3);
    expect(groups[0].items.map((i) => i.text)).toEqual(["A", "B"]);
  });
  it("does not let an older snapshot event overwrite a newer state", () => {
    const { snapshot } = workspaceFixture();
    snapshot.revision = 10;
    const result = reduceWorkspace(snapshot, {
      type: "state",
      revision: 9,
      state: { ...snapshot.state, status: "listening" },
    });
    expect(result.state.status).toBe("idle");
  });
  it("migrates previously installed settings without losing their preferences", () => {
    const migrated = validateSettings({
      ...defaultSettings,
      fontSize: 21,
      opacity: 0.95,
      subtitleStyle: undefined,
    });
    expect(migrated.fontSize).toBe(21);
    expect(migrated.subtitleStyle?.originalColor).toBe(
      defaultSubtitleStyle.originalColor,
    );
  });
});
