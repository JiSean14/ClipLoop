import { render, screen } from '@testing-library/react-native';

import { TextOnPicture } from './text-on-picture';

test('a screen reader reads the words once', async () => {
  await render(<TextOnPicture>5 min</TextOnPicture>);
  expect(screen.getAllByText('5 min')).toHaveLength(1);
  expect(screen.getAllByText('5 min', { includeHiddenElements: true })).toHaveLength(3);
});
