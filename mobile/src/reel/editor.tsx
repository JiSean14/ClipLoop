import { randomUUID } from 'expo-crypto';
import {
  EyeOff,
  Images,
  Pause,
  Play,
  RectangleVertical,
  Redo2,
  RotateCw,
  Scissors,
  Trash2,
  Undo2,
  X,
  type LucideIcon,
} from 'lucide-react-native';
import type { VideoPlayer } from 'expo-video';
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { IconButton } from '@/components/icon-button';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing, TouchTarget } from '@/constants/theme';
import { clock, count } from '@/format';
import { useTheme } from '@/hooks/use-theme';
import { canSplit, frameOf, move, remove, split, trim, turnAll, turnOne, type Items } from './reel';
import type { Point, ReelPlayer } from './reel-player';
import { Stage } from './stage';
import { Timeline } from './timeline';
import { useReelPlayer } from './use-reel-player';
import type { useReel } from './use-reel';

type Props = {
  title: string;
  /** When the clips were too poor to choose from. */
  warning?: string;
  onWarned: () => void;
  reel: ReturnType<typeof useReel>;
  /** The clip to start with, such as one that was just added. */
  chosen: string | undefined;
  /** How many clips Suggested edit did not use. */
  leftOut: number;
  onLeftOut: () => void;
  onAdd: () => void;
  onMake: () => void;
};

/** The reel in a big picture, its clips on a timeline below, and tools for the reel or for the chosen clip. */
export function Editor({ title, warning, onWarned, reel, chosen: first, leftOut, onLeftOut, onAdd, onMake }: Props) {
  const theme = useTheme();
  const { items } = reel;
  const player = useReelPlayer(items, first);
  const chosen = useSyncExternalStore(player.subscribe, () => player.get().solo);

  /** What to show after the next change. Otherwise the picture stays where it is. */
  const next = useRef<Point | null>(null);
  const edit = (change: (items: Items) => Items, point: Point | null = null) => {
    next.current = point;
    reel.edit(change);
  };
  const step = (go: () => void) => {
    next.current = null;
    go();
  };
  useEffect(() => {
    player.setItems(items, next.current ?? undefined);
    next.current = null;
  }, [player, items]);

  const splitHere = () => {
    const point = player.point();
    if (!point) return;
    const key = randomUUID();
    edit((all) => split(all, point.key, point.clipMs, key), { key, clipMs: point.clipMs });
  };

  return (
    <Screen
      title={title}
      narrow
      right={<Button small label="Make reel" disabled={items.length === 0} onPress={onMake} />}>
      {/* Only scrolls when the text is large or the screen is small. */}
      <ScrollView contentContainerStyle={styles.content}>
        {warning && (
          <Card style={styles.warning}>
            <ThemedText type="small" style={styles.fill}>
              {warning}
            </ThemedText>
            <IconButton label="Close this message" icon={X} fill="transparent" onPress={onWarned} />
          </Card>
        )}
        <View style={styles.picture}>
          {items.length > 0 ? (
            // Outside the layout: on Android its height would otherwise push the tools off the screen.
            <View style={StyleSheet.absoluteFill}>
              <Stage player={player} frame={frameOf(items)} />
            </View>
          ) : (
            <ThemedText style={styles.empty}>No clips in this reel. Tap Add clips to add some.</ThemedText>
          )}
        </View>
        <View style={styles.controls}>
          <PlayButton player={player} disabled={items.length === 0} />
          <Time player={player} />
          <IconButton label="Undo" icon={Undo2} disabled={!reel.canUndo} onPress={() => step(reel.undo)} />
          <IconButton label="Redo" icon={Redo2} disabled={!reel.canRedo} onPress={() => step(reel.redo)} />
        </View>
        <View style={[styles.timeline, { borderColor: theme.backgroundSelected }]}>
          <Timeline
            items={items}
            player={player}
            onChoose={(key) => (key === null ? player.playAll() : player.playAlone(key))}
            onMove={(key, to) => {
              const item = items.find((one) => one.key === key);
              edit((all) => move(all, key, to), item && { key, clipMs: item.fromMs });
            }}
            onTrim={(key, end, ms) => edit((all) => trim(all, key, end, ms), { key, clipMs: ms })}
          />
        </View>
        <View style={styles.tools}>
          {chosen === null ? (
            <>
              <Tool icon={Images} label="Add clips" onPress={onAdd} />
              {leftOut > 0 && (
                <Tool icon={EyeOff} label="Left out" number={leftOut} words={`Left out, ${count(leftOut, 'clip')}`} onPress={onLeftOut} />
              )}
              <Tool
                icon={RectangleVertical}
                label="Rotate reel"
                disabled={items.length === 0}
                onPress={() => edit(turnAll)}
              />
            </>
          ) : (
            <>
              <SplitTool player={player} items={items} onPress={splitHere} />
              <Tool icon={RotateCw} label="Rotate" onPress={() => edit((all) => turnOne(all, chosen))} />
              <Tool icon={Trash2} label="Remove" onPress={() => edit((all) => remove(all, chosen))} />
            </>
          )}
        </View>
      </ScrollView>
    </Screen>
  );
}

type PlayerProps = { player: ReelPlayer<VideoPlayer> };

function PlayButton({ player, disabled }: PlayerProps & { disabled: boolean }) {
  const playing = useSyncExternalStore(player.subscribe, () => player.get().playing);
  return (
    <IconButton label={playing ? 'Pause' : 'Play'} icon={playing ? Pause : Play} disabled={disabled} onPress={player.toggle} />
  );
}

/** One step of a screen reader through the reel. */
const STEP_MS = 1000;
const mark = (ms: number) => clock(Math.round(ms / 1000) * 1000);

/** The time of what plays: the whole reel, or the chosen clip. */
function Time({ player }: PlayerProps) {
  const { atMs, startMs, endMs } = useSyncExternalStore(player.subscribe, player.get);
  const [now, all] = [mark(atMs - startMs), mark(endMs - startMs)];
  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel="Place in the reel"
      accessibilityValue={{ text: `${now} of ${all}` }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={({ nativeEvent: { actionName } }) =>
        player.seek(atMs + (actionName === 'increment' ? STEP_MS : -STEP_MS))
      }
      style={styles.time}>
      <ThemedText themeColor="textSecondary" numberOfLines={1}>
        <ThemedText type="strong">{now}</ThemedText> / {all}
      </ThemedText>
    </View>
  );
}

function SplitTool({ player, items, onPress }: PlayerProps & { items: Items; onPress: () => void }) {
  const possible = useSyncExternalStore(player.subscribe, () => {
    const point = player.point();
    const item = items.find(({ key }) => key === point?.key);
    return item !== undefined && point !== null && canSplit(item, point.clipMs);
  });
  return <Tool icon={Scissors} label="Split" disabled={!possible} onPress={onPress} />;
}

type ToolProps = {
  icon: LucideIcon;
  label: string;
  /** Spoken by screen readers instead of the label. */
  words?: string;
  /** In a badge on the icon. */
  number?: number;
  disabled?: boolean;
  onPress: () => void;
};

function Tool({ icon: Icon, label, words, number, disabled = false, onPress }: ToolProps) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={words ?? label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.tool, (pressed || disabled) && styles.faded]}>
      <View style={[styles.icon, { backgroundColor: theme.backgroundElement }]}>
        <Icon size={22} color={theme.text} />
        {number !== undefined && (
          <View style={[styles.badge, { backgroundColor: theme.accent }]}>
            <ThemedText type="small" maxFontSizeMultiplier={1.3} style={[styles.number, { color: theme.onAccent }]}>
              {number}
            </ThemedText>
          </View>
        )}
      </View>
      <ThemedText type="small" style={styles.label}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { flexGrow: 1 },
  warning: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, marginHorizontal: Spacing.three, marginBottom: Spacing.two },
  picture: { flex: 1, minHeight: 240, justifyContent: 'center' },
  empty: { textAlign: 'center', paddingHorizontal: Spacing.four },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  time: { flex: 1, minHeight: TouchTarget.normal, justifyContent: 'center', paddingLeft: Spacing.one },
  timeline: { borderTopWidth: StyleSheet.hairlineWidth },
  tools: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingHorizontal: Spacing.two,
    paddingTop: Spacing.two,
    paddingBottom: Spacing.three,
  },
  tool: { flex: 1, maxWidth: 120, alignItems: 'center', gap: 6 },
  icon: { width: 76, height: TouchTarget.normal, borderRadius: Radius.small, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: -6, right: -6, minWidth: 20, paddingHorizontal: 5, borderRadius: Radius.full, alignItems: 'center' },
  number: { fontSize: 12, lineHeight: 20 },
  label: { textAlign: 'center' },
  faded: { opacity: 0.5 },
});
