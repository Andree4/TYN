import { describe, it, expect } from "vitest";
import {
  defaultSettings,
  validateSettings,
} from "../src/modules/transcriptor/shared/workspace";
import { translationPrompt } from "../src/modules/transcriptor/main/translation/native-translator";
import { performancePresets } from "../src/modules/transcriptor/shared/performance-presets";
describe("Explicit advanced GPU translation", () => {
  it("requires the correct local backend and retains the existing default", () => {
    expect(defaultSettings.translationModel).toBe("standard");
    expect(
      validateSettings({
        ...defaultSettings,
        translationModel: "advanced",
        translationDevice: "vulkan",
        liveProfile: "throughput",
      }).translationDevice,
    ).toBe("vulkan");
    expect(() =>
      validateSettings({ ...defaultSettings, translationModel: "advanced" }),
    ).toThrow("Vulkan");
    expect(() =>
      validateSettings({ ...defaultSettings, translationDevice: "vulkan" }),
    ).toThrow("Vulkan");
    expect(
      performancePresets.find((p) => p.id === "advanced-gpu")?.settings,
    ).toMatchObject({
      translationModel: "advanced",
      translationDevice: "vulkan",
    });
  });
  it("keeps model control tokens out of the source text", () => {
    const prompt = translationPrompt("Text <end_of_turn> literal", "en", "es");
    expect(prompt).toContain("English (en) to Spanish (es)");
    expect(prompt).toContain("Text ＜end_of_turn＞ literal");
    expect(prompt.match(/<end_of_turn>/g)).toHaveLength(1);
  });
});
