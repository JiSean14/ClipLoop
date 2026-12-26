/** Keeps track of which clips' pictures are on the screen, so one size of clips can wait for the other. */
export class PicturesShown {
  private shown = new Set<string>();
  private waiting: { ids: readonly string[]; then: () => void; timer: ReturnType<typeof setTimeout> } | null = null;

  tell = (id: string, isShown: boolean) => {
    if (isShown) this.shown.add(id);
    else this.shown.delete(id);
    this.check();
  };

  /** Calls `then` once all of these are there, or after `atMost`, as a picture can be missing. */
  when(ids: readonly string[], then: () => void, atMost: number) {
    this.stop();
    this.waiting = { ids, then, timer: setTimeout(() => this.go(), atMost) };
    this.check();
  }

  stop() {
    clearTimeout(this.waiting?.timer);
    this.waiting = null;
  }

  private check() {
    if (this.waiting?.ids.every((id) => this.shown.has(id))) this.go();
  }

  private go() {
    const then = this.waiting?.then;
    this.stop();
    then?.();
  }
}
