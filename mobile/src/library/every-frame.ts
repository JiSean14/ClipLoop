/** What a frame counts for at most, so a phone that is busy for a while still gets its frames. */
const FRAME = 50;

/** Looks once in every frame, and calls `then` as soon as `isSo`, or after `atMost`. Returns how to stop. */
export function everyFrame(isSo: () => boolean, then: () => void, atMost: number): () => void {
  let left = atMost;
  let last = Date.now();
  const look = () => {
    const now = Date.now();
    left -= Math.min(FRAME, now - last);
    last = now;
    if (isSo() || left <= 0) then();
    else frame = requestAnimationFrame(look);
  };
  let frame = requestAnimationFrame(look);
  return () => cancelAnimationFrame(frame);
}

/** Calls `then` after so many frames. Returns how to stop. */
export function afterFrames(count: number, then: () => void): () => void {
  let left = count;
  return everyFrame(() => --left <= 0, then, Infinity);
}
