import '../../test-support/animations';

import { act, fireEvent, screen } from '@testing-library/react-native';
import { router, Stack } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { Alert, Text, type AlertButton } from 'react-native';

import { AccountProvider } from '@/account/use-account';
import AccountRoute from '@/app/account';
import MinutesRoute from '@/app/minutes';
import SignInRoute from '@/app/sign-in';
import { openForUse, type Database } from '@/data/database';
import { addClip, endRun, startRun } from '@/data/library';
import { testDatabase } from '../../test-support/database';
import { testServer } from '../../test-support/server';

let mockDb: Database;
const mockSafe = new Map<string, string>();
const mockPage = jest.fn();

jest.mock('expo-sqlite', () => ({ useSQLiteContext: () => mockDb }));
jest.mock('expo-sqlite/kv-store', () => ({ __esModule: true, default: { getItemSync: () => null } }));
jest.mock('expo-crypto', () => ({ randomUUID: () => crypto.randomUUID(), CryptoDigestAlgorithm: {} }));
jest.mock('expo-secure-store', () => ({
  getItemAsync: async (key: string) => mockSafe.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => void mockSafe.set(key, value),
  deleteItemAsync: async (key: string) => void mockSafe.delete(key),
}));
jest.mock('react-native-vision-camera', () => ({}));
jest.mock('@/modules/video-tools', () => ({}));
jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: async () => mockPage() }));
jest.mock('@/account/server', () => ({
  ...jest.requireActual<object>('@/account/server'),
  server: { url: 'https://test.example', key: 'public' },
}));

const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
const realFetch = globalThis.fetch;
const realTimeout = globalThis.setTimeout;
const settle = () => act(async () => { await jest.advanceTimersByTimeAsync(200); });
const press = async (label: string) => {
  await fireEvent.press(screen.queryAllByLabelText(label).at(-1) ?? screen.getAllByText(label).at(-1)!);
  await settle();
};
const answer = async (label: string) => {
  const buttons = alert.mock.lastCall?.[2] as AlertButton[];
  await act(async () => { buttons.find(({ text }) => text === label)?.onPress?.(); });
  await settle();
};

let world: ReturnType<typeof testServer>['world'];
const open = async (initialUrl: string, usedMinutes = 0) => {
  mockDb = testDatabase();
  await openForUse(mockDb);
  if (usedMinutes > 0) {
    const now = Date.now();
    await startRun(mockDb, {
      runId: 'r', sessionId: 's', clipsExpected: 1, now, payer: { owner: 'guest', unlimited: false },
    });
    await addClip(mockDb, 'r', {
      id: 'c', fileName: 'c.mp4', startedAt: now, lengthMs: usedMinutes * 60_000, width: 1, height: 1, bytes: 1, cutShort: false,
    });
    await endRun(mockDb, 'r', 'complete', now);
  }
  await renderRouter(
    {
      _layout: () => (<AccountProvider><Stack /></AccountProvider>),
      index: () => <Text>Camera screen</Text>,
      account: AccountRoute,
      minutes: MinutesRoute,
      'sign-in': SignInRoute,
    },
    { initialUrl },
  );
  await settle();
};

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockSafe.clear();
  const made = testServer(Date.now);
  world = made.world;
  globalThis.fetch = made.fetch as typeof globalThis.fetch;
});
afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
  globalThis.fetch = realFetch;
});

test('signing in with an email code, after a wrong one', async () => {
  await open('/account', 3);
  expect(screen.getByText('2 min left')).toBeTruthy();
  expect(screen.queryByText('Sign out')).toBeNull();
  await press('Sign in');
  await press('Continue with email');
  await fireEvent.changeText(screen.getByLabelText('Email address'), 'ana@example.com');
  await press('Send code');
  await fireEvent.changeText(screen.getByLabelText('6-digit code'), '00 00-00');
  await press('Sign in');
  expect(screen.getByText("That code didn't work. Check it or send a new one.")).toBeTruthy();
  await press('Send a new code');
  await fireEvent.changeText(screen.getByLabelText('6-digit code'), '123456');
  await press('Sign in');
  expect(screen.getByText('Signed in as ana@example.com')).toBeTruthy();
  expect(screen.getByText('7 min left')).toBeTruthy();
});

test('without internet or after closing the Google page, signing in can be tried again', async () => {
  mockPage.mockResolvedValue({ type: 'cancel' });
  await open('/sign-in');
  await press('Continue with Google');
  // The one-time proof is really worked out, which takes real time.
  for (let tries = 0; tries < 200 && mockPage.mock.calls.length === 0; tries++) {
    await act(() => new Promise<void>((done) => { realTimeout(done, 10); }));
  }
  expect(mockPage).toHaveBeenCalled();
  await settle();
  expect(screen.getByText('Continue without an account')).toBeTruthy();
  await press('Continue with email');
  await fireEvent.changeText(screen.getByLabelText('Email address'), 'ana@example.com');
  world.trouble = () => 'offline';
  await press('Send code');
  expect(screen.getByText('Connect to the internet to sign in.')).toBeTruthy();
  world.trouble = null;
  await press('Send code');
  expect(screen.getByText('Enter the code')).toBeTruthy();
});

test('Get minutes offers five more to a guest, and says when the internet is missing', async () => {
  world.trouble = () => 'offline';
  await open('/minutes', 5);
  expect(screen.getByText('0 min left')).toBeTruthy();
  expect(screen.getByText('Sign in for 5 more free minutes')).toBeTruthy();
  expect(screen.getByText('Connect to the internet to get more minutes.')).toBeTruthy();
});

test('deleting an account asks first, says when it did not work, and leaves a guest', async () => {
  await open('/account');
  await press('Sign in');
  await press('Continue with email');
  await fireEvent.changeText(screen.getByLabelText('Email address'), 'ana@example.com');
  await press('Send code');
  await fireEvent.changeText(screen.getByLabelText('6-digit code'), '123456');
  await press('Sign in');
  await press('Delete account');
  expect(world.people.size).toBe(1);
  expect(alert.mock.lastCall?.[1]).toContain("You'll lose your remaining minutes");
  world.trouble = () => 'offline';
  await answer('Delete');
  expect(alert.mock.lastCall?.[0]).toBe('Not deleted yet');
  expect(screen.getByText('Signed in as ana@example.com')).toBeTruthy();
  world.trouble = null;
  await press('Delete account');
  await answer('Delete');
  expect(world.people.size).toBe(0);
  expect(screen.getByText('Sign in')).toBeTruthy();
  expect(screen.queryByText('Delete account')).toBeNull();
});

test('a guest the server knows can sign out of nothing, but can delete its data', async () => {
  await open('/account');
  expect(screen.queryByText('Delete my data')).toBeNull();
  await press('Get minutes');
  expect(world.people.size).toBe(1);
  await act(async () => router.back());
  await settle();
  expect(screen.queryByText('Sign out')).toBeNull();
  await press('Delete my data');
  await answer('Delete');
  expect(world.people.size).toBe(0);
});

test('trouble on Get minutes goes away after signing in', async () => {
  world.trouble = () => 'offline';
  await open('/minutes');
  world.trouble = null;
  await press('Sign in for 5 more free minutes');
  await press('Continue with email');
  await fireEvent.changeText(screen.getByLabelText('Email address'), 'ana@example.com');
  await press('Send code');
  await fireEvent.changeText(screen.getByLabelText('6-digit code'), '123456');
  await press('Sign in');
  expect(screen.getByText('10 min left')).toBeTruthy();
  expect(screen.queryByText('Connect to the internet to get more minutes.')).toBeNull();
});
