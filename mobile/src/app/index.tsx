import { Paths } from 'expo-file-system';
import { useCallback, useState } from 'react';
import { Alert, Linking, ScrollView, Share, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useCameraPermission, useMicrophonePermission } from 'react-native-vision-camera';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import type { Plan } from '@/recording/session';
import {
  createTrial,
  deleteAllTrials,
  latestTrial,
  readLog,
  saveToGallery,
  type Trial,
} from '@/trial/files';
import { bytesNeeded } from '@/trial/runner';
import { TrialButton } from '@/trial/trial-button';
import { TrialSession } from '@/trial/trial-session';

const MINUTE = 60_000;
const HOUR: Plan = { clipMs: 15_000, gapMs: 5 * MINUTE, sessionMs: 60 * MINUTE };
const QUICK: Plan = { clipMs: 5_000, gapMs: 30_000, sessionMs: 3 * MINUTE };

/** Build step 1: a bare screen to try long recording on a real phone. Step 4 replaces it. */
export default function TrialScreen() {
  const camera = useCameraPermission();
  const microphone = useMicrophonePermission();
  const [running, setRunning] = useState<{ plan: Plan; trial: Trial } | null>(null);
  const [last, setLast] = useState(latestTrial);
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);
  const [refused, setRefused] = useState(false);

  const onDone = useCallback(() => {
    setLast(latestTrial());
    setRunning(null);
  }, []);

  if (running) return <TrialSession {...running} onDone={onDone} />;

  const start = async (plan: Plan) => {
    try {
      const allowed =
        (camera.hasPermission || (await camera.requestPermission())) &&
        (microphone.hasPermission || (await microphone.requestPermission()));
      setRefused(!allowed);
      if (!allowed) {
        setMessage('The trial needs the camera and the microphone.');
        return;
      }
      if (Paths.availableDiskSpace < bytesNeeded(plan)) {
        setMessage(`Free up ${(bytesNeeded(plan) / 1e9).toFixed(1)} GB first.`);
        return;
      }
      setMessage('');
      setRunning({ plan, trial: createTrial() });
    } catch (error) {
      setMessage(`Could not start: ${String(error)}`);
    }
  };

  const save = async (trial: Trial) => {
    setSaving(true);
    try {
      const { saved, unreadable } = await saveToGallery(trial);
      setMessage(`${saved} clips saved to the gallery. ${unreadable} could not be read.`);
    } catch (error) {
      setMessage(`Could not save: ${String(error)}`);
    } finally {
      setSaving(false);
    }
  };

  const share = (trial: Trial) =>
    Share.share({ message: readLog(trial) }).catch((error) =>
      setMessage(`Could not share: ${String(error)}`),
    );

  const askToDelete = () =>
    Alert.alert('Delete all trials?', 'Clips you saved to the gallery stay there.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          deleteAllTrials();
          setLast(null);
          setMessage('Deleted.');
        },
      },
    ]);

  return (
    <ThemedView style={styles.screen}>
      <SafeAreaView style={styles.screen}>
        <ScrollView contentContainerStyle={styles.content}>
          <ThemedText type="subtitle">Recording trial</ThemedText>
          <TrialButton label="Quick check, 3 minutes" onPress={() => start(QUICK)} />
          <TrialButton label="One-hour trial" onPress={() => start(HOUR)} />
          {message !== '' && <ThemedText accessibilityLiveRegion="polite">{message}</ThemedText>}
          {refused && <TrialButton label="Open settings" onPress={() => Linking.openSettings()} />}
          {last && (
            <>
              <ThemedText type="subtitle">Last trial</ThemedText>
              <TrialButton label="Share report" onPress={() => share(last)} />
              <TrialButton
                label={saving ? 'Saving' : 'Save clips to gallery'}
                disabled={saving}
                onPress={() => save(last)}
              />
              <TrialButton label="Delete all trials" disabled={saving} onPress={askToDelete} />
              <ThemedText type="code" selectable>
                {readLog(last)}
              </ThemedText>
            </>
          )}
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: Spacing.four, gap: Spacing.three },
});
