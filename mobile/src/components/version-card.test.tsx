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
jest.mock('react-native-vision-camera', () => ({
  useCameraDevices: () => [
    {
      id: '0', position: 'back', type: 'wide-angle', minZoom: 1, maxZoom: 10, focalLength: 5.594, physicalDevices: [],
      getSupportedResolutions: () => [{ width: 1920, height: 1080 }, { width: 3840, height: 2160 }],
    },
    {
      id: '2', position: 'back', type: 'ultra-wide-angle', minZoom: 0.6, maxZoom: 8, physicalDevices: [],
      getSupportedResolutions: () => { throw new Error('unknown'); },
    },
  ],
}));
jest.mock('@/modules/video-tools', () => ({
  __esModule: true,
  default: { unlistedCameras: async () => ['back 2: 1.7 mm, sensor 2592x1944'] },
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

test('the cameras of this phone can be listed, also one that does not tell everything', async () => {
  await render(<VersionCard />);
  await act(async () => fireEvent.press(screen.getByText('Show cameras')));
  expect(screen.getByText(/back 0: wide-angle zoom 1 to 10, 5\.59 mm largest video 3840x2160/)).toBeTruthy();
  expect(screen.getByText(/back 2: ultra-wide-angle zoom 0\.6 to 8, \? mm largest video \?/)).toBeTruthy();
  expect(screen.getByText(/Not on the phone's list: back 2: 1\.7 mm/)).toBeTruthy();
});
