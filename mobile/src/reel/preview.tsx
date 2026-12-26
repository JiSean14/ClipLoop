import { NavigationBar } from 'expo-navigation-bar';
import { StatusBar } from 'expo-status-bar';
import { Pause, Play, SkipBack, SkipForward, X } from 'lucide-react-native';
import { useEffect, useEffectEvent, useSyncExternalStore } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { IconButton } from '@/components/icon-button';
import { ThemedText } from '@/components/themed-text';
import { DIMMED, OnVideo, Spacing } from '@/constants/theme';
import { clock } from '@/format';
import { frameOf, totalMs, type Items } from './reel';
import { Slider } from './slider';
import { Stage } from './stage';
import { useReelPlayer } from './use-reel-player';

type Props = {
  items: Items;
  /** The clip now playing. */
  onSeen: (key: string) => void;
  onClose: () => void;
  onMake: () => void;
};

/** The whole reel, before it is made. Dark in both modes, like Recording. */
export function Preview({ items, onSeen, onClose, onMake }: Props) {
  const player = useReelPlayer(items);
  const { index, atMs, playing } = useSyncExternalStore(player.subscribe, player.get);
  const total = totalMs(items);
  const tell = useEffectEvent(() => onSeen(items[index].key));

  useEffect(() => player.play(), [player]);
  useEffect(() => tell(), [index]);

  const place = `Clip ${index + 1} of ${items.length}`;
  const time = `${clock(atMs)} of ${clock(total)}`;
  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      <NavigationBar style="light" />
      <SafeAreaView style={styles.fill}>
        <View style={styles.top}>
          <Round label="Close the preview" icon={X} onPress={onClose} />
          <View style={styles.words}>
            <ThemedText type="strong" style={styles.onVideo}>
              {place}
            </ThemedText>
            <ThemedText type="small" style={styles.onVideo}>
              {time}
            </ThemedText>
          </View>
          <View style={styles.gap} />
        </View>
        <Stage player={player} frame={frameOf(items)} silent />
        <View style={styles.bottom}>
          <Slider
            label="Position"
            words={`${place}, ${time}`}
            value={total > 0 ? Math.min(1, atMs / total) : 0}
            step={2000 / total}
            onChange={(part) => player.seek(part * total)}
          />
          <View style={styles.buttons}>
            <Round
              label="Previous clip"
              icon={SkipBack}
              disabled={index === 0}
              onPress={() => player.go(index - 1)}
            />
            <Round label={playing ? 'Pause' : 'Play'} icon={playing ? Pause : Play} onPress={player.toggle} />
            <Round
              label="Next clip"
              icon={SkipForward}
              disabled={index === items.length - 1}
              onPress={() => player.go(index + 1)}
            />
          </View>
          <Button label="Make reel" onPress={onMake} />
        </View>
      </SafeAreaView>
    </View>
  );
}

type RoundProps = Pick<Parameters<typeof IconButton>[0], 'label' | 'icon' | 'disabled' | 'onPress'>;
const Round = (props: RoundProps) => <IconButton {...props} fill={OnVideo.button} ink={OnVideo.text} />;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: DIMMED },
  fill: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, padding: Spacing.three },
  words: { flex: 1, alignItems: 'center' },
  gap: { width: 48 },
  onVideo: { color: OnVideo.text },
  bottom: { padding: Spacing.three, gap: Spacing.three },
  buttons: { flexDirection: 'row', justifyContent: 'center', gap: Spacing.four },
});
