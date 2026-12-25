import { Check, RectangleHorizontal } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { Still } from '@/components/still';
import { ThemedText } from '@/components/themed-text';
import { OnVideo, Radius, Spacing, TouchTarget } from '@/constants/theme';
import type { Clip } from '@/data/library';
import { shortClock, timeOfDay, videoLength } from '@/format';
import { useHour24 } from '@/hooks/use-hour24';
import { useTheme } from '@/hooks/use-theme';
import type { Tile } from './rows';

type Props = {
  row: Tile<Clip>[];
  /** Null hides the checkboxes. */
  selected: ReadonlySet<string> | null;
  onToggle: (id: string) => void;
  onOpen: (clip: Clip) => void;
};

export function ClipRow({ row, selected, onToggle, onOpen }: Props) {
  return (
    <View style={styles.row}>
      {row.map(({ item, wide }) => (
        <ClipTile
          key={item.id}
          clip={item}
          wide={wide}
          selected={selected?.has(item.id) ?? null}
          onToggle={() => onToggle(item.id)}
          onOpen={() => onOpen(item)}
        />
      ))}
    </View>
  );
}

type TileProps = {
  clip: Clip;
  wide: boolean;
  selected: boolean | null;
  onToggle: () => void;
  onOpen: () => void;
};

function ClipTile({ clip, wide, selected, onToggle, onOpen }: TileProps) {
  const theme = useTheme();
  const hour24 = useHour24();
  const time = timeOfDay(clip.startedAt, hour24);
  const sideways = clip.turns % 2 === 0 ? clip.width > clip.height : clip.height > clip.width;
  const notes = [clip.cutShort ? videoLength(clip.lengthMs) : null, clip.savedAt !== null ? 'Saved' : null]
    .filter(Boolean)
    .join(', ');
  return (
    <View style={[styles.tile, { flex: wide ? 2 : 1, backgroundColor: theme.backgroundSelected }]}>
      <Still clip={clip} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Clip from ${time}${notes ? `, ${notes}` : ''}`}
        onPress={onOpen}
        style={StyleSheet.absoluteFill}
      />
      <View style={styles.words} pointerEvents="none" importantForAccessibility="no-hide-descendants">
        <View style={styles.chip}>
          <ThemedText type="small" maxFontSizeMultiplier={1.5} style={styles.onVideo}>
            {shortClock(clip.startedAt, hour24)}
          </ThemedText>
          {sideways && <RectangleHorizontal size={14} color={OnVideo.text} />}
        </View>
        {notes !== '' && (
          <View style={styles.chip}>
            <ThemedText type="small" maxFontSizeMultiplier={1.5} style={styles.onVideo}>
              {notes}
            </ThemedText>
          </View>
        )}
      </View>
      {selected && <View pointerEvents="none" style={[styles.ring, { borderColor: theme.accent }]} />}
      {selected !== null && (
        <Pressable
          accessibilityRole="checkbox"
          accessibilityLabel={`Select the clip from ${time}`}
          accessibilityState={{ checked: selected }}
          onPress={onToggle}
          style={styles.check}>
          <View
            style={[
              styles.circle,
              { backgroundColor: selected ? theme.accent : OnVideo.button, borderColor: OnVideo.text },
            ]}>
            {selected && <Check size={16} strokeWidth={3} color={theme.onAccent} />}
          </View>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: Spacing.two, marginBottom: Spacing.two },
  tile: { height: 112, minWidth: 72, borderRadius: Radius.card, overflow: 'hidden' },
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
  circle: {
    width: 26,
    height: 26,
    borderWidth: 2,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
