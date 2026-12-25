import { fireEvent, screen } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import type { ReactNode } from 'react';
import { Text } from 'react-native';

import * as layout from '@/app/_layout';

let mockFails = true;
jest.mock('expo-sqlite', () => ({
  // The real one also throws while drawing when the database cannot be opened.
  SQLiteProvider: ({ children }: { children: ReactNode }) => {
    if (mockFails) throw new Error('disk is full');
    return children;
  },
}));

jest.mock('./clip-files', () => ({ recover: async () => {} }));

test('a database that cannot be opened is explained, and Try again opens it', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  await renderRouter({ _layout: layout, index: () => <Text>Home</Text> });
  expect(screen.getByText('disk is full')).toBeTruthy();
  mockFails = false;
  await fireEvent.press(screen.getByText('Try again'));
  expect(await screen.findByText('Home')).toBeTruthy();
});
