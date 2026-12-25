import { Directory, File, Paths } from 'expo-file-system';

import VideoTools, { type ClipInfo, type Turn } from '@/modules/video-tools';
import { pathOf } from '@/recording/file-path';
import type { Database } from './database';
import { addClip, endCrashedRuns, type Clip, type NewClip } from './library';

/** Every clip is one video file here, with a small still beside it. */
const folder = new Directory(Paths.document, 'clips');

/** Only needed for a moment: turned clips being saved, reels, and videos being added. */
const turned = new Directory(Paths.cache, 'turned');
const reels = new Directory(Paths.cache, 'reels');
const picked = new Directory(Paths.cache, 'ImagePicker'); // Named by expo-image-picker.

export function turnedFile(name: string) {
  if (!turned.exists) turned.create({ intermediates: true });
  return new File(turned, name);
}

/** Reels are not kept in the app, so making a new one removes the others. */
export function newReelFile(name: string) {
  if (reels.exists) reels.delete();
  reels.create({ intermediates: true });
  return new File(reels, name);
}

export function removeReel(uri: string) {
  const file = new File(uri);
  if (file.exists) file.delete();
}

type Named = Pick<Clip, 'id' | 'fileName' | 'turns'>;

export const extraTurn = (turns: number) => ((turns % 4) * 90) as Turn;

export function videoFile(fileName: string) {
  if (!folder.exists) folder.create({ intermediates: true });
  return new File(folder, fileName);
}

/** A new name for each turn, so an old still is never shown from memory. */
const stillFile = ({ id, turns }: Named) => new File(folder, `${id}-${turns}.jpg`);

/** The address of the clip's still, made now if there is none. */
export async function stillOf(clip: Named): Promise<string> {
  const still = stillFile(clip);
  if (!still.exists) {
    await VideoTools.makePicture(pathOf(videoFile(clip.fileName)), pathOf(still), extraTurn(clip.turns));
  }
  return still.uri;
}

/** The name says which run the clip belongs to, so a crash before it is listed loses nothing. */
export const newRunFile = (runId: string, startedAt: number) => `${runId}_${startedAt}.mp4`;

export function describeFile(fileName: string, startedAt: number, info: ClipInfo): NewClip {
  return {
    id: fileName.replace(/\.mp4$/, ''),
    fileName,
    startedAt,
    lengthMs: info.seconds * 1000,
    // As seen upright, before any turn by the person.
    ...(info.rotation % 180 === 0
      ? { width: info.width, height: info.height }
      : { width: info.height, height: info.width }),
    bytes: videoFile(fileName).size,
    cutShort: false,
  };
}

export function deleteFiles(clips: readonly Pick<Clip, 'id' | 'fileName'>[]) {
  for (const { id, fileName } of clips) {
    const files = [videoFile(fileName), ...[0, 1, 2, 3].map((turns) => stillFile({ id, fileName, turns }))];
    for (const file of files) if (file.exists) file.delete();
  }
}

const ONE_DAY = 86_400_000;

let tidied = false;

/**
 * On opening: lists finished clips that are not listed yet, ends a crashed run, and removes files
 * that belong to nothing. A problem here never stops the app from opening. It runs once, because
 * "Try again" on the problem screen could otherwise reach a clip that is still being recorded.
 */
export async function recover(db: Database): Promise<void> {
  if (tidied) return;
  tidied = true;
  try {
    if (folder.exists) await tidyClips(db);
    await endCrashedRuns(db);
    // Left behind if the app closed half way.
    for (const leftovers of [turned, picked, reels]) if (leftovers.exists) leftovers.delete();
  } catch (error) {
    console.warn('Could not tidy up after the last session', error);
  }
}

async function tidyClips(db: Database) {
  const listed = await db.getAllAsync<{ id: string }>('SELECT id FROM clips');
  const open = await db.getAllAsync<{ id: string }>("SELECT id FROM runs WHERE state = 'recording'");
  const known = new Set(listed.map(({ id }) => id));
  const crashed = new Set(open.map(({ id }) => id));

  for (const file of folder.list()) {
    if (!(file instanceof File)) continue;
    const id = file.name.replace(/(-\d)?\.(mp4|jpg)(\.part)?$/, '');
    if (known.has(id) && !file.name.endsWith('.part')) continue;
    const [runId, startedAt] = id.split('_');
    // An unlisted import is an unfinished copy. The original is still in the person's gallery.
    if (runId === 'import' || !file.name.endsWith('.mp4')) {
      file.delete();
      continue;
    }
    const info = await VideoTools.readClip(pathOf(file)).catch(() => null);
    if (!info) {
      // Most likely it was still being written. But the phone can also fail to read a good clip for
      // a moment, so it goes only when it still does not play a day later.
      if (Date.now() - Number(startedAt) > ONE_DAY) file.delete();
      continue;
    }
    try {
      await addClip(db, runId, {
        ...describeFile(file.name, Number(startedAt), info),
        cutShort: crashed.has(runId),
      });
    } catch (error) {
      // It plays, so it stays. The next opening tries again.
      console.warn('Could not list a recovered clip', error);
    }
  }
}
