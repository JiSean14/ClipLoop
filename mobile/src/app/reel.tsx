import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';

/** Holds the place of Compile (build step 8) and Suggested edit (build step 9). */
export default function Reel() {
  const { kind } = useLocalSearchParams<{ kind?: string }>();
  return (
    <Screen title={kind === 'compile' ? 'Compile' : 'Suggested edit'}>
      <View style={styles.middle}>
        <ThemedText type="subtitle" style={styles.centered}>
          Not in this test version yet
        </ThemedText>
        <ThemedText themeColor="textSecondary" style={styles.centered}>
          Your clips are safe. Making reels comes in a later one.
        </ThemedText>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  middle: { flex: 1, justifyContent: 'center', padding: Spacing.four, gap: Spacing.two },
  centered: { textAlign: 'center' },
});
