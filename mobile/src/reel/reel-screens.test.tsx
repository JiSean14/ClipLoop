import '../../test-support/animations';

import { act, fireEvent, screen } from '@testing-library/react-native';
import { Stack } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import type { ReactNode } from 'react';
import { Alert, Text, type AlertButton } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import ReelRoute from '@/app/reel';
import { openForUse, type Database } from '@/data/database';
import { createSession, importClip } from '@/data/library';
import { testDatabase } from '../../test-support/database';

let mockDb: Database;
const mockTools = {
  joinClips: jest.fn(),
  makeReel: jest.fn(),
  measureClip: jest.fn(),
  reelProgress: jest.fn(),
  stopWork: jest.fn(),
};
const mockCreate = jest.fn();
const mockShare = jest.fn();
const mockRemoveReel = jest.fn();
const mockSpace = { bytes: 50e9 };

jest.mock('expo-sqlite', () => ({ useSQLiteContext: () => mockDb }));
jest.mock('expo-crypto', () => ({ randomUUID: () => `new-${Math.random()}` }));
jest.mock('expo-image-picker', () => ({}));
jest.mock('expo-keep-awake', () => ({ useKeepAwake: () => {} }));
jest.mock('expo-sharing', () => ({ shareAsync: (uri: string) => mockShare(uri) }));
jest.mock('expo-media-library', () => ({
  requestPermissionsAsync: async () => ({ granted: true }),
  Asset: { create: (uri: string) => mockCreate(uri) },
}));
jest.mock('expo-file-system', () => ({
  File: class { size = 1e6; uri: string; constructor(uri: string) { this.uri = uri; } },
  Paths: { get availableDiskSpace() { return mockSpace.bytes; } },
}));
jest.mock('expo-video', () => {
  const player = () => ({
    play: () => {}, pause: () => {}, release: () => {}, replaceAsync: async () => {}, addListener: () => {}, currentTime: 0,
  });
  return { VideoView: () => null, createVideoPlayer: player, useVideoPlayer: player };
});
jest.mock('@/data/clip-files', () => ({
  videoFile: (name: string) => ({ uri: `file:///clips/${name}` }),
  newReelFile: () => ({ uri: 'file:///cache/reel.mp4' }),
  removeReel: (uri: string) => mockRemoveReel(uri),
  stillOf: async () => null,
  extraTurn: (turns: number) => (turns % 4) * 90,
}));
jest.mock('@/modules/video-tools', () => ({ __esModule: true, get default() { return mockTools; } }));
jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual<object>('react-native-safe-area-context'),
  SafeAreaView: ({ children }: { children: ReactNode }) => children,
}));

const settle = () => act(async () => { await jest.advanceTimersByTimeAsync(600); });
const press = async (label: string | RegExp) => {
  await fireEvent.press(screen.queryAllByLabelText(label)[0] ?? screen.getAllByText(label)[0]);
  await settle();
};
const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
const answer = async (label: string) => {
  const buttons = alert.mock.lastCall?.[2] as AlertButton[];
  await act(async () => { buttons.find(({ text }) => text === label)?.onPress?.(); });
  await settle();
};
const open = async (query: string) => {
  await renderRouter(
    {
      _layout: () => (<GestureHandlerRootView><Stack /></GestureHandlerRootView>),
      index: () => <Text>Session clips</Text>,
      reel: ReelRoute,
    },
    { initialUrl: `/reel?${query}` },
  );
  await settle();
};
const noon = new Date(2026, 5, 1, 12).getTime();
const good = (from = 0) => {
  const same = (value: number) => Array.from({ length: 150 }, () => value);
  return {
    atMs: same(0).map((_, index) => index * 100), light: same(from), sharp: same(0.6), shiftX: same(0),
    shiftY: same(0), movement: same(0.02), sound: same(0.1),
  };
};

beforeEach(async () => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockSpace.bytes = 50e9;
  mockTools.joinClips.mockResolvedValue(true);
  mockTools.makeReel.mockResolvedValue(undefined);
  mockTools.measureClip.mockImplementation(async () => good(0.5));
  mockTools.reelProgress.mockResolvedValue(0.4);
  mockTools.stopWork.mockResolvedValue(undefined);
  mockDb = testDatabase();
  await openForUse(mockDb);
  await createSession(mockDb, 'yoga', 'Yoga', noon);
  await createSession(mockDb, 'gym', 'Gym', noon - 1);
  for (const [session, id, minute] of [['yoga', 'a', 0], ['yoga', 'b', 5], ['yoga', 'c', 10], ['gym', 'g', 20]] as const) {
    await importClip(mockDb, session, {
      id, fileName: `${id}.mp4`, startedAt: noon + minute * 60_000, lengthMs: 15_000,
      width: 2160, height: 3840, bytes: 1e8, cutShort: false,
    });
  }
});

afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
});

test('whole clips are joined in time order without encoding', async () => {
  await open('ids=c,a');
  await press('Make reel');
  expect(mockTools.joinClips).toHaveBeenCalledWith(['/clips/a.mp4', '/clips/c.mp4'], '/cache/reel.mp4', 0, expect.any(Number));
  expect(mockTools.makeReel).not.toHaveBeenCalled();
  await press('Save to Photos');
  expect(mockCreate).toHaveBeenCalledWith('file:///cache/reel.mp4');
  expect(screen.getByText('Saved to Photos')).toBeTruthy();
});

test('an edit is trimmed, ordered and turned, and Undo steps back', async () => {
  await open('ids=a,b');
  const end = screen.getByLabelText('End of the clip');
  await fireEvent(end, 'accessibilityAction', { nativeEvent: { actionName: 'decrement' } });
  await settle();
  expect(screen.getByText('Using 14.5 of 15 sec')).toBeTruthy();
  await press('Later');
  await press('Rotate');
  await press('Rotate reel');
  await press('Undo');
  await press('Make reel');
  expect(mockTools.joinClips).not.toHaveBeenCalled();
  expect(mockTools.makeReel).toHaveBeenCalledWith(
    [
      { path: '/clips/b.mp4', fromMs: 0, toMs: 15_000, turn: 0 },
      { path: '/clips/a.mp4', fromMs: 0, toMs: 14_500, turn: 90 },
    ],
    '/cache/reel.mp4', 2160, 3840, expect.any(Number),
  );
});

test('clips from another session can be added, and one taken out', async () => {
  await open('ids=a');
  await press('Add clips');
  await press('Select the clip from 12:20:00');
  await press('Add 1 clip');
  expect(screen.getByLabelText('Clip 2 of 2, 15 sec')).toBeTruthy();
  expect(screen.getByText('Preview 0:30')).toBeTruthy();
  await press('Remove');
  expect(screen.queryByLabelText('Clip 2 of 2, 15 sec')).toBeNull();
});

test('leaving asks first, and keeps the edit when told to', async () => {
  await open('ids=a,b');
  await press('Back');
  expect(alert.mock.lastCall?.[0]).toBe('Discard this edit?');
  await answer('Keep editing');
  expect(screen.getByText('Compile')).toBeTruthy();
  await press('Back');
  await answer('Discard');
  expect(screen.queryByText('Compile')).toBeNull();
  expect(screen.getByText('Session clips')).toBeTruthy();
});

test('back from the preview returns to the edit without a question', async () => {
  await open('ids=a,b');
  await press(/^Preview/);
  expect(screen.getByText('Clip 1 of 2')).toBeTruthy();
  await press('Next clip');
  expect(screen.getByText('Clip 2 of 2')).toBeTruthy();
  await press('Close the preview');
  expect(alert).not.toHaveBeenCalled();
  expect(screen.getByLabelText('Clip 2 of 2, 15 sec').props.accessibilityState.selected).toBe(true);
});

test('a reel that is not saved asks before it goes, also after sharing', async () => {
  await open('ids=a,b');
  await press('Make reel');
  await press('Back');
  expect(alert.mock.lastCall?.[0]).toBe('Discard this reel?');
  await press('Share');
  await press('Back');
  // The phone does not tell whether sharing was called off.
  expect(alert.mock.lastCall?.[1]).toBe('It is not saved on this phone yet.');
  await answer('Discard');
  expect(screen.getByText('Session clips')).toBeTruthy();
  // The other app may still be reading it.
  expect(mockRemoveReel).not.toHaveBeenCalled();
});

test('a saved reel can be left, and its copy in the app goes', async () => {
  await open('ids=a,b');
  await press('Make reel');
  await press('Save to Photos');
  await press('Back');
  expect(alert).not.toHaveBeenCalled();
  expect(mockRemoveReel).toHaveBeenCalledWith('file:///cache/reel.mp4');
});

test('clips that cannot be copied are encoded instead', async () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  mockTools.joinClips.mockRejectedValue(new Error('Unsupported kind of sound'));
  await open('ids=a,b');
  await press('Make reel');
  expect(mockTools.makeReel).toHaveBeenCalled();
  expect(screen.getByText('Your reel')).toBeTruthy();
  warn.mockRestore();
});

test('progress, Cancel, and a failure that can be tried again', async () => {
  let fail: (error: Error) => void = () => {};
  mockTools.joinClips.mockImplementation(() => new Promise((_, reject) => { fail = reject; }));
  await open('ids=a,b');
  await press('Make reel');
  expect(screen.getByText('Making your reel, 40%')).toBeTruthy();
  await press('Cancel');
  expect(mockTools.stopWork).toHaveBeenCalled();
  expect(screen.getByText('Compile')).toBeTruthy();

  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  mockTools.makeReel.mockRejectedValueOnce(new Error('Broken'));
  await press('Make reel');
  await act(async () => fail(new Error('Broken')));
  await settle();
  expect(screen.getByText("Your reel couldn't be made. Your clips are safe.")).toBeTruthy();
  mockTools.joinClips.mockResolvedValue(true);
  await press('Try again');
  expect(screen.getByText('Your reel')).toBeTruthy();
  warn.mockRestore();
});

test('a full phone says how much to free up', async () => {
  mockSpace.bytes = 100e6;
  await open('ids=a,b');
  await press('Make reel');
  expect(screen.getByText('Free up 310 MB to make this reel.')).toBeTruthy();
  expect(mockTools.joinClips).not.toHaveBeenCalled();
});

test('a suggested edit from the session it was opened from', async () => {
  mockTools.measureClip.mockImplementation(async (path: string) => good(path.includes('/b') ? 0.02 : 0.5));
  await open('session=yoga');
  expect(screen.getByText('Using 3 clips from 1 session')).toBeTruthy();
  await press(/^Yoga/);
  expect(screen.getByText('Choose at least one session.')).toBeTruthy();
  await press(/^Gym/);
  expect(screen.getByText('Needs at least 3 clips.')).toBeTruthy();
  await press(/^Yoga/);
  expect(screen.getByText('Using 4 clips from 2 sessions')).toBeTruthy();
  await press('15 sec');
  await press('Make suggested edit');
  expect(screen.getByText('We chose 3 of 4 clips. 1 was too dark, blurry or shaky.')).toBeTruthy();
  expect(screen.getByText('Preview 0:15')).toBeTruthy();
  // The person has the last word about what was left out.
  await press('See 1 clip left out');
  expect(screen.getByText('Too dark')).toBeTruthy();
  expect(screen.getByText('0:15')).toBeTruthy();
  expect(screen.queryByText('12:05')).toBeNull();
  await press('Add the clip from 12:05:00');
  expect(screen.getByText('Added')).toBeTruthy();
  await press('Back');
  expect(screen.getByLabelText('Clip 2 of 4, 5 sec').props.accessibilityState.selected).toBe(true);
  expect(screen.getByText('Preview 0:20')).toBeTruthy();
  await press('Undo');
  expect(screen.getByText('Preview 0:15')).toBeTruthy();
  // Measured once: the next edit reads it from the database.
  expect(await mockDb.getAllAsync('SELECT clip_id FROM clip_measurements')).toHaveLength(4);
});

test('looking through clips can be cancelled', async () => {
  mockTools.measureClip.mockImplementation(() => new Promise(() => {}));
  await open('session=yoga');
  await press('Make suggested edit');
  expect(screen.getByText('Looking through your clips, 1 of 3')).toBeTruthy();
  await press('Cancel');
  expect(mockTools.stopWork).toHaveBeenCalled();
  expect(screen.getByText('Make suggested edit')).toBeTruthy();
});
