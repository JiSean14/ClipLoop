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
