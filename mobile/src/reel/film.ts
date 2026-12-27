import { createVideoPlayer, type VideoThumbnail } from 'expo-video';
import { useEffect, useState } from 'react';

import { videoFile } from '@/data/clip-files';
import type { Clip } from '@/data/library';

/** Pictures are read a few at a time, so a long video costs only what is looked at. */
export const PER_GROUP = 6;
/** Of groups. About 14 megabytes together, and several screens of them. */
const MOST_KEPT = 40;
const PICTURE = { maxWidth: 160, maxHeight: 160 };

/** This player never plays. Without a limit Android would read a whole 4K clip into memory for it. */
const BARELY = { preferredForwardBufferDuration: 0.1, minBufferForPlayback: 0.1, maxBufferBytes: 1_000_000 };

type Pictures = readonly VideoThumbnail[] | null;

const kept = new Map<string, Promise<Pictures>>();
/** One at a time, because the phone is showing the video as well. */
let last: Promise<unknown> = Promise.resolve();
/** How many places want each group. Two pieces can show the same part of a clip. */
const wanted = new Map<string, number>();
const want = (key: string, change: number) => wanted.set(key, (wanted.get(key) ?? 0) + change);

async function read(fileName: string, seconds: number[]): Promise<Pictures> {
  const player = createVideoPlayer(null);
  try {
    player.bufferOptions = BARELY;
    // An iPhone gives no pictures before the video is there.
    await player.replaceAsync(videoFile(fileName).uri);
    const pictures = await player.generateThumbnailsAsync(seconds, PICTURE);
    return pictures.length > 0 ? pictures : null;
  } catch (error) {
    console.warn('No film strip for a clip', error);
    return null;
  } finally {
    player.release();
  }
}

function picturesOf(clip: Pick<Clip, 'id' | 'fileName' | 'lengthMs'>, group: number, everyMs: number) {
  const key = `${clip.id} ${group}`;
  const found = kept.get(key);
  if (found) return found;
  const count = Math.min(PER_GROUP, Math.ceil(clip.lengthMs / everyMs) - group * PER_GROUP);
  // The middle of what each picture stands for. The very end of a video often has no picture.
  const seconds = Array.from({ length: count }, (_, at) =>
    Math.max(0, Math.min((group * PER_GROUP + at + 0.5) * everyMs, clip.lengthMs - 200)) / 1000,
  );
  const made = last.then(async () => {
    // It can have slid out of view before its turn.
    const pictures = wanted.get(key) ? await read(clip.fileName, seconds) : null;
    // Coming back asks again.
    if (!pictures) kept.delete(key);
    return pictures;
  });
  last = made;
  kept.set(key, made);
  if (kept.size > MOST_KEPT) {
    const oldest = [...kept.keys()].find((one) => !wanted.get(one));
    if (oldest !== undefined) kept.delete(oldest);
  }
  return made;
}

/** The pictures for one part of a clip's film strip, or null until they are there. */
export function useFilm({ id, fileName, lengthMs }: Pick<Clip, 'id' | 'fileName' | 'lengthMs'>, group: number, everyMs: number) {
  const [pictures, setPictures] = useState<Pictures>(null);
  useEffect(() => {
    let current = true;
    const key = `${id} ${group}`;
    want(key, 1);
    void picturesOf({ id, fileName, lengthMs }, group, everyMs).then((made) => {
      if (current) setPictures(made);
    });
    return () => {
      current = false;
      want(key, -1);
    };
  }, [id, fileName, lengthMs, group, everyMs]);
  return pictures;
}
