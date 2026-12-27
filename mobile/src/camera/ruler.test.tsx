import '../../test-support/animations';

import { act, render, screen } from '@testing-library/react-native';
import { useState, type ReactElement } from 'react';

import { Ruler } from './ruler';

const mockDrag: Record<string, (event: object) => void> = {};
const mockTap: Record<string, (event: object) => void> = {};
const mockReaction: { now?: (now: number, before: number) => void } = {};
jest.mock('react-native-gesture-handler', () => ({
  GestureDetector: ({ children }: { children: ReactElement }) => children,
  usePanGesture: (made: object) => Object.assign(mockDrag, made),
  useTapGesture: (made: object) => Object.assign(mockTap, made),
  useCompetingGestures: () => null,
}));

const CHOICES = Array.from({ length: 60 }, (_, index) => index);
const chosen: number[] = [];
const ruler = (value: number, choose = (_: number) => {}) => (
  <Ruler
    label="Length" choices={CHOICES} usual={new Map([[0, '0'], [30, '30']])} value={value} words={String}
    onChange={(choice) => { chosen.push(choice); choose(choice); }} line="#000000" marker="#ff0000" behind="#ffffff" turn={90}
  />
);
const frame = () => act(async () => { jest.advanceTimersByTime(20); });
const targets: number[] = [];
const still = { x: 100, translationX: 0, translationY: 0, velocityX: 0, velocityY: 0 };

beforeEach(() => {
  jest.useFakeTimers();
  chosen.length = 0;
  targets.length = 0;
  const { useAnimatedReaction: _, ...animated } = jest.requireMock<Record<string, unknown>>('react-native-reanimated');
  Object.assign(jest.requireMock<object>('react-native-reanimated'), animated, {
    cancelAnimation: () => {},
    withTiming: (to: number) => { targets.push(to); return to; },
    useAnimatedReaction: (_find: unknown, then: (now: number, before: number) => void) => { mockReaction.now = then; },
  });
});
afterEach(() => jest.useRealTimers());

test('a flick tells at once where it comes to rest, along the side the phone is held', async () => {
  await render(ruler(10));
  mockDrag.onBegin(still);
  mockDrag.onActivate({ ...still, x: 100 - 13, translationY: -6 }); // It was already one choice further.
  mockDrag.onUpdate({ ...still, translationY: -6 - 13 * 3, translationX: 90 });
  mockDrag.onDeactivate({ ...still, translationY: -6 - 13 * 4, velocityY: -13 * 20 }); // One more since the last update.
  await frame();
  expect(chosen).toEqual([20]); // 5 by the finger, and 5 by the flick.
});

test('a tap counts where the finger landed, not where the last finger of a pinch leaves', async () => {
  await render(ruler(10)); // It has no width here, so its marker is at 0.
  mockDrag.onBegin(still);
  mockTap.onActivate({ x: 178 });
  await frame();
  expect(chosen).toEqual([]);
  mockDrag.onBegin({ ...still, x: 130 });
  mockTap.onActivate({ x: 130 });
  await frame();
  expect(chosen).toEqual([20]);
});

test('a choice that the app shows late does not stop the finger', async () => {
  function App() {
    const [value, setValue] = useState(10);
    const choose = (choice: number) => {
      setValue(choice);
      if (choice === 11) mockReaction.now?.(12, 11); // The next one comes before the app has drawn this one.
    };
    return ruler(value, choose);
  }
  await render(<App />);
  mockDrag.onBegin(still);
  mockDrag.onActivate(still);
  mockReaction.now?.(11, 10);
  await act(async () => jest.advanceTimersToNextTimer());
  expect(chosen).toEqual([11]);
  expect(targets).toEqual([]);
  await frame();
  expect(chosen).toEqual([11, 12]);
  mockDrag.onUpdate({ ...still, translationY: -13 * 2 });
  mockDrag.onDeactivate({ ...still, translationY: -13 * 2 });
  await frame();
  expect(chosen).toEqual([11, 12]);
  expect(targets).toEqual([12]);
});

test('it goes back when the app does not keep the choice, and also moves for a value it once told', async () => {
  const shown = await render(ruler(15));
  mockDrag.onBegin(still);
  mockDrag.onActivate(still);
  mockDrag.onUpdate({ ...still, translationY: -13 * 25 });
  mockDrag.onDeactivate({ ...still, translationY: -13 * 25 });
  await frame(); // Another ruler has set it back to 15 before this was drawn.
  expect(chosen).toEqual([40]);
  expect(targets).toEqual([40, 15]);
  await shown.rerender(ruler(40));
  expect(targets).toEqual([40, 15, 40]);
});

test('a touch while another setting moves the ruler never leaves it beside the value', async () => {
  const shown = await render(ruler(50));
  await shown.rerender(ruler(15));
  expect(chosen).toEqual([]);
  mockDrag.onBegin(still);
  mockDrag.onActivate(still);
  mockDrag.onUpdate({ ...still, translationY: -13 * 3 });
  mockDrag.onDeactivate({ ...still, translationY: -13 * 3 });
  await frame();
  expect(chosen).toEqual([18]);
  expect(screen.getByLabelText('Length')).toBeTruthy();
});
