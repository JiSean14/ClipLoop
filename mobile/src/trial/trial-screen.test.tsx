import { act, fireEvent, render, screen } from '@testing-library/react-native';

import TrialScreen from '@/app/index';
import type { EndReason } from '@/recording/session';

type SessionProps = { quality: { label: string }; part: number; onDone: (reason: EndReason) => void };
let mockSession: SessionProps | null = null;

jest.mock('expo-file-system', () => ({ Paths: { availableDiskSpace: 200e9 } }));
jest.mock('react-native-vision-camera', () => ({
  useCameraPermission: () => ({ hasPermission: true }),
  useMicrophonePermission: () => ({ hasPermission: true }),
}));
jest.mock('./files', () => ({
  allTrials: () => [],
  createTrial: () => ({}),
  deleteAllTrials: () => {},
}));
jest.mock('./trial-report', () => ({ TrialReport: () => null }));
jest.mock('./trial-session', () => ({
  TrialSession: (props: SessionProps) => {
    mockSession = props;
    return null;
  },
}));

const end = (reason: EndReason) => act(async () => mockSession?.onDone(reason));
const startSmoothness = async () => {
  await render(<TrialScreen />);
  await fireEvent.press(screen.getByText('4K smoothness test, 4 minutes'));
};

test('the smoothness test records every setup in turn, then returns', async () => {
  await startSmoothness();
  const seen: string[] = [];
  for (let part = 1; part <= 5; part += 1) {
    expect(mockSession?.part).toBe(part);
    seen.push(mockSession?.quality.label ?? '');
    await end('complete');
  }
  expect(new Set(seen).size).toBe(5);
  expect(screen.getByText('Recording trial')).toBeTruthy();
});

test('Stop ends the whole test, not only the current setup', async () => {
  await startSmoothness();
  await end('stopped');
  expect(screen.getByText('Recording trial')).toBeTruthy();
});
