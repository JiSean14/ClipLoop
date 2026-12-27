import { createVideoPlayer, type VideoThumbnail } from 'expo-video';
import { useEffect, useState } from 'react';

import { videoFile } from '@/data/clip-files';
import type { Clip } from '@/data/library';

/** Pictures are read a few at a time, so a long video costs only what is looked at. */
export const PER_GROUP = 6;
/** Of groups. Sharp enough for a strip, and a few megabytes together. */
const MOST_KEPT = 80;
const PICTURE = { maxWidth: 160, maxHeight: 160 };

type Pictures = readonly VideoThumbnail[] | null;

const kept = new Map<string, Promise<Pictures>>();
/** One at a time, because the phone is showing the video as well. */
let last: Promise<unknown> = Promise.resolve();
/** How many places want each group. Two pieces can show the same part of a clip. */
const wanted = new Map<string, number>();
const want = (key: string, change: number) => wanted.set(key, (wanted.get(key) ?? 0) + change);

async function read(fileName: string, seconds: number[]): Promise<Pictures> {
  const player = createVideoPlayer(videoFile(fileName).uri);
  try {
    return await player.generateThumbnailsAsync(seconds, PICTURE);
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
  const made = last.then(() => {
    if (wanted.get(key)) return read(clip.fileName, seconds);
    // Slid out of view before its turn. Coming back asks again.
    kept.delete(key);
    return null;
  });
  last = made;
  kept.set(key, made);
  if (kept.size > MOST_KEPT) {
    const [oldest] = kept.keys();
    kept.delete(oldest);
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
