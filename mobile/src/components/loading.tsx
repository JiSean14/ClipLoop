import { ActivityIndicator, StyleSheet } from 'react-native';

import { ThemedView } from '@/components/themed-view';
import { useTheme } from '@/hooks/use-theme';

export function Loading() {
  return (
    <ThemedView style={styles.middle}>
      <ActivityIndicator color={useTheme().accent} accessibilityLabel="Loading" />
    </ThemedView>
  );
}

const styles = StyleSheet.create({ middle: { flex: 1, alignItems: 'center', justifyContent: 'center' } });
