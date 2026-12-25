import { useKeepAwake } from 'expo-keep-awake';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Alert, AppState, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Camera, useOrientation, useVideoOutput, type CameraOrientation, type Constraint } from 'react-native-vision-camera';

import { ThemedText } from '@/components/themed-text';
import { Colors, Spacing } from '@/constants/theme';
import type { Body, Turn } from '@/modules/video-tools';
import { BODY } from '@/recording/movement';
import type { Quality } from '@/recording/quality';
import type { Trial } from './files';
import { trackerPhone } from './phone';
import { TrackerRunner, type TrackerSnapshot } from './tracker-runner';
import { TrialButton } from './trial-button';

/** Android names the way the phone is held by the side that points up: `left` is its left side. */
const TURNS: Record<CameraOrientation, Turn> = { up: 0, left: 90, down: 180, right: 270 };

const LARGE: Record<TrackerSnapshot['state'], string> = {
  starting: 'Starting',
  looking: 'Looking for you',
  still: 'Holding',
  moving: 'Moving',
  paused: 'Paused',
  finished: 'Saving',
};

const FIGURE = 160;
const DOT = 8;

type Props = { quality: Quality; trial: Trial; onDone: (cameraFree: boolean) => void };

export function TrackerSession({ quality, trial, onDone }: Props) {
  useKeepAwake();
  const output = useVideoOutput({ targetResolution: quality.size, enableAudio: true });
  const constraints: Constraint[] = [
    { fps: quality.fps },
    { videoStabilizationMode: quality.stabilise ? 'standard' : 'off' },
  ];
  const held = useOrientation('device') ?? 'up';
  const [runner] = useState(() => new TrackerRunner(trackerPhone(output, trial), quality));
  const snapshot = useSyncExternalStore(runner.subscribe, runner.getSnapshot);
  const { state, body, done, cameraFree, cameraWanted } = snapshot;

  useEffect(() => runner.heldChanged(TURNS[held]), [held, runner]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (now) => {
      runner.note(`App: ${now}`);
      if (now !== 'active') runner.pause('left');
    });
    return () => subscription.remove();
  }, [runner]);

  useEffect(() => {
    if (done) onDone(cameraFree);
  }, [done, cameraFree, onDone]);

  return (
    <View style={styles.screen}>
      <Camera
        device="back"
        isActive={cameraWanted}
        outputs={[output]}
        constraints={constraints}
        style={StyleSheet.absoluteFill}
        resizeMode="contain"
        onStarted={() => runner.cameraChanged(true)}
        onStopped={() => runner.cameraChanged(false)}
        onError={(error) => runner.note(`Camera error: ${error.message}`)}
        onInterruptionStarted={(reason) => runner.note(`Camera interrupted: ${reason}`)}
      />
      <SafeAreaView style={styles.controls} pointerEvents="box-none">
        <View style={styles.status} pointerEvents="none">
          <ThemedText type="title" style={styles.onBlack}>
            {LARGE[state]}
          </ThemedText>
          <ThemedText style={styles.onBlack}>
            {snapshot.pausedFor === 'heat'
              ? 'Your phone is too hot. Let it cool, then tap Resume.'
              : `${snapshot.savedClips} saved`}
          </ThemedText>
          {body && <Figure body={body} />}
        </View>
        {state !== 'finished' && (
          <View style={styles.buttons}>
            {state === 'paused' ? (
              <TrialButton label="Resume" onPress={runner.resume} />
            ) : (
              <TrialButton label="Pause" onPress={() => runner.pause('user')} />
            )}
            <TrialButton label="Stop" onPress={() => askToStop(runner)} />
          </View>
        )}
      </SafeAreaView>
    </View>
  );
}

/** What the tracker sees, so it is clear when it loses someone. */
function Figure({ body }: { body: Body }) {
  return (
    <View
      accessibilityLabel="The tracker sees you"
      style={[styles.figure, { width: body.width * FIGURE, height: body.height * FIGURE }]}>
      {BODY.map((index) => {
        const joint = body.joints[index];
        if (!joint || joint.sure < 0.5) return null;
        return (
          <View key={index} style={[styles.dot, { left: joint.x * FIGURE, top: joint.y * FIGURE }]} />
        );
      })}
    </View>
  );
}

function askToStop(runner: TrackerRunner) {
  Alert.alert('End this session?', `Your ${runner.getSnapshot().savedClips} clips are saved.`, [
    { text: 'Keep recording', style: 'cancel' },
    { text: 'End session', style: 'destructive', onPress: runner.stop },
  ]);
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.dark.background },
  controls: { flex: 1, justifyContent: 'space-between', padding: Spacing.four },
  status: { alignItems: 'center', gap: Spacing.two },
  onBlack: { color: Colors.dark.text, textAlign: 'center' },
  buttons: { gap: Spacing.three },
  figure: { backgroundColor: Colors.dark.backgroundElement, overflow: 'hidden' },
  dot: {
    position: 'absolute',
    width: DOT,
    height: DOT,
    marginLeft: -DOT / 2,
    marginTop: -DOT / 2,
    borderRadius: DOT / 2,
    backgroundColor: Colors.dark.text,
  },
});
