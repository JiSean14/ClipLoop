import { phoneKeys } from './keys';

const mockSafe = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  getItemAsync: async (key: string) => mockSafe.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => {
    if (value.length > 2048) throw new Error('Too long for some iPhones');
    mockSafe.set(key, value);
  },
  deleteItemAsync: async (key: string) => void mockSafe.delete(key),
}));

test('a long sign-in is kept in parts, replaced by a shorter one, and removed whole', async () => {
  const long = 'abc'.repeat(2000);
  await phoneKeys.set('account', long);
  expect(await phoneKeys.get('account')).toBe(long);
  await phoneKeys.set('account', 'short');
  expect(await phoneKeys.get('account')).toBe('short');
  await phoneKeys.set('account', '');
  expect(await phoneKeys.get('account')).toBe('');
  await phoneKeys.remove('account');
  expect(await phoneKeys.get('account')).toBeNull();
  expect(mockSafe.size).toBe(0);
});
