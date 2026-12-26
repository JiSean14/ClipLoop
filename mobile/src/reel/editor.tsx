import type { VideoPlayer } from 'expo-video';
import { ArrowLeft, ArrowRight, Play, RectangleVertical, RotateCw, Trash2, Undo2 } from 'lucide-react-native';
import { useEffect, useRef, type RefObject } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { IconButton } from '@/components/icon-button';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { clock, count } from '@/format';
import { frameOf, move, remove, totalMs, trim, turnAll, turnOne, type ReelItem } from './reel';
import type { ReelPlayer } from './reel-player';
import { Stage } from './stage';
import { Strip } from './strip';
import { Trimmer } from './trimmer';
import { useReelPlayer } from './use-reel-player';
import type { useReel } from './use-reel';

type Props = {
  title: string;
  note: string;
  reel: ReturnType<typeof useReel>;
  chosen: string | undefined;
  onChoose: (key: string) => void;
  /** How many clips Suggested edit did not use. */
  leftOut: number;
  onLeftOut: () => void;
  onAdd: () => void;
  onPreview: () => void;
  onMake: () => void;
};

export function Editor({ title, note, reel, chosen, onChoose, leftOut, onLeftOut, onAdd, onPreview, onMake }: Props) {
  const { height } = useWindowDimensions();
  const player = useRef<ReelPlayer<VideoPlayer>>(null);
  const { items, edit } = reel;
  // The chosen clip can be gone after Undo.
  const at = Math.max(0, items.findIndex(({ key }) => key === chosen));
  const item = items.at(at);

  const takeOut = (gone: ReelItem) => {
    const neighbour = items[at + 1] ?? items[at - 1];
    edit((all) => remove(all, gone.key));
    if (neighbour) onChoose(neighbour.key);
  };

  return (
    <Screen
      title={title}
      right={<IconButton label="Undo" icon={Undo2} disabled={!reel.canUndo} onPress={reel.undo} />}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={{ height: height * 0.3 }}>
          {item && (
            <PieceStage
              key={item.key}
              item={item}
              frame={frameOf(items)}
              playerRef={player}
            />
          )}
        </View>
        <View style={styles.row}>
          <Button
            small
            look="second"
            icon={Play}
            label={`Preview ${clock(totalMs(items))}`}
            disabled={!item}
            onPress={onPreview}
          />
          <Button
            small
            look="second"
            icon={RectangleVertical}
            label="Rotate reel"
            disabled={!item}
            onPress={() => edit(turnAll)}
          />
        </View>
        <ThemedText type="small" themeColor="textSecondary" style={styles.note}>
          {note}
        </ThemedText>
        {leftOut > 0 && (
          <View style={styles.row}>
            <Button small look="second" label={`See ${count(leftOut, 'clip')} left out`} onPress={onLeftOut} />
          </View>
        )}
        <Strip
          items={items}
          chosen={item?.key}
          onChoose={onChoose}
          onMove={(key, to) => {
            onChoose(key);
            edit((all) => move(all, key, to));
          }}
          onAdd={onAdd}
        />
        {item ? (
          <Card style={styles.controls}>
            <Trimmer
              key={item.key}
              item={item}
              onTry={(tried, showMs) => player.current?.changed([tried], showMs)}
              onTrim={(end, to) => edit((all) => trim(all, item.key, end, to))}
            />
            <View style={styles.row}>
              <Button
                small
                look="second"
                icon={ArrowLeft}
                label="Earlier"
                disabled={at === 0}
                onPress={() => edit((all) => move(all, item.key, at - 1))}
              />
              <Button
                small
                look="second"
                icon={ArrowRight}
                label="Later"
                disabled={at === items.length - 1}
                onPress={() => edit((all) => move(all, item.key, at + 1))}
              />
              <Button
                small
                look="second"
                icon={RotateCw}
                label="Rotate"
                onPress={() => edit((all) => turnOne(all, item.key))}
              />
              <Button small look="second" icon={Trash2} label="Remove" onPress={() => takeOut(item)} />
            </View>
          </Card>
        ) : (
          <ThemedText style={styles.note}>No clips in this reel. Tap the plus to add some.</ThemedText>
        )}
      </ScrollView>
      <View style={styles.bottom}>
        <Button label="Make reel" disabled={!item} onPress={onMake} />
      </View>
    </Screen>
  );
}

type PieceProps = {
  item: ReelItem;
  frame: { width: number; height: number };
  playerRef: RefObject<ReelPlayer<VideoPlayer> | null>;
};

function PieceStage({ item, frame, playerRef }: PieceProps) {
  const player = useReelPlayer([item]);
  // After a cut, a turn or Undo.
  useEffect(() => player.changed([item], item.fromMs), [player, item]);
  return (
    <View
      style={styles.fill}
      ref={() => {
        playerRef.current = player;
        return () => {
          if (playerRef.current === player) playerRef.current = null;
        };
      }}>
      <Stage player={player} frame={frame} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { gap: Spacing.three, paddingBottom: Spacing.three },
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: Spacing.two },
  note: { textAlign: 'center', paddingHorizontal: Spacing.four },
  controls: { marginHorizontal: Spacing.three, paddingHorizontal: Spacing.two, gap: Spacing.three },
  bottom: { paddingHorizontal: Spacing.three, paddingVertical: Spacing.two },
});
