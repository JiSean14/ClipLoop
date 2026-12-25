import { useRouter } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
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
};

export function Screen({ title, children, left, right }: Props) {
  return (
    <ThemedView style={styles.fill}>
      <SafeAreaView style={styles.fill}>
        <View style={styles.top}>
          {left ?? <BackButton />}
          <ThemedText type="strong" accessibilityRole="header" numberOfLines={2} style={styles.title}>
            {title}
          </ThemedText>
          {right ?? <View style={styles.gap} />}
        </View>
        {children}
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
  title: { flex: 1, textAlign: 'center' },
  gap: { width: TouchTarget.normal },
});
