import type { Writable } from "node:stream";

/** A desktop app can outlive the terminal that launched it. Console output must
 * never turn a closed stdout/stderr pipe into an uncaught process exception. */
export function guardConsolePipes(
  streams: readonly Writable[] = [process.stdout, process.stderr],
): () => void {
  const onError = (error: NodeJS.ErrnoException): void => {
    if (error.code === "EPIPE" || error.code === "ERR_STREAM_DESTROYED") return;
    // Surface actual stream failures without writing back into the failed pipe.
    process.exitCode = 1;
  };
  for (const stream of streams) stream.on("error", onError);
  return () => {
    for (const stream of streams) stream.off("error", onError);
  };
}
