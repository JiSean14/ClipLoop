/** The longest to wait for the first picture, in ms. Only so that nothing can wait for ever. */
const NONE_YET = 4000;

/** Keeps track of which clips' pictures are on the screen, so one size of clips can wait for the other. */
export class PicturesShown {
  private shown = new Set<string>();
  private waiting: { ids: readonly string[]; then: () => void; atMost: number; started: boolean; timer: ReturnType<typeof setTimeout> } | null = null;

  tell = (id: string, isShown: boolean) => {
    if (isShown) this.shown.add(id);
    else this.shown.delete(id);
    this.check();
  };

  /**
   * Calls `then` once all of these are there. As a picture can be missing, it waits no longer than `atMost` after the
   * first one. Before the first, a busy phone may not have drawn any of it yet, not even the empty tiles.
   */
  when(ids: readonly string[], then: () => void, atMost: number) {
    this.stop();
    this.waiting = { ids, then, atMost, started: false, timer: setTimeout(() => this.go(), NONE_YET) };
    this.check();
  }

  /** Whether any of these is there. */
  any(ids: readonly string[]) {
    return ids.some((id) => this.shown.has(id));
  }

  stop() {
    clearTimeout(this.waiting?.timer);
    this.waiting = null;
  }

  private check() {
    const { waiting } = this;
    if (!waiting) return;
    if (waiting.ids.every((id) => this.shown.has(id))) {
      this.go();
    } else if (!waiting.started && this.any(waiting.ids)) {
      waiting.started = true;
      clearTimeout(waiting.timer);
      waiting.timer = setTimeout(() => this.go(), waiting.atMost);
    }
  }

  private go() {
    const then = this.waiting?.then;
    this.stop();
    then?.();
  }
}
