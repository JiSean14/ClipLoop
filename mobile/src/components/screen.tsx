import { useRouter } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { IconButton } from '@/components/icon-button';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing, TouchTarget } from '@/constants/theme';

type Props = {
  title: string;
  children: ReactNode;
  /** Instead of Back. */
  left?: ReactNode;
  right?: ReactNode;
  /** Beside a wide button, large text would break in the middle of a word. */
  narrow?: boolean;
  /** Makes the title a button. */
  onTitle?: () => void;
};

export function Screen({ title, children, left, right, narrow = false, onTitle }: Props) {
  return (
    <ThemedView style={styles.fill}>
      <SafeAreaView style={styles.fill}>
        <View style={styles.top}>
          {left ?? <BackButton />}
          <Pressable
            disabled={!onTitle}
            onPress={onTitle}
            accessibilityRole={onTitle ? 'button' : 'header'}
            accessibilityHint={onTitle && 'Opens Edit session'}
            style={styles.title}>
            <ThemedText type="strong" numberOfLines={2} maxFontSizeMultiplier={narrow ? 1.4 : undefined} style={styles.centered}>
              {title}
            </ThemedText>
          </Pressable>
          {right ?? <View style={styles.gap} />}
        </View>
        {/* What floats over a screen is placed in this, so it stays clear of the phone's own buttons. */}
        <View style={styles.fill}>{children}</View>
      </SafeAreaView>
    </ThemedView>
  );
}

function BackButton() {
  const router = useRouter();
  return (
    <IconButton
      label="Back"
      icon={ChevronLeft}
      onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
    />
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  top: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
  },
  title: { flex: 1, minHeight: TouchTarget.normal, justifyContent: 'center' },
  centered: { textAlign: 'center' },
  gap: { width: TouchTarget.normal },
});
