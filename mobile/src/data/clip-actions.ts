import { randomUUID } from 'expo-crypto';
import { File, Paths } from 'expo-file-system';
import { launchImageLibraryAsync } from 'expo-image-picker';
import { Asset, requestPermissionsAsync } from 'expo-media-library';
import { Platform } from 'react-native';

import VideoTools from '@/modules/video-tools';
import { pathOf } from '@/recording/file-path';
import { deleteFiles, describeFile, extraTurn, turnedFile, videoFile } from './clip-files';
import type { Database } from './database';
import { deleteClips, deleteSession, importClip, markSaved, type Clip } from './library';

/** The rows go first: a file without a row is removed on the next opening, not the other way round. */
export async function removeClips(db: Database, clips: readonly Clip[]) {
  await deleteClips(db, clips.map(({ id }) => id));
  deleteFiles(clips);
}

export async function removeSession(db: Database, id: string, clips: readonly Clip[]) {
  await deleteSession(db, id);
  deleteFiles(clips);
}

const ROOM_LEFT = 100_000_000;

/** From Android 11 an app may add videos to the gallery without asking. */
async function mayAddToGallery() {
  if (Platform.OS === 'android' && Platform.Version >= 30) return true;
  return (await requestPermissionsAsync(true)).granted;
}

export type SaveResult = { saved: Clip[]; failed: Clip[]; refused: boolean };

/** Copies the clips to the phone's gallery at full quality. Stops at the first that fails. */
export async function saveToGallery(db: Database, clips: readonly Clip[]): Promise<SaveResult> {
  if (!(await mayAddToGallery())) return { saved: [], failed: [...clips], refused: true };
  const saved: Clip[] = [];
  for (const clip of clips) {
    try {
      await copyToGallery(clip);
    } catch {
      break;
    }
    saved.push(clip);
    await markSaved(db, clip.id, Date.now()).catch(() => {}); // Only the "Saved" mark is missing.
  }
  return { saved, failed: clips.slice(saved.length), refused: false };
}

/** At full quality, as it was made. */
export async function saveReel(uri: string): Promise<'saved' | 'refused'> {
  if (!(await mayAddToGallery())) return 'refused';
  await addToGallery(new File(uri));
  return 'saved';
}

/** A copy that runs out of space part way would leave a hidden rest that fills the phone further. */
async function addToGallery(file: File) {
  if (Paths.availableDiskSpace < file.size + ROOM_LEFT) throw new Error('Not enough space');
  await Asset.create(file.uri);
}

async function copyToGallery(clip: Clip) {
  const original = videoFile(clip.fileName);
  if (clip.turns === 0) {
    await addToGallery(original);
    return;
  }
  // Only the note that says which way is up changes. The picture and sound are copied as they are.
  const turned = turnedFile(`${clip.id}-${clip.turns}.mp4`);
  if (turned.exists) turned.delete();
  try {
    if (Paths.availableDiskSpace < 2 * original.size + ROOM_LEFT) throw new Error('Not enough space');
    await VideoTools.cutClip(pathOf(original), pathOf(turned), 0, clip.lengthMs + 1000, extraTurn(clip.turns));
    await addToGallery(turned);
  } finally {
    if (turned.exists) turned.delete();
  }
}

/** Many phones and chat apps write the day in the name, as in VID_20261211_184800 or VID-20261211-WA0003. */
export function dateInName(name: string | null | undefined, now = Date.now()): number | null {
  const found = /(?<!\d)(20\d\d)-?(\d\d)-?(\d\d)(?:[-_ ](\d\d)[-.]?(\d\d)[-.]?(\d\d))?(?!\d)/.exec(name ?? '');
  if (!found) return null;
  const [year, month, day, hour, minute, second] = found.slice(1).map((part) => (part === undefined ? undefined : Number(part)));
  if (year === undefined || month === undefined || day === undefined) return null;
  // Without a time it is put at noon.
  const date = new Date(year, month - 1, day, hour ?? 12, minute ?? 0, second ?? 0);
  const real = date.getMonth() === month - 1 && date.getDate() === day && date.getTime() <= now;
  return real ? date.getTime() : null;
}

/** Lets the person pick videos from the phone. Returns how many could not be added. */
export async function addFromPhone(db: Database, sessionId: string): Promise<number> {
  const picked = await launchImageLibraryAsync({ mediaTypes: ['videos'], allowsMultipleSelection: true });
  let failed = 0;
  for (const { uri, fileName: name } of picked.assets ?? []) {
    const fileName = `import_${randomUUID()}.mp4`;
    const file = videoFile(fileName);
    try {
      // The picker made its own copy. Moving it leaves none behind.
      await new File(uri).move(file);
      const info = await VideoTools.readClip(pathOf(file));
      await importClip(db, sessionId, describeFile(fileName, info.filmedAt ?? dateInName(name) ?? Date.now(), info));
    } catch {
      failed += 1;
      const copy = new File(uri);
      for (const left of [file, copy]) if (left.exists) left.delete();
    }
  }
  return failed;
}
