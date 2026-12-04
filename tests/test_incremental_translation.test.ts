import { describe, it, expect, vi } from "vitest";
import { IncrementalTranslation } from "../src/modules/transcriptor/main/translation/incremental";
describe("Readable incremental translation", () => {
  it("translates only added fragments and preserves the visible prefix", async () => {
    const translate = vi.fn(
      async (text: string, update?: (text: string) => void) => {
        update?.("[" + text + "]");
        return "[" + text + "]";
      },
    );
    const stream = new IncrementalTranslation(translate);
    const visible: string[] = [];
    await stream.run("1", "First sentence. unfinished", false, (t) =>
      visible.push(t),
    );
    await stream.run("1", "First sentence. unfinished words", false, (t) =>
      visible.push(t),
    );
    await stream.run("1", "First sentence. Second sentence.", true, (t) =>
      visible.push(t),
    );
    expect(translate.mock.calls.map((c) => c[0])).toEqual([
      "First sentence.",
      "Second sentence.",
    ]);
    expect(visible.every((t) => t.startsWith("[First sentence.]"))).toBe(true);
    expect(visible.at(-1)).toBe("[First sentence.] [Second sentence.]");
  });
  it("keeps drafts stable after ASR revisions and repairs once on final", async () => {
    const translate = vi.fn(async (text: string) => "T:" + text);
    const stream = new IncrementalTranslation(translate);
    await stream.run("1", "Old words.", false, () => {});
    await stream.run("1", "Corrected words. More", false, () => {});
    expect(translate).toHaveBeenCalledTimes(1);
    expect(await stream.run("1", "Corrected words.", true, () => {})).toBe(
      "T:Corrected words.",
    );
    expect(translate).toHaveBeenCalledTimes(2);
  });
  it("waits for an in-flight fragment before finalizing without translating it again", async () => {
    let done!: (t: string) => void;
    const translate = vi.fn(() => new Promise<string>((r) => (done = r)));
    const stream = new IncrementalTranslation(translate);
    const draft = stream.run("1", "One sentence.", false, () => {});
    const final = stream.run("1", "One sentence.", true, () => {});
    done("Una frase.");
    await draft;
    expect(await final).toBe("Una frase.");
    expect(translate).toHaveBeenCalledTimes(1);
  });
});
