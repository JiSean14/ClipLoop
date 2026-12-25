import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { BackHandler } from 'react-native';

import { QUALITIES } from '@/recording/quality';
import type { Trial } from './files';
import type { Phone } from './runner';
import { TrialSession } from './trial-session';

let mockCall: 'none' | 'active' = 'none';

// The camera and the phone's sensors do not exist in a test.
jest.mock('react-native-vision-camera', () => ({ Camera: () => null, useVideoOutput: () => ({}) }));
jest.mock('expo-keep-awake', () => ({ useKeepAwake: () => {} }));
jest.mock('expo-brightness', () => ({
  setBrightnessAsync: async () => {},
  restoreSystemBrightnessAsync: async () => {},
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: ReactNode }) => children,
}));
jest.mock('./phone', () => ({
  realPhone: (): Phone => ({
    now: () => Date.now(),
    read: () => ({
      heat: 'normal', batteryPercent: 80, batteryCelsius: 30, charging: false, call: mockCall,
    }),
    freeBytes: () => 50e9,
    record: () => new Promise(() => {}),
    readClip: () => Promise.reject(new Error('unused')),
    log: () => {},
  }),
}));

const plan = { clipMs: 15_000, gapMs: 300_000, sessionMs: 3_600_000 };
const unlockButton = () => screen.getByLabelText('Unlock the screen');
const wait = (ms: number) => act(async () => jest.advanceTimersByTime(ms));

beforeEach(async () => {
  jest.useFakeTimers();
  await render(
    <TrialSession plan={plan} quality={QUALITIES[0]} trial={{} as Trial} part={1} onDone={() => {}} />,
  );
  await fireEvent.press(screen.getByText('Lock'));
});
afterEach(() => {
  mockCall = 'none';
  jest.clearAllTimers();
  jest.useRealTimers();
});

test('while locked, Pause and Stop are gone and a short touch does not unlock', async () => {
  expect(screen.queryByText('Stop')).toBeNull();
  expect(screen.queryByText('Pause')).toBeNull();
  await fireEvent(unlockButton(), 'pressIn');
  await wait(1000);
  await fireEvent(unlockButton(), 'pressOut');
  await wait(2000);
  expect(screen.queryByText('Stop')).toBeNull();
});

test('holding for a second and a half unlocks', async () => {
  await fireEvent(unlockButton(), 'pressIn');
  await wait(1500);
  expect(screen.getByText('Stop')).toBeTruthy();
});

test('a screen reader can unlock without holding', async () => {
  await fireEvent(unlockButton(), 'accessibilityAction', {
    nativeEvent: { actionName: 'activate' },
  });
  expect(screen.getByText('Stop')).toBeTruthy();
});

test('a call shows Resume, and the lock returns after it', async () => {
  mockCall = 'active';
  await wait(500);
  expect(screen.getByText('Stop')).toBeTruthy();
  mockCall = 'none';
  await fireEvent.press(screen.getByText('Resume'));
  expect(unlockButton()).toBeTruthy();
  expect(screen.queryByText('Stop')).toBeNull();
});

test('the back button does nothing while locked', async () => {
  const listen = jest.spyOn(BackHandler, 'addEventListener');
  await fireEvent(unlockButton(), 'accessibilityAction', { nativeEvent: { actionName: 'activate' } });
  await fireEvent.press(screen.getByText('Lock'));
  const handler = listen.mock.calls.at(-1)?.[1];
  expect(handler?.({} as Parameters<typeof handler>[0])).toBe(true);
  listen.mockRestore();
});
