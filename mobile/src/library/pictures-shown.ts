/** The longest to wait for the first picture, in ms. Only so that nothing can wait for ever. */
const NONE_YET = 2000;
/** Time is counted in steps, as the whole wait can go by while a busy phone does something else, with nothing drawn. */
const STEP = 100;

function afterBusy(wait: number, then: () => void): () => void {
  let left = wait;
  let timer: ReturnType<typeof setTimeout>;
  const next = () => {
    if (left <= 0) return then();
    const step = Math.min(STEP, left);
    left -= step;
    timer = setTimeout(next, step);
  };
  next();
  return () => clearTimeout(timer);
}

/** Keeps track of which clips' pictures are on the screen, so one size of clips can wait for the other. */
export class PicturesShown {
  private shown = new Set<string>();
  private waiting: { ids: readonly string[]; then: () => void; atMost: number; started: boolean; cancel: () => void } | null = null;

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
    this.waiting = { ids, then, atMost, started: false, cancel: afterBusy(NONE_YET, () => this.go()) };
    this.check();
  }

  stop() {
    this.waiting?.cancel();
    this.waiting = null;
  }

  private check() {
    const { waiting } = this;
    if (!waiting) return;
    if (waiting.ids.every((id) => this.shown.has(id))) {
      this.go();
    } else if (!waiting.started && waiting.ids.some((id) => this.shown.has(id))) {
      waiting.started = true;
      waiting.cancel();
      waiting.cancel = afterBusy(waiting.atMost, () => this.go());
    }
  }

  private go() {
    const then = this.waiting?.then;
    this.stop();
    then?.();
  }
}
