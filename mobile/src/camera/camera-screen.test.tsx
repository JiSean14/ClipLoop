import '../../test-support/animations';

import { act, fireEvent, screen } from '@testing-library/react-native';
import { Stack } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import type { ReactNode } from 'react';
import { Text } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import type { AccountState } from '@/account/account';
import { CameraScreen } from '@/camera/camera-screen';
import { camera as cameraState } from '@/camera/run';
import type { Database } from '@/data/database';
import { openForUse } from '@/data/database';
import { allSessions, clipsOf } from '@/data/library';
import { loadSetup } from '@/data/setup';
import { testDatabase } from '../../test-support/database';

let mockDb: Database;
const mockAccount: { account: unknown; state: Partial<AccountState> | null } = { account: null, state: null };
const mockPhone = {
  allowed: true, microphone: true, answer: true, freeBytes: 90e9, battery: 0.8, call: 'none', held: 'up', openRecordings: 0, stopWorks: true,
};
const mockCamera = jest.fn();
const mockOutput = jest.fn();

jest.mock('expo-sqlite', () => ({ useSQLiteContext: () => mockDb }));
jest.mock('@/account/use-account', () => ({ useAccount: () => mockAccount }));
jest.mock('expo-keep-awake', () => ({ useKeepAwake: () => {} }));
jest.mock('expo-crypto', () => ({ randomUUID: () => `id-${Math.random().toString(36).slice(2)}` }));
jest.mock('expo-brightness', () => ({
  setBrightnessAsync: async () => {}, restoreSystemBrightnessAsync: async () => {},
}));
jest.mock('expo-battery', () => ({
  BatteryState: { CHARGING: 2, FULL: 3 },
  usePowerState: () => ({ batteryLevel: mockPhone.battery, batteryState: 1 }),
}));
jest.mock('expo-file-system', () => ({
  Paths: { get availableDiskSpace() { return mockPhone.freeBytes; } },
  Directory: class { exists = true; },
  File: class { uri = 'file:///clip'; exists = true; size = 118e6; },
}));
jest.mock('@/modules/video-tools', () => ({
  __esModule: true,
  default: {
    readPhone: () => ({ heat: 'normal', batteryPercent: 80, batteryCelsius: 30, charging: false, call: mockPhone.call }),
    readClip: async () => ({
      seconds: 14.98, width: 3840, height: 2160, rotation: 90, videoType: 'video/avc', hasSound: true,
      framesPerSecond: 30, longestGapMs: 33, unevenPictures: 0, steadyFramesPerSecond: 30, lostPictures: 0,
    }),
    makePicture: async () => {},
  },
}));
jest.mock('react-native-vision-camera', () => {
  const { useState } = jest.requireActual<typeof import('react')>('react');
  const device = {
    hasTorch: true, supportsFPS: () => true, minZoom: 0.6, maxZoom: 8,
    getSupportedResolutions: () => [{ width: 3840, height: 2160 }],
  };
  const usePermission = (allowed: boolean) => {
    const [state, setState] = useState(allowed ? 'yes' : 'unasked');
    return {
      hasPermission: state === 'yes',
      canRequestPermission: state === 'unasked',
      requestPermission: async () => { setState(mockPhone.answer ? 'yes' : 'no'); return mockPhone.answer; },
    };
  };
  return {
    useOrientation: () => mockPhone.held,
    useCameraPermission: () => usePermission(mockPhone.allowed),
    useMicrophonePermission: () => usePermission(mockPhone.allowed && mockPhone.microphone),
    useCameraDevice: () => device,
    // Reaches 60 frames, but not at 4K.
    VisionCamera: {
      createVideoOutput: (options: unknown) => options,
      resolveConstraints: async (_: unknown, [{ output }]: [{ output: { targetResolution: { width: number } } }]) => ({
        selectedFPS: output.targetResolution.width > 1080 ? 30 : 60,
      }),
    },
    Camera: (props: unknown) => { mockCamera(props); return null; },
    useVideoOutput: (options: unknown) => {
      mockOutput(options);
      return {
        createRecorder: async ({ maxDuration }: { maxDuration: number }) => {
          let finish = () => {};
          return {
            startRecording: async (done: (path: string, reason: string) => void) => {
              if (mockPhone.openRecordings > 0) throw new Error('CRASH: two recordings');
              mockPhone.openRecordings += 1;
              finish = () => { mockPhone.openRecordings -= 1; finish = () => {}; done('clip', 'end'); };
              setTimeout(() => finish(), maxDuration * 1000);
            },
            stopRecording: async () => { if (mockPhone.stopWorks) finish(); },
          };
        },
      };
    },
  };
});
jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual<object>('react-native-safe-area-context'),
  SafeAreaView: ({ children }: { children: ReactNode }) => children,
}));

const wait = async (ms: number) => {
  const step = ms > 60_000 ? 10_000 : 1000;
  for (let left = ms; left > 0; left -= step) {
    await act(async () => { await jest.advanceTimersByTimeAsync(Math.min(left, step)); });
  }
};
const press = async (label: string) => {
  await fireEvent.press(screen.queryByLabelText(label) ?? screen.getByText(label));
  await wait(50);
};
const open = async () => {
  await renderRouter({
    _layout: () => (
      <GestureHandlerRootView>
        <Stack />
      </GestureHandlerRootView>
    ),
    index: CameraScreen,
    'sessions/index': () => <Text>All sessions</Text>,
    'sessions/[id]/index': () => <Text>Session clips</Text>,
    account: () => <Text>Account screen</Text>,
    minutes: () => <Text>Minutes screen</Text>,
    'sign-in': () => <Text>Sign in screen</Text>,
  });
  await wait(100);
};
const isOn = () => (mockCamera.mock.lastCall?.[0] as { isActive: boolean }).isActive;

beforeEach(async () => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  Object.assign(mockPhone, {
    allowed: true, microphone: true, answer: true, freeBytes: 90e9, battery: 0.8, call: 'none', held: 'up', openRecordings: 0, stopWorks: true,
  });
  cameraState.stuck = false;
  Object.assign(mockAccount, { account: null, state: null });
  mockDb = testDatabase();
  await openForUse(mockDb);
});
afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
});

test('nothing is asked on opening, and turning on the camera asks', async () => {
  mockPhone.allowed = false;
  await open();
  expect(screen.getByText('Your video stays on this device.')).toBeTruthy();
  expect(screen.getByText('12 clips')).toBeTruthy();
  expect(mockCamera).not.toHaveBeenCalled();
  await press('Turn on camera');
  expect(screen.queryByText('Turn on camera')).toBeNull();
  expect(isOn()).toBe(true);
});

test('refusing the camera explains it and turns Start off', async () => {
  Object.assign(mockPhone, { allowed: false, answer: false });
  await open();
  await press('Start session');
  expect(screen.getByText('Open settings')).toBeTruthy();
  expect(screen.getByLabelText('Start session')).toBeDisabled();
});

test('the sliders push each other, change the summary, and are remembered', async () => {
  await open();
  await press('Session settings');
  const slide = (label: string, actionName: string) =>
    fireEvent(screen.getAllByLabelText(label).at(-1)!, 'accessibilityAction', { nativeEvent: { actionName } });
  await slide('One clip every', 'increment');
  await wait(50);
  expect(screen.getAllByText('6 clips').length).toBeGreaterThan(0);
  expect(screen.getAllByText('10 min', { includeHiddenElements: true }).length).toBeGreaterThan(0);
  await press('1080p');
  await wait(50);
  expect(await loadSetup(mockDb)).toMatchObject({ gapSeconds: 600, quality: '1080p30' });
  expect(mockOutput).toHaveBeenLastCalledWith(expect.objectContaining({ targetResolution: { width: 1080, height: 1920 } }));
});

test('two sliders that move before the screen is drawn again both count', async () => {
  await open();
  await press('Session settings');
  await act(async () => {
    for (const label of ['Each clip lasts', 'Session']) {
      screen.getAllByLabelText(label).at(-1)!.props.onAccessibilityAction({ nativeEvent: { actionName: 'increment' } });
    }
  });
  await wait(50);
  expect(await loadSetup(mockDb)).toMatchObject({ clipSeconds: 30, sessionMinutes: 90 });
});

test('60 frames is offered only at the sizes that can do it', async () => {
  await open();
  await press('Session settings');
  expect(screen.getByRole('radio', { name: '4K' })).toBeChecked();
  expect(screen.queryByText('4K, 60 frames')).toBeNull();
  expect(screen.getByText('1080p, 60 frames')).toBeTruthy();
});

test('a whole session records, saves each clip and opens it', async () => {
  await open();
  await mockDb.runAsync('INSERT OR REPLACE INTO setup (id, clip_seconds, gap_seconds, session_minutes) VALUES (1, 15, 300, 15)', []);
  await screen.unmount();
  await open();
  await press('Start session');
  expect(screen.getByText('First clip starts in')).toBeTruthy();
  await wait(11_000);
  expect(screen.getByText('Recording clip 1 of 3')).toBeTruthy();
  await wait(16_000);
  expect(screen.getByText('1 of 3 saved')).toBeTruthy();
  await wait(12_000);
  expect(screen.getByText(/Tap to brighten/)).toBeTruthy();
  expect(isOn()).toBe(false);
  await wait(600_000);
  expect(screen.getByText('Session clips')).toBeTruthy();
  const [session] = await allSessions(mockDb);
  expect(session).toMatchObject({ clips: 3 });
  // Upright, although the camera writes every file sideways.
  expect((await clipsOf(mockDb, session.id))[0]).toMatchObject({ width: 2160, height: 3840, cutShort: false });
  expect(await mockDb.getFirstAsync('SELECT state, end_reason FROM runs')).toMatchObject({ state: 'ended', end_reason: 'complete' });
});

test('Stop asks first, and keeps the clip that was cut short', async () => {
  await open();
  await press('Start session');
  await wait(15_000);
  await press('Stop');
  expect(screen.getByText('End this session?')).toBeTruthy();
  await press('Keep recording');
  expect(screen.getByText('Recording clip 1 of 12')).toBeTruthy();
  await press('Stop');
  await press('End session');
  await wait(1000);
  expect(screen.getByText('Session clips')).toBeTruthy();
  const [session] = await allSessions(mockDb);
  expect((await clipsOf(mockDb, session.id))[0].cutShort).toBe(true);
});

test('stopping before the first clip leaves no session behind', async () => {
  await open();
  await press('Start session');
  await wait(3000);
  await press('Stop');
  await press('End session');
  await wait(1000);
  expect(screen.getByText('No clips were saved this time.')).toBeTruthy();
  expect(await allSessions(mockDb)).toEqual([]);
});

test('an answered call pauses and says why, a lock cannot hide Resume', async () => {
  await open();
  await press('Start session');
  await press('Lock the screen');
  expect(screen.queryByText('Stop')).toBeNull();
  mockPhone.call = 'ringing';
  await wait(1000);
  expect(screen.getByText('Hold to unlock')).toBeTruthy();
  mockPhone.call = 'active';
  await wait(1000);
  expect(screen.getByText('Paused because of a call.')).toBeTruthy();
  mockPhone.call = 'none';
  await press('Resume');
  expect(screen.getByText('First clip starts in')).toBeTruthy();
});

test('a clip that never closes blocks the next session', async () => {
  await open();
  await press('Start session');
  await wait(12_000);
  mockPhone.stopWorks = false;
  await press('Stop');
  await press('End session');
  await wait(11_000);
  expect(screen.getByText(/camera stopped answering/)).toBeTruthy();
  // Coming back to the camera later does not forget it.
  await screen.unmount();
  await open();
  expect(screen.getByLabelText('Start session')).toBeDisabled();
});

test('too little space stops the start, a low battery does not', async () => {
  mockPhone.battery = 0.1;
  await open();
  expect(screen.getByText('Low battery. Plug in for long sessions.')).toBeTruthy();
  expect(screen.getByLabelText('Start session')).toBeEnabled();
  await screen.unmount();
  mockPhone.freeBytes = 1e9;
  await open();
  expect(screen.getByText(/Free up 1.1 GB/)).toBeTruthy();
  expect(screen.getByLabelText('Start session')).toBeDisabled();
});

test('the camera is off while another screen covers it', async () => {
  await open();
  expect(isOn()).toBe(true);
  await press('Account');
  expect(isOn()).toBe(false);
});

test('without the microphone it says so, and starting asks once more', async () => {
  mockPhone.microphone = false;
  mockPhone.answer = false;
  await open();
  expect(screen.getByText('Clips will have no sound.')).toBeTruthy();
  await press('Start session');
  expect(screen.getByText('First clip starts in')).toBeTruthy();
  expect(mockOutput).toHaveBeenLastCalledWith(expect.objectContaining({ enableAudio: false }));
});

test('allowing the microphone on start turns sound on before recording', async () => {
  mockPhone.microphone = false;
  await open();
  await press('Start session');
  expect(screen.getByText(/Sound is on/)).toBeTruthy();
  await press('Start session');
  expect(mockOutput).toHaveBeenLastCalledWith(expect.objectContaining({ enableAudio: true }));
  expect(screen.getByText('First clip starts in')).toBeTruthy();
});

test('asking to stop brightens a dark screen and keeps it bright', async () => {
  await open();
  await press('Start session');
  await wait(38_000);
  expect(screen.getByText(/Tap to brighten/)).toBeTruthy();
  await press('Stop');
  await wait(15_000);
  expect(screen.queryByText(/Tap to brighten/)).toBeNull();
});

test('a screen that goes away stops the recording', async () => {
  await open();
  await press('Start session');
  await wait(12_000);
  expect(mockPhone.openRecordings).toBe(1);
  await screen.unmount();
  expect(mockPhone.openRecordings).toBe(0);
});

test('the light is left alone until it is used, and a camera problem is told in plain words', async () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  await open();
  const last = () => mockCamera.mock.lastCall?.[0] as {
    torchMode?: string; onError: (error: Error) => void; onStarted: () => void; onStopped: () => void;
  };
  expect(last().torchMode).toBeUndefined();
  await press('Light');
  expect(last().torchMode).toBe('on');
  await press('Light');
  expect(last().torchMode).toBe('off');
  await act(async () => last().onStopped());
  expect(last().torchMode).toBeUndefined();

  await act(async () => last().onError(new Error('androidx.camera at line 179')));
  expect(screen.getByText(/^The camera had a problem\. Close/)).toBeTruthy();
  expect(screen.queryByText(/androidx/)).toBeNull();
  await act(async () => last().onStarted());
  expect(screen.queryByText(/^The camera had a problem/)).toBeNull();
  warn.mockRestore();
});

test('the light stays on for the clips, rests with the camera, and goes off after the session', async () => {
  await open();
  const last = () => mockCamera.mock.lastCall?.[0] as {
    torchMode?: string; onStarted: () => void; onStopped: () => void;
  };
  await press('Light');
  await press('Start session');
  await wait(12_000);
  expect(mockPhone.openRecordings).toBe(1);
  expect(last().torchMode).toBe('on');
  // The camera rests until the next clip.
  await act(async () => last().onStopped());
  expect(last().torchMode).toBeUndefined();
  await act(async () => last().onStarted());
  expect(last().torchMode).toBe('on');
  await press('Stop');
  await press('End session');
  await wait(2_000);
  expect(last().torchMode).toBe('off');
});

test('zoom goes as far as the camera does, and comes back after the camera rests', async () => {
  await open();
  const last = () => mockCamera.mock.lastCall?.[0] as { zoom?: number; onStarted: () => void; onStopped: () => void };
  const step = (actionName: string) =>
    act(async () => fireEvent(screen.getByLabelText('Zoom'), 'accessibilityAction', { nativeEvent: { actionName } }));
  expect(screen.getByText('1x')).toBeTruthy();
  expect(last().zoom).toBeUndefined();
  await step('increment');
  expect(last().zoom).toBe(1.25);
  await act(async () => last().onStopped());
  expect(last().zoom).toBeUndefined();
  await act(async () => last().onStarted());
  expect(last().zoom).toBe(1.25);
  await press('Zoom');
  expect(last().zoom).toBe(1);
  for (let index = 0; index < 4; index += 1) await step('decrement');
  expect(screen.getByText('0.6x')).toBeTruthy();
  await press('Flip camera');
  expect(last().zoom).toBeUndefined();
});

test.each(['up', 'left', 'right', 'down'])('held %s, there is one bar that opens the settings', async (held) => {
  mockPhone.held = held;
  await open();
  expect(screen.getAllByLabelText('All settings')).toHaveLength(1);
  await press('All settings');
  expect(screen.getByLabelText('Close settings')).toBeTruthy();
});

describe('with minutes that are counted', () => {
  const refresh = jest.fn();
  const mine = (secondsLeft: number, more: Partial<AccountState> = {}) =>
    Object.assign(mockAccount, {
      account: { refresh, payer: () => ({ owner: 'guest', unlimited: false }) },
      state: {
        balance: {
          freeLeft: secondsLeft, extraLeft: 0, renewsAt: Date.UTC(2027, 0, 1), freeAllowance: 300, unlimitedUntil: null, willRenew: false,
        },
        unlimited: false,
        shouldAskToSignIn: false,
        ...more,
      },
    });

  test('a session longer than what is left says so, still starts, and is written down as this person’s', async () => {
    mine(61);
    await open();
    expect(screen.getByText('2 min')).toBeTruthy();
    expect(screen.getByText('This session uses 3 min. You have 2 min left, and it will still finish.')).toBeTruthy();
    await press('Start session');
    await wait(30_000);
    expect(await mockDb.getFirstAsync('SELECT owner, seconds_recorded, unlimited, sent_at FROM runs')).toEqual({
      owner: 'guest', seconds_recorded: 15, unlimited: 0, sent_at: null,
    });
    await press('Stop');
    await press('End session');
    expect(refresh).toHaveBeenCalled();
  });

  test('without minutes there is no Start, only the way to more', async () => {
    mine(0);
    await open();
    expect(screen.getByText('No minutes left until January 1.')).toBeTruthy();
    expect(screen.queryByLabelText('Start session')).toBeNull();
    await press('Get more minutes');
    expect(screen.getByText('Minutes screen')).toBeTruthy();
  });

  test('before the second session a guest is asked to sign in', async () => {
    mine(200, { shouldAskToSignIn: true });
    await open();
    await press('Start session');
    expect(screen.getByText('Sign in screen')).toBeTruthy();
    expect(await mockDb.getAllAsync('SELECT * FROM runs')).toEqual([]);
  });

  test('unlimited shows no number and no warning', async () => {
    mine(0, { unlimited: true });
    await open();
    expect(screen.getByLabelText('Unlimited minutes')).toBeTruthy();
    expect(screen.queryByText(/You have/)).toBeNull();
    expect(screen.getByLabelText('Start session')).toBeEnabled();
  });
});
