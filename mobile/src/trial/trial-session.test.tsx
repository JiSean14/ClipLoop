import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { QUALITIES } from '@/recording/quality';
import type { Trial } from './files';
import type { Phone } from './runner';
import { TrialSession } from './trial-session';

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
      heat: 'normal', batteryPercent: 80, batteryCelsius: 30, charging: false, call: 'none',
    }),
    freeBytes: () => 50e9,
    record: () => new Promise(() => {}),
    readClip: () => Promise.reject(new Error('unused')),
    log: () => {},
  }),
}));

test('locking hides Pause and Stop until the screen is held', async () => {
  jest.useFakeTimers();
  const plan = { clipMs: 15_000, gapMs: 300_000, sessionMs: 3_600_000 };
  await render(
    <TrialSession plan={plan} quality={QUALITIES[0]} trial={{} as Trial} onDone={() => {}} />,
  );
  await fireEvent.press(screen.getByText('Lock'));
  expect(screen.queryByText('Stop')).toBeNull();
  expect(screen.queryByText('Pause')).toBeNull();

  const cover = screen.getByLabelText('Screen locked. Activate to unlock');
  await fireEvent.press(cover);
  expect(screen.queryByText('Stop')).toBeNull();
  await fireEvent(cover, 'longPress');
  expect(screen.getByText('Stop')).toBeTruthy();
  await act(async () => jest.clearAllTimers());
  jest.useRealTimers();
});
