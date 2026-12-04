export class TranslationCancelled extends Error {
  constructor() {
    super("Traducción pausada");
  }
}
/** One model lifecycle at a time; only text is queued, with a strict bound. */
export class TranslationWorkQueue {
  private serial = Promise.resolve();
  private generation = 0;
  private count = 0;
  private characters = 0;
  constructor(private abort: () => Promise<void>) {}
  get epoch() {
    return this.generation;
  }
  get busy() {
    return this.count > 0;
  }
  run<T>(
    text: string,
    work: (cancelled: () => boolean) => Promise<T>,
  ): Promise<T> {
    if (this.count >= 32 || this.characters + text.length > 64000)
      return Promise.reject(
        new Error(
          "La traducción lleva retraso; el original continúa. Puedes traducir los pendientes después.",
        ),
      );
    const generation = this.generation;
    this.count++;
    this.characters += text.length;
    const cancelled = () => generation !== this.generation;
    const task = this.serial.then(async () => {
      if (cancelled()) throw new TranslationCancelled();
      const result = await work(cancelled);
      if (cancelled()) throw new TranslationCancelled();
      return result;
    });
    this.serial = task
      .then(
        () => {},
        () => {},
      )
      .finally(() => {
        this.count--;
        this.characters -= text.length;
      });
    return task;
  }
  pause(): Promise<void> {
    this.generation++;
    const abort = this.abort().catch(() => {});
    this.serial = this.serial.then(
      () => abort,
      () => abort,
    );
    return this.serial;
  }
  async drain() {
    let observed;
    do {
      observed = this.serial;
      await observed;
    } while (observed !== this.serial);
  }
}
