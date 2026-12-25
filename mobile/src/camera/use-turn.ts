import { useOrientation } from 'react-native-vision-camera';

import type { Turn } from '@/modules/video-tools';

/** How far to turn what is on the screen so it is upright, from how the phone is held. */
export const TURNS = { up: 0, left: 90, down: 180, right: 270 } as const satisfies Record<string, Turn>;

/** From the phone's own sensor, so it also works when rotation is locked. */
export const useTurn = (): Turn => TURNS[useOrientation('device') ?? 'up'];
