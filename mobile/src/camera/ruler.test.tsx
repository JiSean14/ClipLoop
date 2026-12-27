import '../../test-support/animations';

import { act, render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';

import { Ruler } from './ruler';

const mockDrag: Record<string, (event: object) => void> = {};
const mockReaction: { now?: (now: number, before: number) => void } = {};
jest.mock('react-native-gesture-handler', () => ({
  GestureDetector: ({ children }: { children: ReactElement }) => children,
  usePanGesture: (made: object) => Object.assign(mockDrag, made),
  useTapGesture: () => null,
  useCompetingGestures: () => null,
}));

const CHOICES = Array.from({ length: 60 }, (_, index) => index);
const chosen: number[] = [];
const ruler = (value: number) => (
  <Ruler
    label="Length" choices={CHOICES} usual={new Map([[0, '0'], [30, '30']])} value={value} words={String}
    onChange={(choice) => chosen.push(choice)} line="#000000" marker="#ff0000" behind="#ffffff" turn={90}
  />
);
const frame = () => act(async () => { jest.advanceTimersByTime(20); });
const still = { translationX: 0, translationY: 0, velocityX: 0, velocityY: 0 };

beforeEach(() => {
  jest.useFakeTimers();
  chosen.length = 0;
  const { useAnimatedReaction: _, ...animated } = jest.requireMock<Record<string, unknown>>('react-native-reanimated');
  Object.assign(jest.requireMock<object>('react-native-reanimated'), animated, {
    cancelAnimation: () => {},
    useAnimatedReaction: (_find: unknown, then: (now: number, before: number) => void) => { mockReaction.now = then; },
  });
});
afterEach(() => jest.useRealTimers());

test('a flick tells at once where it comes to rest, along the side the phone is held', async () => {
  await render(ruler(10));
  mockDrag.onActivate({ ...still, translationY: -6 });
  mockDrag.onUpdate({ ...still, translationY: -6 - 13 * 4, translationX: 90 });
  mockDrag.onDeactivate({ ...still, velocityY: -13 * 20 });
  await frame();
  expect(chosen).toEqual([19]); // 4 by the finger, and 5 by the flick.
});

test('a choice that the app shows late does not stop the finger', async () => {
  const shown = await render(ruler(10));
  mockDrag.onActivate(still);
  mockReaction.now?.(11, 10);
  await frame();
  mockReaction.now?.(12, 11); // The next one comes before the app has drawn the first.
  await shown.rerender(ruler(11));
  mockDrag.onUpdate({ ...still, translationY: -13 * 2 });
  mockDrag.onDeactivate(still);
  await frame();
  expect(chosen).toEqual([11, 12]);
});

test('a touch while another setting moves the ruler never leaves it beside the value', async () => {
  const shown = await render(ruler(50));
  await shown.rerender(ruler(15));
  expect(chosen).toEqual([]);
  mockDrag.onActivate(still);
  mockDrag.onUpdate({ ...still, translationY: -13 * 3 });
  mockDrag.onDeactivate(still);
  await frame();
  expect(chosen).toEqual([18]);
  expect(screen.getByLabelText('Length')).toBeTruthy();
});
