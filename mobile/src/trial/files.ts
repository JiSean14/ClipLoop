import { Directory, File, Paths } from 'expo-file-system';
import { Asset } from 'expo-media-library';

import VideoTools from '@/modules/video-tools';

/** Each trial has a folder with its clips and a text log, written line by line so a crash loses nothing. */
const root = new Directory(Paths.document, 'trials');

export type Trial = { folder: Directory; log: File };

const trialIn = (folder: Directory): Trial => ({ folder, log: new File(folder, 'log.txt') });

export function createTrial(): Trial {
  const folder = new Directory(root, String(Date.now()));
  folder.create({ intermediates: true });
  const trial = trialIn(folder);
  trial.log.create();
  return trial;
}

export function latestTrial(): Trial | null {
  if (!root.exists) return null;
  const folders = root.list().filter((entry) => entry instanceof Directory);
  const newest = folders.sort((a, b) => a.name.localeCompare(b.name)).at(-1);
  return newest ? trialIn(newest) : null;
}

export const readLog = (trial: Trial) => (trial.log.exists ? trial.log.textSync() : '');
export const addToLog = (trial: Trial, line: string) =>
  trial.log.writeSync(`${line}\n`, { append: true });

export const clipFile = (trial: Trial, clip: number) =>
  new File(trial.folder, `clip-${String(clip).padStart(2, '0')}.mp4`);

/** The camera and `video-tools` take plain paths, not `file://` addresses. */
export const pathOf = (file: File) => decodeURIComponent(file.uri.replace(/^file:\/\//, ''));

/** Copies every clip that plays to the gallery. A clip cut off by a crash does not play. */
export async function saveToGallery(trial: Trial): Promise<{ saved: number; unreadable: number }> {
  const clips = trial.folder
    .list()
    .filter((entry) => entry instanceof File)
    .filter((file) => file.name.endsWith('.mp4'));
  let saved = 0;
  let unreadable = 0;
  for (const clip of clips) {
    const plays = await VideoTools.readClip(pathOf(clip)).then(
      () => true,
      () => false,
    );
    if (plays) {
      await Asset.create(clip.uri);
      saved += 1;
    } else {
      unreadable += 1;
    }
  }
  return { saved, unreadable };
}

export function deleteAllTrials() {
  if (root.exists) root.delete();
}
