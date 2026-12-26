import { NavigationBar } from 'expo-navigation-bar';
import { StatusBar } from 'expo-status-bar';
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Upright } from '@/components/upright';
import { Radius, SCRIM, Spacing } from '@/constants/theme';
import { useReadFirst } from '@/hooks/use-read-first';
import type { Turn } from '@/modules/video-tools';

type Props = { title: string; text?: string; turn?: Turn; children: ReactNode };

/** The camera screen's own question, because the phone's alerts do not turn with a locked screen. */
export function Question({ title, text, turn = 0, children }: Props) {
  const heading = useReadFirst();
  return (
    <View style={styles.cover} accessibilityViewIsModal onStartShouldSetResponder={() => true}>
      <StatusBar style="light" />
      <NavigationBar style="light" />
      <Upright turn={turn} style={styles.middle}>
        <ThemedView style={styles.card}>
          <ScrollView contentContainerStyle={styles.content}>
            <View ref={heading} accessible accessibilityRole="header">
              <ThemedText type="subtitle">{title}</ThemedText>
            </View>
            {text !== undefined && <ThemedText themeColor="textSecondary">{text}</ThemedText>}
            {children}
          </ScrollView>
        </ThemedView>
      </Upright>
    </View>
  );
}

const styles = StyleSheet.create({
  cover: { ...StyleSheet.absoluteFill, backgroundColor: SCRIM },
  middle: { alignItems: 'center', justifyContent: 'center', padding: Spacing.four },
  card: { width: '100%', maxWidth: 420, maxHeight: '100%', borderRadius: Radius.camera, overflow: 'hidden' },
  content: { padding: Spacing.four, gap: Spacing.three },
});
