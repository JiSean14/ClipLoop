import { VideoView, type VideoPlayer } from 'expo-video';
import { useState, useSyncExternalStore } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Upright } from '@/components/upright';
import { DIMMED, OnVideo, Radius, Spacing } from '@/constants/theme';
import { extraTurn } from '@/data/clip-files';
import type { ReelPlayer } from './reel-player';

type Props = {
  player: ReelPlayer<VideoPlayer>;
  /** Of the finished reel. The rest of the space stays empty. */
  frame: { width: number; height: number };
};

/** The reel's own frame, with the clip whole inside it on black. Tap to play or pause. */
export function Stage({ player, frame }: Props) {
  // One by one, because the time changes 20 times a second and the picture has nothing to do with it.
  const front = useSyncExternalStore(player.subscribe, () => player.get().front);
  const broken = useSyncExternalStore(player.subscribe, () => player.get().broken);
  const turns = useSyncExternalStore(player.subscribe, () => player.get().turns);
  const [space, setSpace] = useState({ width: 0, height: 0 });
  const scale = Math.min(space.width / frame.width, space.height / frame.height);
  return (
    <View
      style={styles.space}
      onLayout={({ nativeEvent: { layout } }) => setSpace({ width: layout.width, height: layout.height })}>
      <Pressable
        // There is a Play button below it. Both are needed: Android also counts what can be clicked as a button.
        accessible={false}
        focusable={false}
        onPress={player.toggle}
        style={[styles.frame, { width: frame.width * scale, height: frame.height * scale }]}>
        {player.players.map((one, index) => (
          // Both stay drawn: a hidden one would lose its picture, and flash black when its turn comes.
          <View key={index} style={[styles.layer, { zIndex: index === front ? 1 : 0 }]} pointerEvents="none">
            <Upright turn={extraTurn(turns[index])}>
              <VideoView
                player={one}
                nativeControls={false}
                contentFit="contain"
                surfaceType="textureView"
                style={styles.fill}
              />
            </Upright>
          </View>
        ))}
        {broken && (
          <View style={[styles.layer, styles.broken]}>
            <ThemedText style={styles.onVideo}>This clip can&apos;t be played.</ThemedText>
          </View>
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  space: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  frame: { borderRadius: Radius.small, overflow: 'hidden', backgroundColor: DIMMED },
  layer: { ...StyleSheet.absoluteFill, backgroundColor: DIMMED },
  fill: { flex: 1 },
  broken: { zIndex: 2, alignItems: 'center', justifyContent: 'center', padding: Spacing.three },
  onVideo: { color: OnVideo.text, textAlign: 'center' },
});
