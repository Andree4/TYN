import { mkdir, stat, rename, appendFile } from "node:fs/promises";
import { dirname } from "node:path";

/** Operational metadata only. Never store audio or transcript text in this log. */
export class ActivityLog {
  private queue = Promise.resolve();
  constructor(private path: string) {}
  write(
    event: string,
    fields: Record<string, string | number | boolean | undefined> = {},
  ): void {
    const line =
      JSON.stringify({ time: new Date().toISOString(), event, ...fields }) +
      "\n";
    this.queue = this.queue
      .catch(() => {})
      .then(async () => {
        await mkdir(dirname(this.path), { recursive: true });
        if (
          await stat(this.path)
            .then((s) => s.size > 1_000_000)
            .catch(() => false)
        )
          await rename(this.path, this.path + ".previous").catch(() => {});
        await appendFile(this.path, line, "utf8");
      })
      .catch(() => {});
  }
  async flush(): Promise<void> {
    await this.queue;
  }
}
