import { StatusBar } from 'expo-status-bar';
import { X } from 'lucide-react-native';
import { Animated, BackHandler, Easing, Pressable, ScrollView, StyleSheet, useAnimatedValue, useWindowDimensions, View } from 'react-native';
import { useEffect } from 'react';
import { useReducedMotion } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Choice } from '@/components/choice';
import { IconButton } from '@/components/icon-button';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Upright } from '@/components/upright';
import { Radius, SCRIM, Spacing } from '@/constants/theme';
import { shortTime } from '@/format';
import { useReadFirst } from '@/hooks/use-read-first';
import { useTheme } from '@/hooks/use-theme';
import type { Turn } from '@/modules/video-tools';
import type { Quality } from '@/recording/quality';
import { CLIP_SECONDS, expected, GAP_SECONDS, SESSION_MINUTES, USUAL, type Setup } from '@/recording/setup';
import { Ruler } from './ruler';
import { summary } from './setup-notice';

export const sessionWords = (minutes: Setup['sessionMinutes']) =>
  minutes === null ? 'Until I stop' : shortTime(minutes * 60);

type Props = {
  setup: Setup;
  quality: Quality;
  qualities: readonly Quality[];
  turn: Turn;
  onChange: (choice: Partial<Setup>) => void;
  onClose: () => void;
};

export function SetupPanel({ setup, quality, qualities, turn, onChange, onClose }: Props) {
  const words = summary(expected(setup, quality.bytesPerSecond), setup.sessionMinutes === null);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => subscription.remove();
  }, [onClose]);

  const heading = useReadFirst();

  // Not Reanimated: on a virtual phone it sometimes lost this animation, as the panel had only just been added. Then the
  // panel stayed below the screen. `.github/scripts/open-settings.py` counts how often that happens.
  const { height } = useWindowDimensions();
  const still = useReducedMotion();
  const shown = useAnimatedValue(0);
  useEffect(() => {
    const slide = Animated.timing(shown, {
      toValue: 1,
      duration: still ? 0 : 220,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    });
    slide.start();
    return () => slide.stop();
  }, [shown, still]);
  const slid = { transform: [{ translateY: shown.interpolate({ inputRange: [0, 1], outputRange: [height, 0] }) }] };

  return (
    <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
      <StatusBar style="light" />
      <Animated.View style={[StyleSheet.absoluteFill, styles.scrim, { opacity: shown }]}>
        {/* A screen reader has the button with the cross. */}
        <Pressable accessible={false} importantForAccessibility="no" onPress={onClose} style={StyleSheet.absoluteFill} />
      </Animated.View>
      <SafeAreaView style={styles.fill} pointerEvents="box-none">
        <View style={styles.fill} pointerEvents="box-none">
          <Upright turn={turn} style={styles.bottom}>
            <Animated.View style={[styles.limit, slid]}>
              <ThemedView style={styles.panel}>
                <View style={[styles.row, styles.title]}>
                  <View ref={heading} accessible accessibilityRole="header" style={styles.label}>
                    <ThemedText type="strong">Session settings</ThemedText>
                  </View>
                  <IconButton label="Close settings" icon={X} onPress={onClose} />
                </View>
                <ScrollView contentContainerStyle={styles.content}>
                  <Setting
                    turn={turn}
                    label="One clip every"
                    choices={GAP_SECONDS}
                    usual={USUAL.gapSeconds}
                    value={setup.gapSeconds}
                    words={shortTime}
                    onChange={(gapSeconds) => onChange({ gapSeconds })}
                  />
                  <Setting
                    turn={turn}
                    label="Each clip lasts"
                    choices={CLIP_SECONDS}
                    usual={USUAL.clipSeconds}
                    value={setup.clipSeconds}
                    words={shortTime}
                    onChange={(clipSeconds) => onChange({ clipSeconds })}
                  />
                  <Setting
                    turn={turn}
                    label="Session"
                    choices={SESSION_MINUTES}
                    usual={USUAL.sessionMinutes}
                    value={setup.sessionMinutes}
                    words={sessionWords}
                    onChange={(sessionMinutes) => onChange({ sessionMinutes })}
                  />
                  <Choice
                    label="Quality"
                    chosen={quality.id}
                    choices={(qualities.length > 0 ? qualities : [quality]).map(({ id, label }) => ({ value: id, label }))}
                    onChange={(id) => onChange({ quality: id })}
                  />
                  <View accessible accessibilityLiveRegion="polite">
                    <View style={[styles.row, styles.wraps]}>
                      <ThemedText type="strong">{words.clips}</ThemedText>
                      <ThemedText themeColor="textSecondary">{words.video}</ThemedText>
                    </View>
                    <ThemedText type="small" themeColor="textSecondary">
                      {words.size}
                    </ThemedText>
                  </View>
                </ScrollView>
              </ThemedView>
            </Animated.View>
          </Upright>
        </View>
      </SafeAreaView>
    </View>
  );
}

type SettingProps<T> = {
  label: string;
  choices: readonly T[];
  usual: ReadonlyMap<T, string>;
  value: T;
  words: (choice: T) => string;
  onChange: (choice: T) => void;
  turn: Turn;
};

function Setting<T>(props: SettingProps<T>) {
  const theme = useTheme();
  return (
    <View>
      <View style={styles.row} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <ThemedText themeColor="textSecondary" style={styles.label}>
          {props.label}
        </ThemedText>
        <ThemedText type="strong" style={styles.value}>
          {props.words(props.value)}
        </ThemedText>
      </View>
      <Ruler {...props} line={theme.border} marker={theme.marker} behind={theme.background} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  scrim: { backgroundColor: SCRIM },
  bottom: { justifyContent: 'flex-end', alignItems: 'center' },
  limit: { width: '100%', maxWidth: 560, maxHeight: '100%' },
  panel: { borderRadius: Radius.camera, overflow: 'hidden', maxHeight: '100%', paddingTop: Spacing.two },
  content: { paddingHorizontal: Spacing.four, paddingBottom: Spacing.four, gap: Spacing.three },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
    paddingHorizontal: Spacing.half,
  },
  wraps: { flexWrap: 'wrap' },
  // Large text breaks the label, not "15 sec".
  label: { flexShrink: 1 },
  title: { paddingLeft: Spacing.four, paddingRight: Spacing.three },
  value: { flexShrink: 0, fontSize: 20, lineHeight: 28 },
});
