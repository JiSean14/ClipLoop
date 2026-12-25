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
  await fireEvent.press(screen.getByText('4K smoothness test, 7 minutes'));
};

test('the smoothness test records every setup in turn, then returns', async () => {
  await startSmoothness();
  const seen: string[] = [];
  for (let part = 1; part <= 18; part += 1) {
    expect(mockSession?.part).toBe(part);
    seen.push(mockSession?.quality.label ?? '');
    await end('complete');
  }
  const rounds = [seen.slice(0, 6), seen.slice(6, 12).toReversed(), seen.slice(12)];
  expect(new Set(rounds[0]).size).toBe(6);
  expect(rounds[1]).toEqual(rounds[0]);
  expect(rounds[2]).toEqual(rounds[0]);
  expect(screen.getByText('Recording trial')).toBeTruthy();
});

test.each(['stopped', 'cutShort'] as const)('%s ends the whole test', async (reason) => {
  await startSmoothness();
  await end(reason);
  expect(screen.getByText('Recording trial')).toBeTruthy();
});
