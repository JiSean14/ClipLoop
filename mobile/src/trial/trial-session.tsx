import * as Brightness from 'expo-brightness';
import { useKeepAwake } from 'expo-keep-awake';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Alert, AppState, BackHandler, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Camera, useVideoOutput, type Constraint } from 'react-native-vision-camera';

import { ThemedText } from '@/components/themed-text';
import { Colors, Spacing } from '@/constants/theme';
import type { Quality } from '@/recording/quality';
import type { PauseReason, Plan } from '@/recording/session';
import type { Trial } from './files';
import { realPhone } from './phone';
import { TrialRunner, type Snapshot } from './runner';
import { TrialButton } from './trial-button';

const DIM_BRIGHTNESS = 0.02;
const UNLOCK_HOLD_MS = 1500;

const PAUSED: Record<PauseReason, string> = {
  user: 'Paused.',
  call: 'Paused because of a call.',
  left: 'Paused because the app was interrupted.',
  heat: 'Your phone is too hot. Let it cool, then tap Resume.',
};

type Props = { plan: Plan; quality: Quality; trial: Trial; onDone: () => void };

export function TrialSession({ plan, quality, trial, onDone }: Props) {
  useKeepAwake();
  const output = useVideoOutput({
    targetResolution: quality.size,
    enableAudio: true,
  });
  // On Android the camera settles stabilisation before frame rate, so asking for both could
  // turn 60 into 30. Only ask for it at 30, so each result shows one thing.
  const constraints: Constraint[] =
    quality.fps > 30
      ? [{ fps: quality.fps }, { videoStabilizationMode: 'off' }]
      : [{ fps: quality.fps }, { videoStabilizationMode: 'standard' }];
  const [runner] = useState(() => new TrialRunner(realPhone(output, trial), plan, quality));
  const snapshot = useSyncExternalStore(runner.subscribe, runner.getSnapshot);
  const { dimmed, cameraOn, done } = snapshot;
  const [lockOn, setLockOn] = useState(false);
  const { kind } = snapshot.session.phase;
  // A paused session needs its Resume button, so the lock waits until recording goes on.
  const locked = lockOn && (kind === 'waiting' || kind === 'recording');

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      runner.note(`App: ${state}`);
      if (state !== 'active') runner.pause('left');
    });
    return () => subscription.remove();
  }, [runner]);

  useEffect(() => {
    if (!dimmed) return;
    const report = (error: unknown) => runner.note(`Brightness: ${String(error)}`);
    Brightness.setBrightnessAsync(DIM_BRIGHTNESS).catch(report);
    return () => {
      Brightness.restoreSystemBrightnessAsync().catch(report);
    };
  }, [dimmed, runner]);

  useEffect(() => {
    if (!locked) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => subscription.remove();
  }, [locked]);

  useEffect(() => {
    if (done) onDone();
  }, [done, onDone]);

  const unlock = () => {
    setLockOn(false);
    runner.brighten();
    runner.note('Unlocked');
  };
  const lock = () => {
    setLockOn(true);
    runner.note('Locked');
  };

  return (
    <View style={styles.screen}>
      <Camera
        style={StyleSheet.absoluteFill}
        device="back"
        isActive={cameraOn}
        outputs={[output]}
        constraints={constraints}
        onSessionConfigSelected={(config) =>
          runner.note(
            `Asked the camera for up to ${config.selectedFPS ?? '?'} frames/s, ` +
              `stabilisation ${config.selectedVideoStabilizationMode ?? 'none'}`,
          )
        }
        resizeMode="contain"
        onStarted={() => runner.note('Camera on')}
        onStopped={() => runner.note('Camera off')}
        onError={(error) => runner.note(`Camera error: ${error.message}`)}
        onInterruptionStarted={(reason) => runner.note(`Camera interrupted: ${reason}`)}
        onInterruptionEnded={() => runner.note('Camera interruption ended')}
      />
      {dimmed && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Brighten the screen"
          onPress={runner.brighten}
          style={[StyleSheet.absoluteFill, styles.black]}
        />
      )}
      <SafeAreaView style={styles.controls} pointerEvents="box-none">
        <Status snapshot={snapshot} locked={locked} />
        {!locked && <Controls snapshot={snapshot} runner={runner} onLock={lock} />}
      </SafeAreaView>
      {locked && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Screen locked. Activate to unlock"
          accessibilityActions={[{ name: 'activate' }]}
          onAccessibilityAction={unlock}
          delayLongPress={UNLOCK_HOLD_MS}
          onLongPress={unlock}
          style={StyleSheet.absoluteFill}
        />
      )}
    </View>
  );
}

function Status({ snapshot, locked }: { snapshot: Snapshot; locked: boolean }) {
  const { session, now, savedClips, dimmed } = snapshot;
  const { phase, totalClips, plan } = session;
  const [large, small] = (() => {
    switch (phase.kind) {
      case 'waiting':
        return [clock(phase.startsAt - now), `Clip ${phase.clip} of ${totalClips} starts in`];
      case 'recording':
        return [
          clock(phase.startedAt + plan.clipMs - now),
          `Recording clip ${phase.clip} of ${totalClips}`,
        ];
      case 'paused':
        return ['Paused', PAUSED[phase.reason]];
      case 'finished':
        return ['Done', 'Closing the last clip'];
    }
  })();
  return (
    <View style={styles.status} pointerEvents="none">
      <ThemedText style={styles.onBlack}>{small}</ThemedText>
      <ThemedText type="title" style={styles.onBlack}>
        {large}
      </ThemedText>
      <ThemedText style={styles.onBlack}>
        {savedClips} saved{dimmed && !locked ? '. Tap to brighten' : ''}
      </ThemedText>
      {locked && (
        <ThemedText style={styles.onBlack}>Locked. Hold anywhere to unlock.</ThemedText>
      )}
    </View>
  );
}

type ControlsProps = { snapshot: Snapshot; runner: TrialRunner; onLock: () => void };

function Controls({ snapshot, runner, onLock }: ControlsProps) {
  const { kind } = snapshot.session.phase;
  if (snapshot.dimmed || kind === 'finished') return null;
  return (
    <View style={styles.buttons}>
      {kind === 'paused' ? (
        <TrialButton label="Resume" onPress={runner.resume} />
      ) : (
        <>
          <TrialButton label="Lock" onPress={onLock} />
          <TrialButton label="Pause" onPress={() => runner.pause('user')} />
        </>
      )}
      <TrialButton label="Stop" onPress={() => askToStop(runner)} />
    </View>
  );
}

function askToStop(runner: TrialRunner) {
  const { savedClips } = runner.getSnapshot();
  Alert.alert('End this session?', `Your ${savedClips} clips are saved.`, [
    { text: 'Keep recording', style: 'cancel' },
    { text: 'End session', style: 'destructive', onPress: runner.stop },
  ]);
}

function clock(ms: number) {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.dark.background },
  black: { backgroundColor: Colors.dark.background },
  controls: { flex: 1, justifyContent: 'space-between', padding: Spacing.four },
  status: { alignItems: 'center', gap: Spacing.two },
  onBlack: { color: Colors.dark.text, textAlign: 'center' },
  buttons: { gap: Spacing.three },
});
