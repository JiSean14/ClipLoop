import { fireEvent, render, screen } from '@testing-library/react-native';
import { Appearance } from 'react-native';

import { LookCard } from '@/account/look-card';
import { applySavedLook } from '@/data/look';

const mockKept = new Map<string, string>();
jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: {
    getItemSync: (key: string) => mockKept.get(key) ?? null,
    setItem: async (key: string, value: string) => void mockKept.set(key, value),
  },
}));

test('it is light until something else is chosen', async () => {
  const setColorScheme = jest.spyOn(Appearance, 'setColorScheme').mockImplementation(() => {});
  applySavedLook();
  expect(setColorScheme).toHaveBeenLastCalledWith('light');
  await render(<LookCard />);
  expect(screen.queryByText('Follows your phone.')).toBeNull();
  setColorScheme.mockRestore();
});

test('light, dark or automatic is chosen and remembered', async () => {
  const setColorScheme = jest.spyOn(Appearance, 'setColorScheme').mockImplementation(() => {});
  await render(<LookCard />);
  await fireEvent.press(screen.getByText('Dark'));
  expect(setColorScheme).toHaveBeenLastCalledWith('dark');
  expect(screen.queryByText('Follows your phone.')).toBeNull();
  applySavedLook();
  expect(setColorScheme).toHaveBeenCalledTimes(2);
  await fireEvent.press(screen.getByText('Automatic'));
  expect(setColorScheme).toHaveBeenLastCalledWith('auto');
  expect(screen.getByText('Follows your phone.')).toBeTruthy();
});
