import { Paths } from 'expo-file-system';
import { useCallback, useRef, useState } from 'react';
import { Alert, Linking, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useCameraPermission, useMicrophonePermission } from 'react-native-vision-camera';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { QUALITIES, type Quality } from '@/recording/quality';
import type { Plan } from '@/recording/session';
import { allTrials, createTrial, deleteAllTrials, type Trial } from '@/trial/files';
import { bytesNeeded } from '@/trial/runner';
import { TrialButton } from '@/trial/trial-button';
import { TrialReport } from '@/trial/trial-report';
import { TrialSession } from '@/trial/trial-session';

const MINUTE = 60_000;
const HOUR: Plan = { clipMs: 15_000, gapMs: 5 * MINUTE, sessionMs: 60 * MINUTE };
const QUICK: Plan = { clipMs: 5_000, gapMs: 30_000, sessionMs: 3 * MINUTE };

/** Build step 1: a bare screen to try long recording on a real phone. Step 4 replaces it. */
export default function TrialScreen() {
  const camera = useCameraPermission();
  const microphone = useMicrophonePermission();
  const [running, setRunning] = useState<{ plan: Plan; quality: Quality; trial: Trial } | null>(
    null,
  );
  const [quality, setQuality] = useState<Quality>(QUALITIES[0]);
  const [trials, setTrials] = useState(allTrials);
  const [message, setMessage] = useState('');
  const [refused, setRefused] = useState(false);
  const starting = useRef(false);

  const onDone = useCallback(() => {
    setTrials(allTrials());
    setRunning(null);
  }, []);

  if (running) return <TrialSession {...running} onDone={onDone} />;

  const start = async (plan: Plan) => {
    if (starting.current) return;
    starting.current = true;
    try {
      const allowed =
        (camera.hasPermission || (await camera.requestPermission())) &&
        (microphone.hasPermission || (await microphone.requestPermission()));
      setRefused(!allowed);
      if (!allowed) {
        setMessage('The trial needs the camera and the microphone.');
        return;
      }
      const needed = bytesNeeded(plan, quality);
      if (Paths.availableDiskSpace < needed) {
        setMessage(`Free up ${(needed / 1e9).toFixed(1)} GB first.`);
        return;
      }
      setMessage('');
      setRunning({ plan, quality, trial: createTrial() });
    } catch (error) {
      setMessage(`Could not start: ${String(error)}`);
    } finally {
      starting.current = false;
    }
  };

  const askToDelete = () =>
    Alert.alert('Delete all trials?', 'Clips you saved to the gallery stay there.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          deleteAllTrials();
          setTrials([]);
          setMessage('Deleted.');
        },
      },
    ]);

  return (
    <ThemedView style={styles.screen}>
      <SafeAreaView style={styles.screen}>
        <ScrollView contentContainerStyle={styles.content}>
          <ThemedText type="subtitle">Recording trial</ThemedText>
          <ThemedText>Quality</ThemedText>
          {QUALITIES.map((choice) => (
            <TrialButton
              key={choice.label}
              label={choice === quality ? `✓ ${choice.label}` : choice.label}
              selected={choice === quality}
              onPress={() => setQuality(choice)}
            />
          ))}
          <ThemedText>Start</ThemedText>
          <TrialButton label="Quick check, 3 minutes" onPress={() => start(QUICK)} />
          <TrialButton label="One-hour trial" onPress={() => start(HOUR)} />
          {message !== '' && <ThemedText accessibilityLiveRegion="polite">{message}</ThemedText>}
          {refused && <TrialButton label="Open settings" onPress={() => Linking.openSettings()} />}
          {trials.map((trial) => (
            <TrialReport key={trial.folder.name} trial={trial} />
          ))}
          {trials.length > 0 && <TrialButton label="Delete all trials" onPress={askToDelete} />}
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: Spacing.four, gap: Spacing.three },
});
