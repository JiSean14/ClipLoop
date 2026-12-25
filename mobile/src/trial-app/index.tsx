import { Paths } from 'expo-file-system';
import { useCallback, useRef, useState } from 'react';
import { Alert, Linking, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useCameraPermission, useMicrophonePermission } from 'react-native-vision-camera';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { DEFAULT_QUALITY, QUALITIES, SHAKE_TEST, type Quality } from '@/recording/quality';
import type { EndReason, Plan } from '@/recording/session';
import { allTrials, createTrial, deleteAllTrials, deleteLeftovers, type Trial } from '@/trial/files';
import { bytesNeeded } from '@/recording/runner';
import { TrialButton } from '@/trial/trial-button';
import { TrialReport } from '@/trial/trial-report';
import { trackerBytesNeeded } from '@/trial/tracker-runner';
import { TrackerSession } from '@/trial/tracker-session';
import { TrialSession } from '@/trial/trial-session';

const MINUTE = 60_000;
const HOUR: Plan = { clipMs: 15_000, gapMs: 5 * MINUTE, sessionMs: 60 * MINUTE };
const QUICK: Plan = { clipMs: 5_000, gapMs: 30_000, sessionMs: 3 * MINUTE };
const SHAKE: Plan = { clipMs: 10_000, gapMs: 25_000, sessionMs: 25_000 };

const CAMERA_STUCK = 'The camera is stuck on a clip. Close the app fully and open it again.';

/** One trial records each setup in turn, all into one report. */
type Running =
  | { kind: 'timer'; plan: Plan; setups: readonly Quality[]; at: number; trial: Trial }
  | { kind: 'tracker'; quality: Quality; trial: Trial };

/** Build step 1: a bare screen to try long recording on a real phone. Step 4 replaces it. */
export default function TrialScreen() {
  const camera = useCameraPermission();
  const microphone = useMicrophonePermission();
  const [running, setRunning] = useState<Running | null>(null);
  const [quality, setQuality] = useState<Quality>(DEFAULT_QUALITY);
  const [trials, setTrials] = useState(allTrials);
  const [message, setMessage] = useState('');
  const [lockOn, setLockOn] = useState(false);
  const [refused, setRefused] = useState(false);
  const starting = useRef(false);
  /** Starting again while a recording is still open would crash the app. */
  const cameraStuck = useRef(false);

  const onTrackerDone = useCallback((cameraFree: boolean) => {
    setTrials(allTrials());
    if (!cameraFree) {
      cameraStuck.current = true;
      setMessage(CAMERA_STUCK);
    }
    setRunning(null);
  }, []);

  const onDone = useCallback((reason: EndReason, cameraFree: boolean) => {
    setTrials(allTrials());
    if (!cameraFree) {
      cameraStuck.current = true;
      setMessage(CAMERA_STUCK);
    } else if (reason === 'cutShort') {
      setMessage('Ended early: the last clip was interrupted. The report says why.');
    }
    setRunning((now) => {
      const next = now?.kind === 'timer' ? { ...now, at: now.at + 1 } : null;
      return next && cameraFree && reason === 'complete' && next.at < next.setups.length ? next : null;
    });
  }, []);

  if (running?.kind === 'tracker') {
    return <TrackerSession quality={running.quality} trial={running.trial} onDone={onTrackerDone} />;
  }
  if (running) {
    const { plan, setups, at, trial } = running;
    return (
      <TrialSession
        key={at}
        plan={plan}
        quality={setups[at]}
        trial={trial}
        part={at + 1}
        lockOn={lockOn}
        setLockOn={setLockOn}
        onDone={onDone}
      />
    );
  }

  const start = async (needed: number, run: (trial: Trial) => Running) => {
    if (starting.current) return;
    if (cameraStuck.current) {
      setMessage(CAMERA_STUCK);
      return;
    }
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
      if (Paths.availableDiskSpace < needed) {
        setMessage(`Free up ${(needed / 1e9).toFixed(1)} GB first.`);
        return;
      }
      setMessage('');
      setLockOn(false);
      deleteLeftovers();
      setRunning(run(createTrial()));
    } catch (error) {
      setMessage(`Could not start: ${String(error)}`);
    } finally {
      starting.current = false;
    }
  };

  const startTimer = (plan: Plan, setups: readonly Quality[]) =>
    start(bytesNeeded(plan, setups), (trial) => ({ kind: 'timer', plan, setups, at: 0, trial }));
  const startTracker = () =>
    start(trackerBytesNeeded(quality), (trial) => ({ kind: 'tracker', quality, trial }));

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
          <TrialButton label="Quick check, 3 minutes" onPress={() => startTimer(QUICK, [quality])} />
          <TrialButton
            label="Shake test, 1 minute"
            onPress={() => startTimer(SHAKE, SHAKE_TEST)}
          />
          <TrialButton label="One-hour trial" onPress={() => startTimer(HOUR, [quality])} />
          <TrialButton label="Movement tracker" onPress={startTracker} />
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
