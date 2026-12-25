import 'expo-router/testing-library';

import { View } from 'react-native';

/**
 * The real animation package needs a phone, and the router's test tools put an empty one in its
 * place. Import this before any screen: screens copy what they find here when they load.
 */
const still = { duration: () => undefined };
Object.assign(jest.requireMock<object>('react-native-reanimated'), {
  __esModule: true,
  default: { View, createAnimatedComponent: (component: unknown) => component },
  isSharedValue: () => false,
  useComposedEventHandler: () => null,
  FadeIn: still,
  SlideInDown: still,
});
