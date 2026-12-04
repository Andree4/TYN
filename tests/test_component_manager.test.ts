import { describe, it, expect, vi, afterEach } from "vitest";
import { mkdtemp, writeFile, readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createHash } from "node:crypto";
import { ComponentManager } from "../src/platform/main/components/component-manager";
async function fixture(includeSeed = true) {
  const root = await mkdtemp(join(tmpdir(), "tyn-components-"));
  const data = "local model data";
  const seed = join(root, "seed");
  await writeFile(seed, data);
  const manager = new ComponentManager(join(root, "models"), vi.fn());
  manager.register({
    id: "test",
    name: "Test",
    license: "MIT",
    files: [
      {
        path: "model.bin",
        url: "https://example.com/model",
        bytes: Buffer.byteLength(data),
        sha256: createHash("sha256").update(data).digest("hex"),
        seed: includeSeed ? seed : undefined,
      },
    ],
  });
  return { root, manager, data };
}
describe("Verified component installation", () => {
  it("installs local seed, verifies hash and detects later corruption", async () => {
    const { manager } = await fixture();
    await manager.install("test");
    expect(manager.ready("test")).toBe(true);
    expect(await manager.verify("test")).toBe(true);
    await writeFile(manager.path("model.bin"), "bad");
    expect(await manager.verify("test")).toBe(false);
    await manager.install("test");
    expect(await manager.verify("test")).toBe(true);
  });
  it("removes only its declared files and rejects traversal", async () => {
    const { manager, root } = await fixture();
    await manager.install("test");
    await manager.remove("test");
    expect(
      await stat(manager.path("model.bin")).catch(() => undefined),
    ).toBeUndefined();
    expect(await readFile(join(root, "seed"), "utf8")).toBe("local model data");
    expect(() => manager.path("../seed")).toThrow();
  });
  it("recovers a complete interrupted part without a range request", async () => {
    const { manager, data } = await fixture();
    await manager.install("test");
    await manager.remove("test");
    await writeFile(manager.path("model.bin") + ".part", data);
    await manager.install("test");
    expect(manager.ready("test")).toBe(true);
  });
});

afterEach(() => vi.unstubAllGlobals());
describe("Download recovery and cancellation", () => {
  it("resumes a partial download and verifies the complete file", async () => {
    const { manager, data } = await fixture(false);
    const dir = manager.path("model.bin");
    await import("node:fs/promises").then((fs) =>
      fs.mkdir(join(dir, ".."), { recursive: true }),
    );
    await writeFile(dir + ".part", data.slice(0, 5));
    const fetch = vi
      .fn()
      .mockResolvedValue(new Response(data.slice(5), { status: 206 }));
    vi.stubGlobal("fetch", fetch);
    await manager.install("test");
    expect(fetch.mock.calls[0][1].headers.Range).toBe("bytes=5-");
    expect(await readFile(dir, "utf8")).toBe(data);
    expect(manager.ready("test")).toBe(true);
  });
  it("rejects a corrupt download and permits a verified retry", async () => {
    const { manager, data } = await fixture(false);
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(new Response("x" + data.slice(1)))
        .mockResolvedValueOnce(new Response(data)),
    );
    await expect(manager.install("test")).rejects.toThrow("Integridad");
    expect(manager.ready("test")).toBe(false);
    await manager.install("test");
    expect(manager.ready("test")).toBe(true);
  });
  it("aborts a pending network request when cancelled", async () => {
    const { manager } = await fixture(false);
    const fetch = vi
      .fn()
      .mockImplementation(
        (_url, options) =>
          new Promise((_resolve, reject) =>
            options.signal.addEventListener("abort", () =>
              reject(new Error("cancelled")),
            ),
          ),
      );
    vi.stubGlobal("fetch", fetch);
    const task = manager.install("test");
    const assertion = expect(task).rejects.toThrow("cancelled");
    await vi.waitFor(() => expect(fetch).toHaveBeenCalled());
    manager.cancel("test");
    await assertion;
    expect(manager.list()[0].status).toBe("missing");
  });
});
