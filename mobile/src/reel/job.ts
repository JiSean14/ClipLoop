let last = 0;

/** Names a piece of work in `video-tools`, so it can be cancelled even before it starts. */
export const newJob = () => (last += 1);
