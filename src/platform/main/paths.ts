import { app } from "electron";
import { join } from "node:path";
/** Stable under code splitting: module chunks do not live beside preload. */
export function appFile(...segments: string[]): string {
  return join(
    typeof app.getAppPath === "function" ? app.getAppPath() : process.cwd(),
    ...segments,
  );
}
