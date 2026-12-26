import { useEffect, useState } from 'react';
import { useCameraDevices, type CameraDevice } from 'react-native-vision-camera';

import { ThemedText } from '@/components/themed-text';
import VideoTools from '@/modules/video-tools';

const rounded = (value: number | undefined) => (value === undefined ? '?' : Math.round(value * 100) / 100);

function describe(device: CameraDevice) {
  let largest = '?';
  try {
    const [size] = device.getSupportedResolutions('video').sort((a, b) => b.width * b.height - a.width * a.height);
    if (size) largest = `${size.width}x${size.height}`;
  } catch {
    // Some cameras do not say. The rest is still worth showing.
  }
  const lenses = device.physicalDevices.map(({ id, focalLength }) => `${id} (${rounded(focalLength)} mm)`);
  return [
    `${device.position} ${device.id}: ${device.type}`,
    `zoom ${rounded(device.minZoom)} to ${rounded(device.maxZoom)}, ${rounded(device.focalLength)} mm`,
    `largest video ${largest}`,
    `lenses inside: ${lenses.join(', ') || 'none'}`,
  ].join('\n');
}

/** For testing: which cameras this phone lets other apps use, and how far each zooms. */
export function CameraList() {
  const devices = useCameraDevices();
  const [unlisted, setUnlisted] = useState('looking');
  useEffect(() => {
    VideoTools.unlistedCameras().then(
      (found) => setUnlisted(found.length > 0 ? found.join('\n') : 'none'),
      (error: unknown) => setUnlisted(String(error)),
    );
  }, []);
  return (
    <ThemedText type="small" selectable>
      {devices.length === 0 ? 'Looking for cameras' : `${devices.map(describe).join('\n\n')}\n\nNot on the phone's list: ${unlisted}`}
    </ThemedText>
  );
}
