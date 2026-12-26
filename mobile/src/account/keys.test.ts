import { phoneKeys } from './keys';

const mockSafe = new Map<string, string>();
const mockFull = { after: Infinity };
jest.mock('expo-secure-store', () => ({
  getItemAsync: async (key: string) => mockSafe.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => {
    if (value.length > 2048) throw new Error('Too long for some iPhones');
    if ((mockFull.after -= 1) < 0) throw new Error('Stopped');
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

test('a write that stops anywhere leaves the old value whole', async () => {
  const [old, next] = ['old'.repeat(1500), 'new'.repeat(1500)];
  for (let writes = 0; writes < 4; writes++) {
    mockSafe.clear();
    await phoneKeys.set('account', old);
    mockFull.after = writes;
    await expect(phoneKeys.set('account', next)).rejects.toThrow('Stopped');
    mockFull.after = Infinity;
    expect(await phoneKeys.get('account')).toBe(old);
    await phoneKeys.set('account', next);
    expect(await phoneKeys.get('account')).toBe(next);
    await phoneKeys.remove('account');
    expect(mockSafe.size).toBe(0);
  }
});
