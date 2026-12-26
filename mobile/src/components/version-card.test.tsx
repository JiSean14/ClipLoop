import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as Updates from 'expo-updates';

import { VersionCard } from './version-card';

jest.mock('expo-updates', () => ({
  isEnabled: true,
  createdAt: new Date(2026, 11, 26, 10, 40),
  checkForUpdateAsync: jest.fn(),
  fetchUpdateAsync: jest.fn(async () => {}),
  reloadAsync: jest.fn(async () => {}),
}));
const mockUpdates = Updates as unknown as Record<string, jest.Mock>;

const ask = () => act(async () => fireEvent.press(screen.getByText('Get the latest version')));

test('a newer version is fetched and opened, and the other outcomes are explained', async () => {
  await render(<VersionCard />);
  mockUpdates.checkForUpdateAsync.mockResolvedValueOnce({ isAvailable: false });
  await ask();
  expect(screen.getByText('You have the latest version.')).toBeTruthy();
  mockUpdates.checkForUpdateAsync.mockRejectedValueOnce(new Error('offline'));
  await ask();
  expect(screen.getByText(/^Could not get the latest version/)).toBeTruthy();
  expect(mockUpdates.reloadAsync).not.toHaveBeenCalled();
  mockUpdates.checkForUpdateAsync.mockResolvedValueOnce({ isAvailable: true });
  await ask();
  expect(mockUpdates.fetchUpdateAsync).toHaveBeenCalled();
  expect(mockUpdates.reloadAsync).toHaveBeenCalled();
});
