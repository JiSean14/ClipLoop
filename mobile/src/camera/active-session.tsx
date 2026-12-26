import * as Brightness from 'expo-brightness';
import { useKeepAwake } from 'expo-keep-awake';
import { useEffect, useEffectEvent, useState, useSyncExternalStore } from 'react';
import { AccessibilityInfo, AppState, BackHandler, Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { Question } from '@/components/question';
import { Spacing } from '@/constants/theme';
import { count } from '@/format';
import type { Turn } from '@/modules/video-tools';
import { LockCover } from '@/recording/lock-cover';
import type { SessionRunner, Snapshot } from '@/recording/runner';
import { trayIsOnPicture, type Places } from './layout';
import { Controls, Countdown, Marks, wordsFor } from './recording-view';

const DIM_BRIGHTNESS = 0.02;

/** Where Pause and Stop were, seen from how the phone is held. */
const LOCK_PLACE: Record<Turn, ViewStyle> = {
  0: { alignItems: 'center', justifyContent: 'flex-end', paddingBottom: Spacing.five },
  90: { alignItems: 'flex-end', justifyContent: 'center', paddingRight: Spacing.two },
  180: { alignItems: 'center', justifyContent: 'flex-start', paddingTop: Spacing.five },
  270: { alignItems: 'flex-start', justifyContent: 'center', paddingLeft: Spacing.two },
};

const savedWords = (clips: number) =>
  clips === 0
    ? 'No clips are saved yet.'
    : `Your ${count(clips, 'clip')} ${clips === 1 ? 'is' : 'are'} saved.`;

export type ScreenWish = { cameraOn: boolean; dimmed: boolean; locked: boolean };

type Props = {
  runner: SessionRunner;
  turn: Turn;
  zoom: number;
  places: Places;
  onScreen: (screen: ScreenWish) => void;
  onFinished: (reason: string, snapshot: Snapshot) => void;
};

/** Everything over the camera while a session runs. */
export function ActiveSession({ runner, turn, zoom, places, onScreen, onFinished }: Props) {
  useKeepAwake();
  const snapshot = useSyncExternalStore(runner.subscribe, runner.getSnapshot);
  const [lockOn, setLockOn] = useState(false);
  const [asking, setAsking] = useState(false);
  const { cameraOn, dimmed, done, savedClips, now } = snapshot;
  const { phase } = snapshot.session;
  const { kind } = phase;
  const reason = phase.kind === 'finished' ? phase.reason : null;
  const running = kind === 'waiting' || kind === 'recording';
  // A paused session needs its Resume button, so the lock waits until recording goes on.
  const locked = lockOn && running;
  const questionOpen = asking && !locked && kind !== 'finished';

  // Nobody can answer a question on a dark screen.
  useEffect(() => {
    if (questionOpen && dimmed) runner.brighten();
  }, [questionOpen, dimmed, runner]);

  // If this screen fails, the camera must not go on by itself.
  useEffect(() => () => runner.stop(), [runner]);

  const tellScreen = useEffectEvent(onScreen);
  useEffect(() => {
    tellScreen({ cameraOn, dimmed, locked });
  }, [cameraOn, dimmed, locked]);

  const finished = useEffectEvent(() => {
    if (reason) onFinished(reason, snapshot);
  });
  useEffect(() => {
    if (done) finished();
  }, [done]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') runner.pause('left');
    });
    return () => subscription.remove();
  }, [runner]);

  const back = useEffectEvent(() => {
    if (!locked) setAsking(!asking);
  });
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      back();
      return true;
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (!dimmed) return;
    // A phone that refuses only keeps its brightness.
    Brightness.setBrightnessAsync(DIM_BRIGHTNESS).catch(() => {});
    return () => {
      Brightness.restoreSystemBrightnessAsync().catch(() => {});
    };
  }, [dimmed]);

  const onPicture = trayIsOnPicture(places);
  const { status } = wordsFor(snapshot);
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(status);
  }, [status]);
  const soon = phase.kind === 'waiting' && phase.startsAt - now <= 10_000;
  useEffect(() => {
    if (soon) AccessibilityInfo.announceForAccessibility('Next clip in 10 seconds');
  }, [soon]);

  const unlock = () => {
    setLockOn(false);
    runner.brighten();
  };

  return (
    <View style={StyleSheet.absoluteFill}>
      {dimmed && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Brighten the screen"
          onPress={runner.brighten}
          style={StyleSheet.absoluteFill}
        />
      )}
      <SafeAreaView
        style={styles.fill}
        pointerEvents="box-none"
        importantForAccessibility={questionOpen ? 'no-hide-descendants' : 'auto'}>
        <View style={places.top} pointerEvents="none" />
        <View style={places.frame} pointerEvents="none">
          <Countdown snapshot={snapshot} turn={turn} locked={locked} zoom={zoom} />
        </View>
        <View style={places.tray} pointerEvents="box-none">
          <Marks snapshot={snapshot} turn={turn} onPicture={onPicture} />
          <View style={styles.fill} pointerEvents="box-none">
            {!locked && (
              <Controls
                snapshot={snapshot}
                turn={turn}
                onPicture={onPicture}
                onPause={() => runner.pause('user')}
                onResume={runner.resume}
                onStop={() => setAsking(true)}
                onLock={() => setLockOn(true)}
              />
            )}
          </View>
        </View>
      </SafeAreaView>
      {locked && (
        <LockCover onUnlock={unlock} turn={turn} place={LOCK_PLACE[turn]} />
      )}
      {questionOpen && (
        <Question title="End this session?" text={savedWords(savedClips)} turn={turn}>
          <Button
            look="strong"
            label="End session"
            onPress={() => {
              setAsking(false);
              runner.stop();
            }}
          />
          <Button look="second" label="Keep recording" onPress={() => setAsking(false)} />
        </Question>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
});
