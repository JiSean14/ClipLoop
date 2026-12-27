import 'expo-router/testing-library';

import { useState } from 'react';
import { ScrollView, View } from 'react-native';

/**
 * The real animation package needs a phone, and the router's test tools put an empty one in its
 * place. Import this before any screen: screens copy what they find here when they load.
 */
const still = { duration: () => undefined };
class Shared {
  constructor(private value: unknown) {}
  get = () => this.value;
  set = (value: unknown) => {
    this.value = value;
  };
}
jest.mock('react-native-worklets', () => ({ scheduleOnRN: (task: (...with_: unknown[]) => void, ...values: unknown[]) => task(...values) }));
Object.assign(jest.requireMock<object>('react-native-reanimated'), {
  __esModule: true,
  default: { View, ScrollView, createAnimatedComponent: (component: unknown) => component },
  isSharedValue: () => false,
  useComposedEventHandler: () => null,
  useReducedMotion: () => false,
  useSharedValue: (first: unknown) => useState(() => new Shared(first))[0],
  useDerivedValue: (find: () => unknown) => ({ get: find }),
  useAnimatedStyle: (find: () => unknown) => find(),
  useAnimatedReaction: () => {},
  useAnimatedRef: () => null,
  useAnimatedScrollHandler: () => undefined,
  useFrameCallback: () => ({ setActive: () => {} }),
  scrollTo: () => {},
  interpolate: (at: number, _: number[], [from, to]: number[]) => from + (to - from) * at,
  /** Arrives at once. */
  withSpring: (to: number, _: unknown, done?: (finished: boolean) => void) => {
    done?.(true);
    return to;
  },
  Easing: { out: (ease: unknown) => ease, cubic: undefined },
  withTiming: (to: number, _?: unknown, done?: (finished: boolean) => void) => {
    done?.(true);
    return to;
  },
  withDelay: (_: number, then: unknown) => then,
  withSequence: (first: unknown) => first,
  FadeIn: still,
  SlideInDown: still,
});
