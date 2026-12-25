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

/** Newest first. */
export function allTrials(): Trial[] {
  if (!root.exists) return [];
  return root
    .list()
    .filter((entry) => entry instanceof Directory)
    .sort((a, b) => b.name.localeCompare(a.name))
    .map(trialIn);
}

export const trialName = (trial: Trial) => new Date(Number(trial.folder.name)).toLocaleString();

export const readLog = (trial: Trial) => (trial.log.exists ? trial.log.textSync() : '');
export const addToLog = (trial: Trial, line: string) =>
  trial.log.writeSync(`${line}\n`, { append: true });

/** `part` keeps clips apart when one trial compares several setups. */
export const clipFile = (trial: Trial, clip: number, part: number) =>
  new File(trial.folder, `part-${part}-clip-${String(clip).padStart(2, '0')}.mp4`);

/** Recordings the tracker is still looking through. They never go to the gallery. */
const PART = 'recording-';
export const partFile = (trial: Trial, part: number) => new File(trial.folder, `${PART}${part}.mp4`);
export const moveFile = (trial: Trial, clip: number) =>
  new File(trial.folder, `move-${String(clip).padStart(2, '0')}.mp4`);

/** A recording that could not be cut is kept whole, so the movement is not lost. */
export const wholeFile = (trial: Trial, clip: number) =>
  new File(trial.folder, `whole-${String(clip).padStart(2, '0')}.mp4`);

/** A crash can leave long recordings behind. */
export function deleteLeftovers() {
  for (const trial of allTrials()) {
    for (const entry of trial.folder.list()) {
      if (!(entry instanceof File) || !entry.name.startsWith(PART)) continue;
      try {
        entry.delete();
      } catch (error) {
        // Old files must not stop a new trial.
        addToLog(trial, `Could not delete ${entry.name}: ${String(error)}`);
      }
    }
  }
}

/** The camera and `video-tools` take plain paths, not `file://` addresses. */
export const pathOf = (file: File) => decodeURIComponent(file.uri.replace(/^file:\/\//, ''));

export type SaveResult = { saved: number; already: number; failed: number };

/**
 * Copies every clip that plays to the gallery. A clip cut off by a crash does not play.
 * An empty `.saved` file next to a clip stops a second tap from copying it again.
 */
export async function saveToGallery(trial: Trial): Promise<SaveResult> {
  const result: SaveResult = { saved: 0, already: 0, failed: 0 };
  const clips = trial.folder
    .list()
    .filter((entry) => entry instanceof File)
    .filter((file) => file.name.endsWith('.mp4') && !file.name.startsWith(PART));
  for (const clip of clips) {
    const mark = new File(trial.folder, `${clip.name}.saved`);
    if (mark.exists) {
      result.already += 1;
      continue;
    }
    try {
      await VideoTools.readClip(pathOf(clip));
      await Asset.create(clip.uri);
      mark.create();
      result.saved += 1;
    } catch (error) {
      result.failed += 1;
      addToLog(trial, `Gallery: ${clip.name} failed: ${String(error)}`);
    }
  }
  return result;
}

export function deleteAllTrials() {
  if (root.exists) root.delete();
}
