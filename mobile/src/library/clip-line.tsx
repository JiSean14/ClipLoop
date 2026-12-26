import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

import { ThemedText } from '@/components/themed-text';
import type { Clip } from '@/data/library';
import type { ClipSize, Line } from './clip-lines';
import { ClipRow } from './clip-row';
import { momentOf, nextSeen, shiftFor, thisSeen, type Plan } from './zoom';

type LineProps = {
  line: Line;
  size: ClipSize;
  selected: ReadonlySet<string> | null;
  onToggle: (id: string) => void;
  onOpen: (clip: Clip) => void;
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

type Zooming = { pinched: SharedValue<number>; plan: SharedValue<Plan | null>; width: number };

/** A date or a row of clips in the list. While pinching, all of them grow and shrink around the clip under the fingers. */
export function ClipLine({ pinched, plan, width, ...props }: LineProps & Zooming) {
  const { top, height } = props.line;
  const place = useAnimatedStyle(() => {
    const now = plan.get();
    const pinch = pinched.get();
    if (!now || pinch === 0) return { opacity: 1, transform: [{ translateX: 0 }, { translateY: 0 }, { scale: 1 }] };
    const { side, part, scale } = momentOf(now, pinch);
    const right = side ? part * (side.to.x - now.from.x) : 0;
    const down = side ? part * (side.to.y - now.from.y) : 0;
    return {
      opacity: thisSeen(part),
      transform: [
        { translateX: shiftFor(width / 2, now.from.x, now.from.x + right, scale) },
        { translateY: shiftFor(top + height / 2, now.fromLine, now.fromLine + down, scale) },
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

type LayerProps = Omit<Zooming, 'width'> & {
  which: 'smaller' | 'larger';
  lines: readonly Line[];
  size: ClipSize;
  selected: ReadonlySet<string> | null;
  /** The list's window, without what lies above the clips. */
  window: { width: number; height: number; clipTop: number };
  /** Where the first line lies in the window at the end. */
  firstLine: number;
};

/** The next size, as it will lie in the list. It comes in over the rows that are there now. */
export function NextSize({ which, lines, size, selected, window, firstLine, pinched, plan }: LayerProps) {
  const { width, height, clipTop } = window;
  const place = useAnimatedStyle(() => {
    const now = plan.get();
    const side = now?.[which];
    const moment = now && momentOf(now, pinched.get());
    if (!now || !side || !moment || moment.side?.log !== side.log) {
      return { opacity: 0, transform: [{ translateX: 0 }, { translateY: 0 }, { scale: 1 }] };
    }
    const { part } = moment;
    const scale = moment.scale / Math.exp(side.log);
    const x = now.from.x + part * (side.to.x - now.from.x);
    const y = now.from.y + part * (side.to.y - now.from.y);
    return {
      opacity: nextSeen(part),
      transform: [
        { translateX: shiftFor(width / 2, side.to.x, x, scale) },
        { translateY: shiftFor(height / 2, side.to.y, y, scale) },
        { scale },
      ],
    };
  });
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, top: -clipTop, width, height }, place]}>
      {lines.map((line) => (
        <View key={line.key} style={{ position: 'absolute', left: 0, right: 0, top: firstLine + line.top, height: line.height }}>
          <LineWords line={line} size={size} selected={selected} onToggle={nothing} onOpen={nothing} />
        </View>
      ))}
    </Animated.View>
  );
}

const nothing = () => {};

const styles = StyleSheet.create({ date: { flex: 1, justifyContent: 'center' } });
