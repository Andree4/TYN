import type { LanguageMode, LiveLanguageState } from "../shared/workspace";
/** Evidence is speech duration plus repeated final hypotheses, never the first token. */
export class LiveLanguageTracker {
  private lastSpeech: number;
  private candidate = "";
  private seconds = 0;
  private fragments = 0;
  private words = 0;
  private selected?: string;
  constructor(
    readonly mode: LanguageMode,
    private fixed: string,
    baseline = 0,
  ) {
    this.lastSpeech = baseline;
    if (mode === "fixed") this.selected = fixed;
  }
  observe(
    language: string,
    speech: number,
    text: string,
    final: boolean,
  ): boolean {
    if (
      !final ||
      this.mode === "fixed" ||
      (this.mode === "stable" && this.selected)
    )
      return false;
    const delta = Math.max(
      0,
      speech >= this.lastSpeech ? speech - this.lastSpeech : speech,
    );
    this.lastSpeech = speech;
    if (
      !language ||
      language === "auto" ||
      text.trim().split(/\s+/u).length < 2
    )
      return false;
    const normalized = language.startsWith("en")
      ? "en-US"
      : language.startsWith("es")
        ? "es-ES"
        : language;
    if (normalized !== this.candidate) {
      this.candidate = normalized;
      this.seconds = 0;
      this.fragments = 0;
      this.words = 0;
    }
    this.seconds += delta;
    this.fragments++;
    this.words += text.trim().split(/\s+/u).length;
    if (
      this.fragments >= 2 &&
      this.seconds >= 8 &&
      this.words >= 10 &&
      this.selected !== normalized
    ) {
      this.selected = normalized;
      return true;
    }
    return false;
  }
  state(): LiveLanguageState {
    return {
      mode: this.mode,
      status:
        this.mode === "fixed"
          ? "fixed"
          : this.selected
            ? "stable"
            : "detecting",
      language: this.selected,
      candidate: this.candidate || undefined,
      speechSeconds: this.seconds,
    };
  }
}
