import { useOrientation } from 'react-native-vision-camera';

import type { Turn } from '@/modules/video-tools';

/**
 * How far to turn what is on the screen so it is upright. The camera says `left` when the phone's left
 * side is on top, so words must turn the other way. Turning a picture is the opposite of this.
 */
const TURNS = { up: 0, left: 270, down: 180, right: 90 } as const satisfies Record<string, Turn>;

/** From the phone's own sensor, so it also works when rotation is locked. */
export const useTurn = (): Turn => TURNS[useOrientation('device') ?? 'up'];
