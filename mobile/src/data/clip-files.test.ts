import type { Database } from './database';
import { openForUse } from './database';
import * as library from './library';
import { testDatabase } from '../../test-support/database';

/** What is in the clips folder, and whether each video plays. */
const mockFiles = new Map<string, boolean>();

jest.mock('expo-file-system', () => {
  class File {
    name: string;
    size = 100;
    constructor(_folder: unknown, name: string) { this.name = name; }
    get uri() { return `file:///clips/${this.name}`; }
    get exists() { return mockFiles.has(this.name); }
    delete() { mockFiles.delete(this.name); }
  }
  class Directory {
    exists: boolean;
    constructor(_parent: unknown, name: string) { this.exists = name === 'clips'; }
    list() { return [...mockFiles.keys()].map((name) => new File(this, name)); }
  }
  return { File, Directory, Paths: {} };
});
jest.mock('@/modules/video-tools', () => ({
  __esModule: true,
  default: {
    readClip: async (path: string) => {
      if (!mockFiles.get(path.split('/').at(-1)!)) throw new Error('does not play');
      return { seconds: 15, width: 3840, height: 2160, rotation: 90 };
    },
  },
}));

let db: Database;
/** As a fresh opening of the app: tidying up runs only once each time. */
const openAgain = async (database = db) => {
  let recover: typeof import('./clip-files').recover | undefined;
  jest.isolateModules(() => {
    recover = jest.requireActual<typeof import('./clip-files')>('./clip-files').recover;
  });
  await recover?.(database);
};
const clip = (id: string) => ({
  id, fileName: `${id}.mp4`, startedAt: 1000, lengthMs: 15_000, width: 2160, height: 3840, bytes: 1, cutShort: false,
});
const left = () => [...mockFiles.keys()].sort();

beforeEach(async () => {
  mockFiles.clear();
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  db = testDatabase();
  await openForUse(db);
  await library.startRun(db, { runId: 'run', sessionId: 's', clipsExpected: 3, now: 1000, payer: null });
});

test('after a crash, finished clips are listed and the unfinished one is removed', async () => {
  await library.addClip(db, 'run', clip('run_1000'));
  mockFiles.set('run_1000.mp4', true).set('run_1000-0.jpg', true).set('run_1000-1.jpg.part', true);
  mockFiles.set('run_2000.mp4', true).set('run_3000.mp4', false);
  await openAgain();
  expect((await library.clipsOf(db, 's')).map(({ id, cutShort }) => [id, cutShort])).toEqual([
    ['run_1000', false],
    ['run_2000', true],
  ]);
  expect(left()).toEqual(['run_1000-0.jpg', 'run_1000.mp4', 'run_2000.mp4']);
});

test('a clip that cannot be read today gets another try before it is removed', async () => {
  const now = Date.now();
  mockFiles.set(`run_${now}.mp4`, false);
  await openAgain();
  expect(left()).toEqual([`run_${now}.mp4`]);
  mockFiles.set(`run_${now}.mp4`, true);
  await openAgain();
  expect(await library.recentClips(db)).toHaveLength(1);
});

test('a clip that was not listed while recording is found after a normal end', async () => {
  await library.addClip(db, 'run', clip('run_1000'));
  await library.endRun(db, 'run', 'complete', 9000);
  mockFiles.set('run_1000.mp4', true).set('run_2000.mp4', true);
  await openAgain();
  expect(await library.clipsOf(db, 's')).toHaveLength(2);
});

test('a clip that closed after its empty session went away gets a session again', async () => {
  await library.endRun(db, 'run', 'stopped', 9000);
  expect(await library.allSessions(db)).toEqual([]);
  mockFiles.set('run_2000.mp4', true);
  await openAgain();
  const [session] = await library.allSessions(db);
  expect(session).toMatchObject({ clips: 1, date: 2000 });
  expect(left()).toEqual(['run_2000.mp4']);
});

test('a clip that plays is kept when it cannot be listed, and listed next time', async () => {
  mockFiles.set('run_2000.mp4', true);
  const full = { ...db, runAsync: async () => { throw new Error('disk full'); } } as unknown as Database;
  await openAgain(full);
  expect(left()).toEqual(['run_2000.mp4']);
  await openAgain();
  expect(await library.recentClips(db)).toHaveLength(1);
});

test('unfinished copies of added videos are removed', async () => {
  mockFiles.set('import_abc.mp4', true).set('gone_1-0.jpg', true);
  await openAgain();
  expect(left()).toEqual([]);
  expect(await library.recentClips(db)).toEqual([]);
});
