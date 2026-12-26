import { usePowerState, BatteryState } from 'expo-battery';
import { Paths } from 'expo-file-system';
import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { Images, RefreshCw, Timer, User, X } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { AppState, Linking, Pressable, StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  Camera,
  useCameraDevice,
  useCameraPermission,
  useMicrophonePermission,
  useVideoOutput,
} from 'react-native-vision-camera';

import { IconButton } from '@/components/icon-button';
import { Still } from '@/components/still';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { DIMMED, OnVideo, Radius, Spacing, TouchTarget } from '@/constants/theme';
import { recentClips, type SessionSummary } from '@/data/library';
import { saveSetup } from '@/data/setup';
import { useLibrary } from '@/data/use-library';
import { useTheme } from '@/hooks/use-theme';
import { bestMatch } from '@/recording/quality';
import { bytesNeeded, SPARE_BYTES, type Snapshot } from '@/recording/runner';
import { change, expected, planOf, type Setup } from '@/recording/setup';
import { ActiveSession, type ScreenWish } from './active-session';
import { layout } from './layout';
import { beginRun, camera as cameraState, finishRun, type Run } from './run';
import { setupNotice, summary } from './setup-notice';
import { SetupPanel } from './setup-panel';
import { SetupView, type CameraAccess } from './setup-view';
import { useQualities } from './use-qualities';
import { useTurn } from './use-turn';

const CAMERA_PROBLEM = 'The camera had a problem. Close other apps that use it, then open Clipterval again.';
const LIVE: ScreenWish = { cameraOn: true, dimmed: false, recording: false };

type Props = {
  saved: Setup;
  into: SessionSummary | null;
  focused: boolean;
  /** With the session to show, or null when nothing was saved. */
  onDone: (sessionId: string | null) => void;
};

/** One camera for setup and recording, so the picture stays where it is when a session starts. */
export function CameraReady({ saved, into, focused, onDone }: Props) {
  const db = useSQLiteContext();
  const router = useRouter();
  const theme = useTheme();
  const turn = useTurn();
  const camera = useCameraPermission();
  const microphone = useMicrophonePermission();
  const power = usePowerState();
  const newest = useLibrary('newest', async (database) => (await recentClips(database))[0] ?? null);

  const [setup, setSetup] = useState(saved);
  const [side, setSide] = useState<'back' | 'front'>('back');
  const [asked, setAsked] = useState(false);
  /** Null until it is used. The camera refuses even "off" until it runs. */
  const [light, setLight] = useState<boolean | null>(null);
  /** The camera turned off after running, and the light with it. */
  const [resting, setResting] = useState(false);
  const [panel, setPanel] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [active, setActive] = useState<Run | null>(null);
  /** What the running session wants. */
  const [{ cameraOn, dimmed, recording }, setScreen] = useState(LIVE);
  const [cameraStuck, setCameraStuck] = useState(cameraState.stuck);
  const starting = useRef(false);
  const inFront = useInFront();

  const device = useCameraDevice(side);
  const qualities = useQualities(device);
  const quality = active?.quality ?? bestMatch(setup.quality, qualities);
  const sound = active?.sound ?? (setup.sound && microphone.hasPermission);
  const output = useVideoOutput({ targetResolution: quality.size, enableAudio: sound });

  const plan = planOf(setup);
  const notice = setupNotice({
    bytesNeeded: bytesNeeded(plan, [quality]) - SPARE_BYTES,
    freeBytes: Paths.availableDiskSpace,
    // Both are asked for together, so before that it is too early to say.
    soundAllowed: microphone.hasPermission || !camera.hasPermission,
    soundOn: setup.sound,
    battery: power.batteryLevel,
    charging: power.batteryState === BatteryState.CHARGING || power.batteryState === BatteryState.FULL,
    cameraStuck,
  });
  const access: CameraAccess = camera.hasPermission
    ? 'allowed'
    : asked || !camera.canRequestPermission
      ? 'refused'
      : 'unasked';
  /** What stops the start comes first. */
  const words = notice?.stopsStart ? notice.text : (message ?? notice?.text ?? null);
  const canStart = notice?.stopsStart !== true && access !== 'refused';

  const choose = (choice: Partial<Setup>) => {
    const next = change(setup, choice);
    setSetup(next);
    setMessage(null);
    saveSetup(db, next).catch(() => {}); // Only the memory of the choice is lost.
  };

  const turnOn = async () => {
    const allowed = camera.hasPermission || (await camera.requestPermission());
    if (allowed && microphone.canRequestPermission) await microphone.requestPermission();
    setAsked(true);
    return allowed;
  };

  const start = async () => {
    if (starting.current || active) return;
    // The first tap only asks. The person then sees the picture before starting.
    if (!camera.hasPermission) {
      await turnOn();
      return;
    }
    starting.current = true;
    try {
      if (setup.sound && !microphone.hasPermission && microphone.canRequestPermission) {
        // The camera changes over to sound first, so this tap only asks.
        if (await microphone.requestPermission()) {
          setMessage('Sound is on. Tap start when you are ready.');
          return;
        }
      }
      const run = await beginRun(db, output, setup, quality, sound, into?.id ?? null);
      setMessage(null);
      setPanel(false);
      setActive(run);
    } catch {
      setMessage('The session could not start. Try again.');
    } finally {
      starting.current = false;
    }
  };

  const finish = async (reason: string, { savedClips, missed, cameraFree }: Snapshot) => {
    if (!active) return;
    setActive(null);
    if (light) setLight(false);
    setScreen(LIVE);
    cameraState.stuck = !cameraFree;
    setCameraStuck(!cameraFree);
    if (savedClips === 0) {
      setMessage(
        missed.length > 0
          ? 'The camera could not record, so no clips were saved. Close other apps that use it, then try again.'
          : 'No clips were saved this time.',
      );
    }
    await finishRun(db, active, reason);
    onDone(savedClips > 0 ? active.sessionId : null);
  };

  const pull = usePanGesture({
    runOnJS: true,
    activeOffsetY: -12,
    onActivate: () => setPanel(true),
  });

  const hasLight = device?.hasTorch === true && camera.hasPermission;
  const totals = summary(expected(setup, quality.bytesPerSecond), setup.sessionMinutes === null);
  const showCamera = camera.hasPermission && device !== undefined;

  return (
    <ThemedView style={[styles.fill, dimmed && styles.black]}>
      {dimmed && <StatusBar hidden />}
      {/* A screen reader must not reach what lies behind the open settings. */}
      <SafeAreaView style={styles.fill} importantForAccessibility={panel && !active ? 'no-hide-descendants' : 'auto'}>
        <View style={[layout.top, styles.top]}>
          {!active && (
            <>
              <IconButton label="Account" icon={User} turn={turn} onPress={() => router.push('/account')} />
              <ThemedText numberOfLines={1} maxFontSizeMultiplier={1.4} style={styles.title}>
                {turn % 180 !== 0 ? '' : into ? (into.name ?? 'Adding to a session') : 'Clipterval'}
              </ThemedText>
              {into ? (
                <IconButton
                  label="Record a new session instead"
                  icon={X}
                  turn={turn}
                  onPress={() => router.setParams({ into: undefined })}
                />
              ) : (
                <IconButton label="Minutes" icon={Timer} turn={turn} onPress={() => router.push('/minutes')} />
              )}
            </>
          )}
        </View>

        <View style={[layout.frame, styles.frame, dimmed && styles.black]}>
          {showCamera && (
            <Camera
              style={StyleSheet.absoluteFill}
              resizeMode="contain"
              device={device}
              // Off when another screen covers this one or the app is left: it costs heat and battery.
              isActive={active ? cameraOn : focused && inFront}
              outputs={[output]}
              constraints={[
                { fps: quality.fps },
                { videoStabilizationMode: quality.stabilise ? 'standard' : 'off' },
              ]}
              torchMode={hasLight && !resting && light !== null ? (light ? 'on' : 'off') : undefined}
              onStarted={() => {
                setResting(false);
                setMessage((now) => (now === CAMERA_PROBLEM ? null : now));
              }}
              // In a session the light comes back with the camera, before the next clip.
              onStopped={() => {
                setResting(true);
                if (!active) setLight(null);
              }}
              onError={(error) => {
                console.warn('Camera problem', error);
                setMessage(CAMERA_PROBLEM);
              }}
            />
          )}
          {showCamera && setup.grid && !dimmed && <Grid />}
          {dimmed && <View style={[StyleSheet.absoluteFill, styles.black]} />}
          <Corners color={dimmed ? DIMMED : theme.background} />
          {recording && <View pointerEvents="none" style={styles.live} />}
          {!active && (
            <SetupView
              turn={turn}
              setup={setup}
              words={totals}
              notice={words}
              access={showCamera ? 'allowed' : access}
              light={hasLight ? light === true : null}
              onTurnOn={() => void turnOn()}
              onOpenSettings={() => void Linking.openSettings()}
              onChange={choose}
              onLight={() => setLight(!light)}
              onPanel={() => setPanel(true)}
            />
          )}
        </View>

        <View style={layout.tray}>
          {!active && (
            <GestureDetector gesture={pull}>
              <View style={styles.fill}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="All settings"
                  onPress={() => setPanel(true)}
                  style={styles.handle}>
                  <View style={[styles.bar, { backgroundColor: theme.border }]} />
                </Pressable>
                <View style={styles.buttons}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Sessions"
                    onPress={() => router.push('/sessions')}
                    style={[styles.round, { backgroundColor: theme.backgroundSelected }]}>
                    <Images size={22} color={theme.text} style={{ transform: [{ rotate: `${turn}deg` }] }} />
                    {newest && <Still clip={newest} style={{ transform: [{ rotate: `${turn}deg` }] }} />}
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Start session"
                    accessibilityState={{ disabled: !canStart }}
                    disabled={!canStart}
                    onPress={() => void start()}
                    style={({ pressed }) => [
                      styles.start,
                      { borderColor: theme.text },
                      (pressed || !canStart) && styles.faded,
                    ]}>
                    <View style={[styles.dot, { backgroundColor: theme.record }]} />
                  </Pressable>
                  <IconButton
                    label="Flip camera"
                    icon={RefreshCw}
                    turn={turn}
                    fill={theme.background}
                    onPress={() => {
                      setLight(null);
                      setSide(side === 'back' ? 'front' : 'back');
                    }}
                    style={styles.round}
                  />
                </View>
              </View>
            </GestureDetector>
          )}
        </View>
      </SafeAreaView>

      {active && (
        <ActiveSession runner={active.runner} turn={turn} onScreen={setScreen} onFinished={(...end) => void finish(...end)} />
      )}
      {panel && !active && (
        <SetupPanel
          setup={setup}
          quality={quality}
          qualities={qualities}
          turn={turn}
          onChange={choose}
          onClose={() => setPanel(false)}
        />
      )}
    </ThemedView>
  );
}

function useInFront() {
  const [inFront, setInFront] = useState(AppState.currentState !== 'background');
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => setInFront(state === 'active'));
    return () => subscription.remove();
  }, []);
  return inFront;
}

function Grid() {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {(['33.33%', '66.66%'] as const).map((place) => (
        <View key={place} style={StyleSheet.absoluteFill}>
          <View style={[styles.across, { top: place }]} />
          <View style={[styles.down, { left: place }]} />
        </View>
      ))}
    </View>
  );
}

/** Android does not cut a live camera picture to round corners, so this covers them. */
function Corners({ color }: { color: string }) {
  return <View pointerEvents="none" style={[styles.corners, { borderColor: color }]} />;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  black: { backgroundColor: DIMMED },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    gap: Spacing.two,
  },
  title: { flexShrink: 1, textAlign: 'center' },
  frame: { backgroundColor: OnVideo.frame },
  corners: {
    position: 'absolute',
    top: -Radius.camera,
    bottom: -Radius.camera,
    left: -Radius.camera,
    right: -Radius.camera,
    borderWidth: Radius.camera,
    borderRadius: 2 * Radius.camera,
  },
  live: {
    ...StyleSheet.absoluteFill,
    borderWidth: 3,
    borderColor: OnVideo.record,
    borderRadius: Radius.camera,
  },
  across: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: OnVideo.line },
  down: { position: 'absolute', top: 0, bottom: 0, width: 1, backgroundColor: OnVideo.line },
  handle: { height: 32, alignItems: 'center', justifyContent: 'center' },
  bar: { width: 36, height: 4, borderRadius: Radius.full },
  buttons: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.four,
  },
  round: {
    width: TouchTarget.large,
    height: TouchTarget.large,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  start: {
    width: 76,
    height: 76,
    borderRadius: 26,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: { width: 28, height: 28, borderRadius: Radius.full },
  faded: { opacity: 0.4 },
});
