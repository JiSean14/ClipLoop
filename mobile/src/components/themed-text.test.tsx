import { render, screen } from '@testing-library/react-native';

import { ThemedText } from '@/components/themed-text';

test('shows its text', async () => {
  await render(<ThemedText>Hello Clipterval</ThemedText>);
  expect(screen.getByText('Hello Clipterval')).toBeTruthy();
});
