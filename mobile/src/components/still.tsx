import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { StyleSheet, type StyleProp, type ImageStyle } from 'react-native';

import { stillOf } from '@/data/clip-files';
import type { Clip } from '@/data/library';

type Props = {
  clip: Pick<Clip, 'id' | 'fileName' | 'turns'>;
  /** Its size changes in an animation, so Android must not load it again for each size. */
  resizes?: boolean;
  style?: StyleProp<ImageStyle>;
};

/** Where the pictures are that were shown before, so another copy of one shows at once. */
const known = new Map<string, string>();

/** A clip's picture. Shows nothing until it is ready, so the tile behind it is the loading state. */
export function Still({ clip: { id, fileName, turns }, resizes = false, style }: Props) {
  const key = `${id}-${turns}`;
  const [atOnce] = useState(() => known.get(key));
  const [found, setFound] = useState(atOnce === undefined ? undefined : { key, uri: atOnce });
  useEffect(() => {
    let current = true;
    stillOf({ id, fileName, turns }).then(
      (uri) => {
        known.set(key, uri);
        if (current) setFound((before) => (before?.key === key && before.uri === uri ? before : { key, uri }));
      },
      () => {}, // A plain tile. Opening the clip says what is wrong.
    );
    return () => {
      current = false;
    };
  }, [id, fileName, turns, key]);

  if (found?.key !== key) return null;
  return (
    <Image
      source={found.uri}
      contentFit="cover"
      allowDownscaling={!resizes}
      accessible={false}
      transition={atOnce ? 0 : 150}
      style={[StyleSheet.absoluteFill, style]}
    />
  );
}
