import { Check, RectangleHorizontal } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { SharedStill } from '@/components/still';
import { ThemedText } from '@/components/themed-text';
import { OnVideo, Radius, Spacing, TouchTarget } from '@/constants/theme';
import type { Clip } from '@/data/library';
import { clock, exactTime, videoLength } from '@/format';
import { useHour24 } from '@/hooks/use-hour24';
import { useTheme } from '@/hooks/use-theme';
import type { Tile } from './rows';

type Props = {
  row: Tile<Clip>[];
  /** Null hides the checkboxes. */
  selected: ReadonlySet<string> | null;
  /** Without these it is only to be looked at, which is quicker to draw. */
  onToggle?: (id: string) => void;
  onOpen?: (clip: Clip) => void;
  /** Other than the usual mosaic. */
  look?: { height: number; gap: number; columns: number | null; words: boolean };
  /** Told when a clip's picture shows, and when it leaves. */
  onShown?: (id: string, shown: boolean) => void;
};

const USUAL = { height: 112, gap: Spacing.two, columns: null, words: true };

export function ClipRow({ row, selected, onToggle, onOpen, look = USUAL, onShown }: Props) {
  const { height, gap, columns, words } = look;
  const empty = columns === null ? 0 : columns - row.length;
  return (
    <View style={[styles.row, { gap, marginBottom: gap }]}>
      {row.map(({ item, wide }) => (
        <ClipTile
          key={item.id}
          clip={item}
          wide={wide}
          selected={selected?.has(item.id) ?? null}
          onToggle={onToggle && (() => onToggle(item.id))}
          onOpen={onOpen && (() => onOpen(item))}
          height={height}
          words={words}
          onShown={onShown}
        />
      ))}
      {/* Keeps the columns straight in the last row. */}
      {empty > 0 && <View style={{ flex: empty, marginLeft: (empty - 1) * gap }} />}
    </View>
  );
}

type TileProps = {
  clip: Clip;
  wide: boolean;
  selected: boolean | null;
  onToggle?: () => void;
  onOpen?: () => void;
  height: number;
  words: boolean;
  onShown: Props['onShown'];
};

function ClipTile({ clip, wide, selected, onToggle, onOpen, height, words, onShown }: TileProps) {
  const theme = useTheme();
  const sideways = clip.turns % 2 === 0 ? clip.width > clip.height : clip.height > clip.width;
  const saved = clip.savedAt !== null;
  return (
    <View style={[styles.tile, { flex: wide ? 2 : 1, height, backgroundColor: theme.backgroundSelected }, !words && styles.small]}>
      <SharedStill clip={clip} fine={words} onShown={onShown} />
      {onOpen && <OpenClip clip={clip} onOpen={onOpen} />}
      {words && (
        <View style={styles.words} pointerEvents="none" importantForAccessibility="no-hide-descendants">
          <View style={styles.chip}>
            <ThemedText type="small" maxFontSizeMultiplier={1.5} style={styles.onVideo}>
              {clock(Math.round(clip.lengthMs / 1000) * 1000)}
            </ThemedText>
            {sideways && <RectangleHorizontal size={14} color={OnVideo.text} />}
          </View>
          {saved && (
            <View style={styles.chip}>
              <ThemedText type="small" maxFontSizeMultiplier={1.5} style={styles.onVideo}>
                Saved
              </ThemedText>
            </View>
          )}
        </View>
      )}
      {selected && <View pointerEvents="none" style={[styles.ring, !words && styles.small, { borderColor: theme.accent }]} />}
      {selected !== null && (
        <View style={[styles.check, !words && styles.checkAll]}>
          <View
            style={[
              styles.circle,
              { backgroundColor: selected ? theme.accent : OnVideo.button, borderColor: OnVideo.text },
            ]}>
            {selected && <Check size={16} strokeWidth={3} color={theme.onAccent} />}
          </View>
          {onToggle && <TickClip clip={clip} selected={selected} onToggle={onToggle} />}
        </View>
      )}
    </View>
  );
}

function OpenClip({ clip, onOpen }: { clip: Clip; onOpen: () => void }) {
  const time = exactTime(clip.startedAt, useHour24());
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Clip from ${time}, ${videoLength(clip.lengthMs)}${clip.savedAt === null ? '' : ', Saved'}`}
      onPress={onOpen}
      style={StyleSheet.absoluteFill}
    />
  );
}

function TickClip({ clip, selected, onToggle }: { clip: Clip; selected: boolean; onToggle: () => void }) {
  const time = exactTime(clip.startedAt, useHour24());
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={`Select the clip from ${time}`}
      accessibilityState={{ checked: selected }}
      onPress={onToggle}
      style={StyleSheet.absoluteFill}
    />
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  tile: { minWidth: 0, borderRadius: Radius.card, overflow: 'hidden' },
  words: { position: 'absolute', left: 6, right: 6, bottom: 6, gap: Spacing.half, alignItems: 'flex-start' },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    paddingHorizontal: Spacing.two,
    borderRadius: Radius.small,
    backgroundColor: OnVideo.shade,
  },
  onVideo: { color: OnVideo.text },
  ring: { ...StyleSheet.absoluteFill, borderWidth: 3, borderRadius: Radius.card },
  check: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: TouchTarget.normal,
    height: TouchTarget.normal,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // A small tile is about as large as a finger, so all of it ticks the clip.
  checkAll: { width: '100%', height: '100%', alignItems: 'flex-end', justifyContent: 'flex-start', padding: Spacing.one },
  small: { borderRadius: Radius.small },
  circle: {
    width: 26,
    height: 26,
    borderWidth: 2,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
