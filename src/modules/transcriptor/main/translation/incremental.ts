/** Commit bounded source fragments once. Never restart the visible generation
 * for an expanding draft; only a corrected final hypothesis can replace it. */
export class IncrementalTranslation {
  private entries = new Map<
    string,
    { source: string; text: string; pending?: Promise<string> }
  >();
  constructor(
    private translate: (
      text: string,
      partial?: (text: string) => void,
    ) => Promise<string>,
  ) {}
  clear(): void {
    this.entries.clear();
  }
  async run(
    id: string,
    source: string,
    final: boolean,
    update: (text: string) => void,
  ): Promise<string> {
    let entry = this.entries.get(id);
    if (!entry) {
      entry = { source: "", text: "" };
      this.entries.set(id, entry);
    }
    if (entry.pending) {
      try {
        await entry.pending;
      } catch (error) {
        if (!final) throw error;
      }
      if (!final) return entry.text;
    }
    const corrected = !source.startsWith(entry.source);
    if (corrected && !final) return entry.text;
    const tail = corrected ? source : source.slice(entry.source.length);
    let fragment = tail;
    if (!final) {
      const sentence = tail.match(/^[\s\S]*[.!?](?=\s|$)/u)?.[0];
      const words = [...tail.matchAll(/\S+/gu)];
      fragment =
        sentence ?? (words.length >= 18 ? tail.slice(0, words[12].index) : "");
    }
    if (!fragment.trim()) return entry.text;
    const base = corrected ? "" : entry.text;
    const join = (text: string) =>
      [base, text.trim()].filter(Boolean).join(" ");
    const consumed = (corrected ? "" : entry.source) + fragment;
    const task = this.translate(
      fragment.trim(),
      corrected ? undefined : (text) => update(join(text)),
    ).then((text) => {
      entry!.source = consumed;
      entry!.text = join(text);
      update(entry!.text);
      return entry!.text;
    });
    entry.pending = task;
    try {
      return await task;
    } finally {
      entry.pending = undefined;
    }
  }
}
