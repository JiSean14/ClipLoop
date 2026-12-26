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

/** Where a clip's picture is, once it is ready. */
function usePicture({ id, fileName, turns }: Props['clip']) {
  const key = `${id}-${turns}`;
  const [atOnce] = useState(() => known.get(key));
  const [found, setFound] = useState<{ key: string; uri: string | null } | undefined>(atOnce === undefined ? undefined : { key, uri: atOnce });
  useEffect(() => {
    let current = true;
    stillOf({ id, fileName, turns }).then(
      (uri) => {
        known.set(key, uri);
        if (current) setFound((before) => (before?.key === key && before.uri === uri ? before : { key, uri }));
      },
      () => {
        // A plain tile, unless its picture shows already. Opening the clip says what is wrong.
        if (current) setFound((before) => (before?.key === key ? before : { key, uri: null }));
      },
    );
    return () => {
      current = false;
    };
  }, [id, fileName, turns, key]);
  const isThis = found?.key === key;
  return { uri: isThis ? found.uri : null, isMissing: isThis && found.uri === null, transition: atOnce === undefined ? 150 : 0 };
}

/** A clip's picture. Shows nothing until it is ready, so the tile behind it is the loading state. */
export function Still({ clip, resizes = false, style }: Props) {
  const { uri, transition } = usePicture(clip);
  if (uri === null) return null;
  return (
    <Image
      source={uri}
      contentFit="cover"
      allowDownscaling={!resizes}
      accessible={false}
      transition={transition}
      style={[StyleSheet.absoluteFill, style]}
    />
  );
}

/** In pixels. Enough for the smaller tiles, and little enough to keep hundreds. */
const SMALL = 240;

type SharedProps = {
  clip: Props['clip'];
  /** For a larger tile: a finer picture over the small one. */
  fine: boolean;
  onShown?: (id: string, shown: boolean) => void;
};

/**
 * A clip's picture in a list. Every copy asks for the same small one and may take it from memory, so another
 * copy of a clip that is on the screen shows without loading. Android loads each copy anew otherwise.
 */
export function SharedStill({ clip, fine, onShown }: SharedProps) {
  const { uri, isMissing, transition } = usePicture(clip);
  const { id } = clip;
  useEffect(() => () => onShown?.(id, false), [id, onShown]);
  useEffect(() => {
    if (isMissing) onShown?.(id, true); // Nothing more comes, so nothing has to wait for it.
  }, [id, isMissing, onShown]);
  if (uri === null) return null;
  return (
    <>
      <Image
        source={{ uri, width: SMALL, height: SMALL }}
        cachePolicy="memory"
        contentFit="cover"
        accessible={false}
        transition={transition}
        onDisplay={() => onShown?.(id, true)}
        onError={() => onShown?.(id, true)}
        style={StyleSheet.absoluteFill}
      />
      {fine && (
        <Image source={uri} cachePolicy="memory" contentFit="cover" accessible={false} style={StyleSheet.absoluteFill} />
      )}
    </>
  );
}
