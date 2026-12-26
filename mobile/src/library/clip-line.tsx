import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

import { ThemedText } from '@/components/themed-text';
import type { Clip } from '@/data/library';
import type { ClipSize, Line } from './clip-lines';
import { ClipRow } from './clip-row';
import { useTheme } from '@/hooks/use-theme';
import { momentOf, seen, shiftFor, type Plan, type Point } from './zoom';

type LineProps = {
  line: Line;
  size: ClipSize;
  selected: ReadonlySet<string> | null;
  /** Without these it is only to be looked at. */
  onToggle?: (id: string) => void;
  onOpen?: (clip: Clip) => void;
  onShown: (id: string, shown: boolean) => void;
};

function LineWords({ line, size, ...rest }: LineProps) {
  return line.row ? (
    <ClipRow
      row={line.row}
      look={{ height: line.tileHeight, gap: size.gap, columns: size.columns, words: size.words }}
      {...rest}
    />
  ) : (
    <View style={styles.date}>
      <ThemedText type="strong" numberOfLines={1} maxFontSizeMultiplier={1.5} accessibilityRole="header">
        {line.date}
      </ThemedText>
    </View>
  );
}

export type Zooming = {
  /** As a logarithm. */
  pinched: Readonly<SharedValue<number>>;
  plan: SharedValue<Plan | null>;
  /** Where the clip under the fingers is in the list's window. */
  point: Readonly<SharedValue<Point>>;
  /** For each size, from 0 to 1: whether its pictures are there. */
  ready: readonly SharedValue<number>[];
  /** Above zero once the list has the new size in its place, under what still lies over it. */
  taken: SharedValue<number>;
};

const HERE = [{ translateX: 0 }, { translateY: 0 }, { scale: 1 }];

/** A date or a row of clips in the list. While pinching, all of them grow and shrink around the clip under the fingers. */
export function ClipLine({ pinched, plan, point, taken, width, ...props }: LineProps & Omit<Zooming, 'ready'> & { width: number }) {
  const { top, height } = props.line;
  const place = useAnimatedStyle(() => {
    const now = plan.get();
    const pinch = pinched.get();
    const from = now?.stops[now.at]?.to;
    if (!now || !from || pinch === 0 || taken.get() > 0) return { transform: HERE };
    const { x, y } = point.get();
    const scale = Math.exp(pinch);
    return {
      transform: [
        { translateX: shiftFor(width / 2, from.x, x, scale) },
        { translateY: shiftFor(top + height / 2, now.fromLine, now.fromLine + y - from.y, scale) },
        { scale },
      ],
    };
  });
  return (
    <Animated.View style={[{ height }, place]}>
      <LineWords {...props} />
    </Animated.View>
  );
}

type LayerProps = Omit<Zooming, 'taken'> & {
  /** Which of the sizes. */
  which: number;
  lines: readonly Line[];
  size: ClipSize;
  selected: ReadonlySet<string> | null;
  onShown: LineProps['onShown'];
  /** The room beside the clips. */
  side: number;
  /** The list's window, without what lies above the clips. */
  window: { width: number; height: number; clipTop: number };
  /** Where the first line lies in the window at the end. */
  firstLine: number;
};

/** Too little to see. At zero the phone would leave drawing it for the first time, which is slow, to when it has to show. */
const FAINT = 0.01;

/** Another size, as it will lie in the list. It comes in over the rows that are there now. */
export function OtherSize({ which, lines, size, selected, onShown, window, side, firstLine, pinched, plan, point, ready }: LayerProps) {
  const theme = useTheme();
  const { width, height, clipTop } = window;
  const place = useAnimatedStyle(() => {
    const now = plan.get();
    const stop = now?.stops[which];
    if (!now || !stop) return { opacity: 0, transform: HERE };
    const pinch = pinched.get();
    const { x, y } = point.get();
    const scale = Math.exp(pinch - stop.log);
    return {
      opacity: Math.max(FAINT, seen(now, momentOf(now, pinch), which, ready)),
      transform: [
        { translateX: shiftFor(width / 2, stop.to.x, x, scale) },
        { translateY: shiftFor(height / 2, stop.to.y, y, scale) },
        { scale },
      ],
    };
  });
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, top: -clipTop, width, height }, place]}>
      {/* Hides the size below it. */}
      <View style={{ position: 'absolute', left: -side, right: -side, top: 0, bottom: 0, backgroundColor: theme.background }} />
      {lines.map((line) => (
        <View key={line.key} style={{ position: 'absolute', left: 0, right: 0, top: firstLine + line.top, height: line.height }}>
          <LineWords line={line} size={size} selected={selected} onShown={onShown} />
        </View>
      ))}
    </Animated.View>
  );
}

const styles = StyleSheet.create({ date: { flex: 1, justifyContent: 'center' } });
