import { act, fireEvent, render, screen } from '@testing-library/react-native';

import TrialScreen from '@/trial-app/index';
import type { EndReason } from '@/recording/session';

type SessionProps = {
  quality: { label: string };
  part: number;
  lockOn: boolean;
  setLockOn: (on: boolean) => void;
  onDone: (reason: EndReason, cameraFree: boolean) => void;
};
let mockSession: SessionProps | null = null;
let mockEndTracker: ((cameraFree: boolean) => void) | null = null;

jest.mock('expo-file-system', () => ({ Paths: { availableDiskSpace: 200e9 } }));
jest.mock('react-native-vision-camera', () => ({
  useCameraPermission: () => ({ hasPermission: true }),
  useMicrophonePermission: () => ({ hasPermission: true }),
}));
jest.mock('./files', () => ({
  allTrials: () => [],
  createTrial: () => ({}),
  deleteAllTrials: () => {},
  deleteLeftovers: () => {},
}));
jest.mock('./trial-report', () => ({ TrialReport: () => null }));
jest.mock('./tracker-session', () => ({
  TrackerSession: ({ onDone }: { onDone: (cameraFree: boolean) => void }) => {
    mockEndTracker = onDone;
    return null;
  },
}));
jest.mock('./trial-session', () => ({
  TrialSession: (props: SessionProps) => {
    mockSession = props;
    return null;
  },
}));

const end = (reason: EndReason, cameraFree = true) =>
  act(async () => mockSession?.onDone(reason, cameraFree));
const startShake = async () => {
  await render(<TrialScreen />);
  await fireEvent.press(screen.getByText('Shake test, 1 minute'));
};

test('the shake test records every setup in turn, then returns', async () => {
  await startShake();
  const seen: string[] = [];
  for (let part = 1; part <= 3; part += 1) {
    expect(mockSession?.part).toBe(part);
    seen.push(mockSession?.quality.label ?? '');
    await end('complete');
  }
  expect(new Set(seen).size).toBe(3);
  expect(screen.getByText('Recording trial')).toBeTruthy();
});

test.each(['stopped', 'cutShort'] as const)('%s ends the whole test', async (reason) => {
  await startShake();
  await end(reason);
  expect(screen.getByText('Recording trial')).toBeTruthy();
});

test('an interrupted last clip is explained', async () => {
  await startShake();
  await end('cutShort');
  expect(screen.getByText(/Ended early/)).toBeTruthy();
});

test('a clip that never closed stops the next setup from recording', async () => {
  await startShake();
  await end('complete', false);
  expect(screen.getByText(/Close the app fully/)).toBeTruthy();
});

test('the lock lasts through one test and is off for the next', async () => {
  await startShake();
  await act(async () => mockSession?.setLockOn(true));
  await end('complete');
  expect(mockSession?.part).toBe(2);
  expect(mockSession?.lockOn).toBe(true);
  await end('stopped');
  await fireEvent.press(screen.getByText('Shake test, 1 minute'));
  expect(mockSession?.lockOn).toBe(false);
});

test('the movement tracker opens, and a stuck camera is explained', async () => {
  await render(<TrialScreen />);
  await fireEvent.press(screen.getByText('Movement tracker'));
  expect(screen.queryByText('Recording trial')).toBeNull();
  await act(async () => mockEndTracker?.(false));
  expect(screen.getByText(/Close the app fully/)).toBeTruthy();
  // Recording over it would crash the app.
  await fireEvent.press(screen.getByText('Movement tracker'));
  expect(screen.getByText('Recording trial')).toBeTruthy();
});
