import VideoTools, { type Measurements } from '@/modules/video-tools';
import { pathOf } from '@/recording/file-path';
import { videoFile } from './clip-files';
import type { Database } from './database';
import type { Clip } from './library';

/** Four digits are plenty, and keep the database small. */
const short = (measured: Measurements) =>
  JSON.stringify(measured, (_, value) => (typeof value === 'number' ? Math.round(value * 10000) / 10000 : value));

/** What a clip looks like over time, measured once. Null when the clip cannot be read. */
export async function measurementsOf(db: Database, clip: Clip): Promise<Measurements | null> {
  const row = await db.getFirstAsync<{ samples: string }>(
    'SELECT samples FROM clip_measurements WHERE clip_id = ?',
    [clip.id],
  );
  if (row) return JSON.parse(row.samples) as Measurements;
  const measured = await VideoTools.measureClip(pathOf(videoFile(clip.fileName))).catch(() => null);
  if (measured) {
    // Without it the next try only takes longer.
    await db
      .runAsync('INSERT OR REPLACE INTO clip_measurements (clip_id, samples) VALUES (?, ?)', [
        clip.id,
        short(measured),
      ])
      .catch(() => {});
  }
  return measured;
}
