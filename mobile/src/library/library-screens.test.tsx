import '../../test-support/animations';

import { act, fireEvent, screen } from '@testing-library/react-native';
import { Stack } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import type { ReactNode } from 'react';
import { Alert, BackHandler, Text, type AlertButton } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import EditRoute from '@/app/sessions/[id]/edit';
import SessionRoute from '@/app/sessions/[id]/index';
import MoveClips from '@/app/move';
import type { Database } from '@/data/database';
import { openForUse } from '@/data/database';
import { allSessions, clipsOf, countMissed, createSession, endRun, importClip, startRun } from '@/data/library';
import { dayWords } from '@/format';
import { SessionsScreen } from '@/library/sessions-screen';
import { testDatabase } from '../../test-support/database';

let mockDb: Database;
const mockDeleted = jest.fn();
const mockCreate = jest.fn();
const mockCut = jest.fn();

jest.mock('expo-sqlite', () => ({ useSQLiteContext: () => mockDb }));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'made-new' }));
jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: jest.fn() }));
jest.mock('expo-media-library', () => ({
  requestPermissionsAsync: async () => ({ granted: true }),
  Asset: { create: (uri: string) => mockCreate(uri) },
}));
jest.mock('@/data/clip-files', () => ({
  deleteFiles: (clips: { id: string }[]) => mockDeleted(clips.map(({ id }) => id)),
  videoFile: (name: string) => ({ uri: `file:///${name}`, exists: true, size: 100e6 }),
  turnedFile: (name: string) => ({ uri: `file:///cache/${name}`, exists: false, size: 100e6 }),
  stillOf: async () => null,
  extraTurn: (turns: number) => turns * 90,
}));
const mockSpace = { bytes: 200e9 };
jest.mock('expo-file-system', () => ({
  File: class {},
  Paths: { get availableDiskSpace() { return mockSpace.bytes; } },
}));
jest.mock('@/modules/video-tools', () => ({
  __esModule: true,
  default: { cutClip: async (...all: unknown[]) => mockCut(...all) },
}));
jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual<object>('react-native-safe-area-context'),
  SafeAreaView: ({ children }: { children: ReactNode }) => children,
}));

const settle = () => act(async () => { await jest.advanceTimersByTimeAsync(100); });
const press = async (label: string | RegExp) => {
  await fireEvent.press(screen.queryAllByLabelText(label)[0] ?? screen.getAllByText(label)[0]);
  await settle();
};
const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
/** Taps a button in the last question asked. */
const answer = async (label: string) => {
  const buttons = alert.mock.lastCall?.[2] as AlertButton[];
  await act(async () => { buttons.find(({ text }) => text === label)?.onPress?.(); });
  await settle();
};
const open = async (initialUrl: string) => {
  await renderRouter(
    {
      _layout: () => (<GestureHandlerRootView><Stack /></GestureHandlerRootView>),
      index: () => <Text>Camera screen</Text>,
      'sessions/index': SessionsScreen,
      'sessions/[id]/index': SessionRoute,
      'sessions/[id]/edit': EditRoute,
      move: MoveClips,
    },
    { initialUrl },
  );
  await settle();
};
const noon = new Date(2026, 5, 1, 12).getTime();
const clip = (id: string, minute: number) => ({
  id, fileName: `${id}.mp4`, startedAt: noon + minute * 60_000, lengthMs: 15_000,
  width: 2160, height: 3840, bytes: 1e8, cutShort: false,
});

beforeEach(async () => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockCreate.mockReset();
  mockDb = testDatabase();
  await openForUse(mockDb);
  await createSession(mockDb, 'yoga', 'Yoga', noon);
  await createSession(mockDb, 'gym', 'Gym', noon - 1);
  for (const [id, minute] of [['a', 0], ['b', 5], ['c', 10]] as const) await importClip(mockDb, 'yoga', clip(id, minute));
});

afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
});

const ids = async (session: string) => (await clipsOf(mockDb, session)).map(({ id }) => id);

test('deleting asks first, and removes only the ticked clips', async () => {
  await open('/sessions/yoga');
  await press('Select the clip from 12:05:00');
  await press('Delete');
  expect(await ids('yoga')).toEqual(['a', 'b', 'c']);
  await answer('Delete');
  expect(await ids('yoga')).toEqual(['a', 'c']);
  expect(mockDeleted).toHaveBeenCalledWith(['b']);
  expect(screen.queryByText('Compile 1')).toBeNull();
});

test('ticked clips move to another session', async () => {
  await open('/sessions/yoga');
  await press('Select the clip from 12:00:00');
  await press('Move');
  await press('Gym');
  expect(await ids('gym')).toEqual(['a']);
  expect(await ids('yoga')).toEqual(['b', 'c']);
  expect(mockDeleted).not.toHaveBeenCalled();
});

test('a save that fails half way keeps the rest ticked and deletes nothing', async () => {
  mockCreate.mockResolvedValueOnce({}).mockRejectedValueOnce(new Error('full'));
  await open('/sessions/yoga');
  await press('Select all');
  await press('Save');
  expect(alert.mock.lastCall?.[0]).toBe('1 of 3 clips saved.');
  expect(screen.getByText('2 selected')).toBeTruthy();
  expect(await ids('yoga')).toHaveLength(3);
  expect(mockDeleted).not.toHaveBeenCalled();
});

test('after saving, copies are deleted only when asked, and turned clips are saved turned', async () => {
  mockCreate.mockResolvedValue({});
  await mockDb.runAsync("UPDATE clips SET quarter_turns = 1 WHERE id = 'a'", []);
  await open('/sessions/yoga');
  await press('Select the clip from 12:00:00');
  await press('Save');
  expect(mockCut).toHaveBeenCalledWith(expect.stringContaining('a.mp4'), expect.anything(), 0, 16_000, 90);
  expect(mockCreate).toHaveBeenCalledWith('file:///cache/a-1.mp4');
  expect(await ids('yoga')).toHaveLength(3);
  await answer('Delete copies');
  expect(await ids('yoga')).toEqual(['b', 'c']);
});

test('deleting a session takes its clips and returns to the list', async () => {
  await open('/sessions');
  await press(/^Yoga, 3 clips/);
  await press('Edit session');
  await press('Delete session');
  await answer('Delete');
  expect((await allSessions(mockDb)).map(({ id }) => id)).toEqual(['gym']);
  expect(mockDeleted).toHaveBeenCalledWith(['a', 'b', 'c']);
  expect(screen.getByText('Recent clips')).toBeTruthy();
});

test('an empty session offers ways to fill it', async () => {
  await open('/sessions/gym');
  expect(screen.getByText('Record into this session')).toBeTruthy();
  expect(screen.getByText('Add videos from this device')).toBeTruthy();
  expect(screen.queryByText('Suggested edit')).toBeNull();
});

test('a full phone gets no half copy in its gallery', async () => {
  mockSpace.bytes = 150e6;
  await open('/sessions/yoga');
  await press('Select the clip from 12:00:00');
  await press('Save');
  mockSpace.bytes = 200e9;
  expect(mockCreate).not.toHaveBeenCalled();
  expect(await ids('yoga')).toHaveLength(3);
});

test('clips the camera missed are told on the session', async () => {
  await startRun(mockDb, { runId: 'r', sessionId: 'yoga', clipsExpected: 12, now: 1, payer: null });
  await endRun(mockDb, 'r', 'complete', 2);
  await countMissed(mockDb, 'r', 11);
  await open('/sessions/yoga');
  expect(screen.getByText('11 clips could not be recorded. Another app may have used the camera.')).toBeTruthy();
  await press('Close this message');
  expect(screen.queryByText(/could not be recorded/)).toBeNull();
});

test('a typed name is kept when going Back', async () => {
  await open('/sessions/yoga');
  await press('Edit session');
  await fireEvent.changeText(screen.getByLabelText('Session name'), 'Evening flow');
  await press('Back');
  expect((await allSessions(mockDb)).map(({ name }) => name)).toContain('Evening flow');
});

test('"All" spreads every session out, and the arrow or Back closes it again', async () => {
  await open('/sessions');
  await press('All');
  expect(screen.getByText('All sessions')).toBeTruthy();
  expect(screen.queryByLabelText('Camera')).toBeNull();
  for (const { name } of await allSessions(mockDb)) if (name) expect(screen.getByLabelText(`Edit ${name}`)).toBeTruthy();
  await press('Back to Sessions');
  expect(screen.queryByText('All sessions')).toBeNull();
  expect(screen.getByLabelText('Camera')).toBeTruthy();
});

test('Back leaves a session opened from "All" alone, and closes "All" once that is in front again', async () => {
  const listeners: Parameters<typeof BackHandler.addEventListener>[1][] = [];
  const listen = jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_, listener) => {
    listeners.push(listener);
    return { remove: () => void listeners.splice(listeners.indexOf(listener), 1) };
  });
  const back = () => act(async () => void [...listeners].reverse().some((listener) => listener({} as never)));
  await open('/sessions');
  await press('All');
  await press('Yoga, 3 clips');
  expect(screen.getByText('Select clips')).toBeTruthy();
  await back();
  await settle();
  expect(screen.queryByText('Select clips')).toBeNull();
  expect(screen.getByText('All sessions')).toBeTruthy();
  await back();
  await settle();
  expect(screen.queryByText('All sessions')).toBeNull();
  listen.mockRestore();
});

test('recent clips stand under their dates', async () => {
  await open('/sessions');
  expect(screen.getAllByText(dayWords(noon, Date.now())).length).toBeGreaterThan(0);
});
