/** Looks once in every frame, and calls `then` as soon as `isSo`, or after `atMost`. Returns how to stop. */
export function everyFrame(isSo: () => boolean, then: () => void, atMost: number): () => void {
  const until = Date.now() + atMost;
  const look = () => {
    if (isSo() || Date.now() >= until) then();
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
