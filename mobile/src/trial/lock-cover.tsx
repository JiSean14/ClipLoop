import { useEffect, useRef, useState } from 'react';
import { BackHandler, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Colors, Spacing } from '@/constants/theme';

export const UNLOCK_HOLD_MS = 1500;
/** A thumb drifts while walking, so the hold survives leaving the button by this much. */
const DRIFT = { top: 80, bottom: 80, left: 80, right: 80 };

/** Covers the whole screen and swallows every touch, except a hold on its own button. */
export function LockCover({ onUnlock }: { onUnlock: () => void }) {
  const [holding, setHolding] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => {
      subscription.remove();
      clearTimeout(timer.current);
    };
  }, []);

  // Timed here, because the built-in long press gives up when the finger moves slightly.
  const press = () => {
    setHolding(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(onUnlock, UNLOCK_HOLD_MS);
  };
  const release = () => {
    setHolding(false);
    clearTimeout(timer.current);
  };

  return (
    <View style={styles.cover} onStartShouldSetResponder={() => true}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Unlock the screen"
        accessibilityActions={[{ name: 'activate' }]}
        onAccessibilityAction={onUnlock}
        onPressIn={press}
        onPressOut={release}
        pressRetentionOffset={DRIFT}
        style={styles.button}>
        <ThemedText style={styles.label}>{holding ? 'Keep holding' : 'Hold with one finger to unlock'}</ThemedText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  cover: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  button: {
    minHeight: 72,
    justifyContent: 'center',
    paddingHorizontal: Spacing.five,
    borderRadius: Spacing.five,
    backgroundColor: Colors.dark.backgroundSelected,
  },
  label: { color: Colors.dark.text, textAlign: 'center' },
});
