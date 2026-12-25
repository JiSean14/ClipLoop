import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useState, type ReactNode } from 'react';
import { BackHandler } from 'react-native';

import { SMOOTHNESS_TEST, type Quality } from '@/recording/quality';
import type { Trial } from './files';
import type { Phone } from './runner';
import { TrialSession } from './trial-session';

let mockCall: 'none' | 'active' = 'none';

// The camera and the phone's sensors do not exist in a test.
const mockCamera = jest.fn();
const mockUseCamera = jest.fn();
const mockOutput = jest.fn();
jest.mock('react-native-vision-camera', () => ({
  Camera: (props: unknown) => {
    mockCamera(props);
    return null;
  },
  useCamera: (props: unknown) => mockUseCamera(props),
  useVideoOutput: (options: unknown) => {
    mockOutput(options);
    return {};
  },
}));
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

function Session({ quality }: { quality: Quality }) {
  const [lockOn, setLockOn] = useState(false);
  return (
    <TrialSession
      plan={plan}
      quality={quality}
      trial={{} as Trial}
      part={1}
      lockOn={lockOn}
      setLockOn={setLockOn}
      onDone={() => {}}
    />
  );
}

const unlockButton = () => screen.getByLabelText('Unlock the screen');
const wait = (ms: number) => act(async () => jest.advanceTimersByTime(ms));

beforeEach(async () => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  await render(<Session quality={SMOOTHNESS_TEST[0]} />);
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

test.each([
  ['A', 'standard', true, undefined, 3840],
  ['B', 'off', true, undefined, 3840],
  ['C', 'standard', false, undefined, 3840],
  ['D', 'off', false, undefined, 3840],
  ['E', 'standard', true, 35_000_000, 3840],
  ['F', 'standard', true, undefined, 1920],
])('setup %s gives the camera what its name says', async (letter, stabilisation, preview, bits, height) => {
  const quality = SMOOTHNESS_TEST.find(({ label }) => label.startsWith(letter));
  if (!quality) throw new Error(`No setup ${letter}`);
  await screen.unmount();
  jest.clearAllMocks();
  await render(<Session quality={quality} />);
  const [used, unused] = preview ? [mockCamera, mockUseCamera] : [mockUseCamera, mockCamera];
  expect(unused).not.toHaveBeenCalled();
  expect(used).toHaveBeenCalledWith(
    expect.objectContaining({
      constraints: [{ fps: 30 }, { videoStabilizationMode: stabilisation }],
    }),
  );
  expect(mockOutput).toHaveBeenCalledWith(
    expect.objectContaining({
      targetBitRate: bits,
      targetResolution: expect.objectContaining({ height }),
    }),
  );
});
