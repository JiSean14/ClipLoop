import { Directory, File, Paths } from 'expo-file-system';

import VideoTools, { type ClipInfo, type Turn } from '@/modules/video-tools';
import { pathOf } from '@/recording/file-path';
import type { Database } from './database';
import { addClip, endCrashedRuns, type Clip, type NewClip } from './library';

/** Every clip is one video file here, with a small still beside it. */
const folder = new Directory(Paths.document, 'clips');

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

/**
 * After a crash: lists the clips that were finished but not listed yet, ends the run,
 * and removes files that belong to nothing. A problem here never stops the app from opening.
 */
export async function recover(db: Database): Promise<void> {
  try {
    if (folder.exists) await adoptOrRemove(db);
    await endCrashedRuns(db);
  } catch (error) {
    console.warn('Could not tidy up after the last session', error);
  }
}

async function adoptOrRemove(db: Database) {
  const listed = await db.getAllAsync<{ id: string }>('SELECT id FROM clips');
  const open = await db.getAllAsync<{ id: string }>("SELECT id FROM runs WHERE state = 'recording'");
  const known = new Set(listed.map(({ id }) => id));
  const crashed = new Set(open.map(({ id }) => id));

  for (const file of folder.list()) {
    if (!(file instanceof File)) continue;
    const id = file.name.replace(/(-\d)?\.(mp4|jpg)(\.part)?$/, '');
    if (known.has(id) && !file.name.endsWith('.part')) continue;
    const [runId, startedAt] = id.split('_');
    if (crashed.has(runId) && file.name.endsWith('.mp4')) {
      try {
        const info = await VideoTools.readClip(pathOf(file));
        await addClip(db, runId, { ...describeFile(file.name, Number(startedAt), info), cutShort: true });
        continue;
      } catch {
        // It was still being written, so it does not play.
      }
    }
    file.delete();
  }
}
