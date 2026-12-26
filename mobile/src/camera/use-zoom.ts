import { useRef, useState, type RefObject } from 'react';
import { usePinchGesture } from 'react-native-gesture-handler';
import type { CameraDevice, CameraRef } from 'react-native-vision-camera';

/** 1 is the camera's normal view, as in the phone's own app. */
const NORMAL = 1;
const STEP = 1.25;

/** Close to normal counts as normal, because fingers are not that exact. */
const settle = (zoom: number) => (Math.abs(zoom - NORMAL) < 0.05 ? NORMAL : zoom);

/** Pinch to zoom, as far as this phone's camera goes. */
export function useZoom(device: CameraDevice | undefined, camera: RefObject<CameraRef | null>, enabled: boolean) {
  const [zoom, setZoom] = useState(NORMAL);
  /** What the camera is told again after a rest, when it is back at normal. Null until it is used. */
  const [kept, setKept] = useState<number | null>(null);
  const live = useRef(NORMAL);

  const inRange = (value: number) => {
    const controller = camera.current?.controller;
    // The device does not always know its range before it runs.
    const least = controller?.minZoom || device?.minZoom || NORMAL;
    const most = controller?.maxZoom || device?.maxZoom || NORMAL;
    return Math.min(most, Math.max(least, value));
  };
  const finish = (value: number) => {
    live.current = inRange(settle(value));
    setZoom(live.current);
    setKept(live.current);
  };

  const pinch = usePinchGesture({
    runOnJS: true,
    enabled,
    onUpdate: ({ scaleChange }) => {
      live.current = inRange(live.current * scaleChange);
      setZoom(live.current);
      // Each step cancels the one before it, and the camera reports that as an error.
      camera.current?.controller?.setZoom(live.current).catch(() => {});
    },
    onDeactivate: () => finish(live.current),
  });

  return {
    zoom,
    kept,
    pinch,
    normal: () => finish(NORMAL),
    /** For a screen reader, where a pinch is not possible. */
    step: (closer: boolean) => finish(live.current * (closer ? STEP : 1 / STEP)),
    /** Another camera starts at its own normal view. */
    forget: () => {
      live.current = NORMAL;
      setZoom(NORMAL);
      setKept(null);
    },
  };
}

export const zoomWords = (zoom: number) => `${Math.round(zoom * 10) / 10}x`;

/** These say that a setting did not get through, not that the camera stopped working. */
export const onlyASetting = ({ message }: Error) => /zoom|cancel|not active/i.test(message);
