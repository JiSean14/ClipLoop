import { useEffect, useState } from 'react';
import { VisionCamera, type CameraDevice } from 'react-native-vision-camera';

import { qualitiesFor, type Quality } from '@/recording/quality';

/** Every quality this camera can really record. */
export function useQualities(device: CameraDevice | undefined): readonly Quality[] {
  const [checked, setChecked] = useState<{ device: CameraDevice; fast: readonly Quality[] }>();

  useEffect(() => {
    if (!device) return;
    let current = true;
    void fastQualities(device).then((fast) => current && setChecked({ device, fast }));
    return () => {
      current = false;
    };
  }, [device]);

  if (!device) return [];
  const fast = checked?.device === device ? checked.fast : [];
  return [...qualitiesFor(device).filter(({ fps }) => fps <= 30), ...fast];
}

/** A camera that reaches 60 frames at 1080p may not at 4K, so each size is tried with its speed. */
async function fastQualities(device: CameraDevice) {
  const works = async ({ size, fps }: Quality) => {
    try {
      const output = VisionCamera.createVideoOutput({ targetResolution: size, enableAudio: false });
      const { selectedFPS } = await VisionCamera.resolveConstraints(
        device,
        [{ output, mirrorMode: 'auto' }],
        [{ fps }],
      );
      return selectedFPS === fps;
    } catch {
      return false;
    }
  };
  const found: Quality[] = [];
  for (const quality of qualitiesFor(device)) {
    if (quality.fps > 30 && (await works(quality))) found.push(quality);
  }
  return found;
}
