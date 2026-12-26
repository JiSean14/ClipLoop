import { StatusBar } from 'expo-status-bar';
import { X } from 'lucide-react-native';
import { BackHandler, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useEffect, useState } from 'react';
import Animated, { FadeIn, SlideInDown } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { IconButton } from '@/components/icon-button';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Upright } from '@/components/upright';
import { Radius, SCRIM, Spacing, TouchTarget } from '@/constants/theme';
import { chooseLook, LOOKS, savedLook, type Look } from '@/data/look';
import { shortTime } from '@/format';
import { useTheme } from '@/hooks/use-theme';
import type { Turn } from '@/modules/video-tools';
import type { Quality } from '@/recording/quality';
import { CLIP_SECONDS, expected, GAP_SECONDS, SESSION_MINUTES, type Setup } from '@/recording/setup';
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

  return (
    <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
      <StatusBar style="light" />
      <Animated.View entering={FadeIn.duration(150)} style={[StyleSheet.absoluteFill, styles.scrim]}>
        {/* A screen reader has the button with the cross. */}
        <Pressable accessible={false} importantForAccessibility="no" onPress={onClose} style={StyleSheet.absoluteFill} />
      </Animated.View>
      <SafeAreaView style={styles.fill} pointerEvents="box-none">
        <View style={styles.fill} pointerEvents="box-none">
          <Upright turn={turn} style={styles.bottom}>
            <Animated.View entering={SlideInDown.duration(220)} style={styles.limit}>
              <ThemedView style={styles.panel}>
                <View style={[styles.row, styles.title]}>
                  <ThemedText type="strong" accessibilityRole="header">
                    Settings
                  </ThemedText>
                  <IconButton label="Close settings" icon={X} onPress={onClose} />
                </View>
                <ScrollView contentContainerStyle={styles.content}>
                  <Setting
                    turn={turn}
                    label="One clip every"
                    choices={GAP_SECONDS}
                    value={setup.gapSeconds}
                    words={shortTime}
                    onChange={(gapSeconds) => onChange({ gapSeconds })}
                  />
                  <Setting
                    turn={turn}
                    label="Each clip lasts"
                    choices={CLIP_SECONDS}
                    value={setup.clipSeconds}
                    words={shortTime}
                    onChange={(clipSeconds) => onChange({ clipSeconds })}
                  />
                  <Setting
                    turn={turn}
                    label="Session"
                    choices={SESSION_MINUTES}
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
                    <View style={styles.row}>
                      <ThemedText type="strong">{words.clips}</ThemedText>
                      <ThemedText themeColor="textSecondary">{words.video}</ThemedText>
                    </View>
                    <ThemedText type="small" themeColor="textSecondary">
                      {words.size}
                    </ThemedText>
                  </View>
                  <LookChoice />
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
        <ThemedText themeColor="textSecondary">{props.label}</ThemedText>
        <ThemedText type="strong" style={styles.value}>
          {props.words(props.value)}
        </ThemedText>
      </View>
      <Ruler {...props} line={theme.border} marker={theme.marker} />
    </View>
  );
}

const LOOK_WORDS: Record<Look, string> = { auto: 'Automatic', light: 'Light', dark: 'Dark' };

function LookChoice() {
  const [look, setLook] = useState(savedLook);
  return (
    <Choice
      label="Light or dark"
      hint={look === 'auto' ? 'Follows your phone.' : undefined}
      chosen={look}
      choices={LOOKS.map((value) => ({ value, label: LOOK_WORDS[value] }))}
      onChange={(choice) => {
        setLook(choice);
        chooseLook(choice);
      }}
    />
  );
}

type ChoiceProps<T extends string> = {
  label: string;
  hint?: string;
  chosen: T;
  choices: readonly { value: T; label: string }[];
  onChange: (choice: T) => void;
};

function Choice<T extends string>({ label, hint, chosen, choices, onChange }: ChoiceProps<T>) {
  const theme = useTheme();
  return (
    <View style={styles.choice} accessibilityRole="radiogroup" accessibilityLabel={label}>
      <ThemedText themeColor="textSecondary">{label}</ThemedText>
      <View style={styles.pills}>
        {choices.map(({ value, label: words }) => {
          const selected = value === chosen;
          return (
            <Pressable
              key={value}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              onPress={() => onChange(value)}
              style={[styles.pill, { backgroundColor: selected ? theme.accent : theme.backgroundSelected }]}>
              <ThemedText type="strong" themeColor={selected ? 'onAccent' : 'text'}>
                {words}
              </ThemedText>
            </Pressable>
          );
        })}
      </View>
      {hint !== undefined && (
        <ThemedText type="small" themeColor="textSecondary">
          {hint}
        </ThemedText>
      )}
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
  title: { paddingLeft: Spacing.four, paddingRight: Spacing.three },
  value: { fontSize: 20, lineHeight: 28 },
  choice: { gap: Spacing.two },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  pill: {
    minHeight: TouchTarget.normal,
    justifyContent: 'center',
    borderRadius: Radius.full,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
});
