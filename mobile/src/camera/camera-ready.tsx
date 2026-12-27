import { usePowerState, BatteryState } from 'expo-battery';
import { Paths } from 'expo-file-system';
import { NavigationBar } from 'expo-navigation-bar';
import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import {
  Flashlight,
  FlashlightOff,
  Grid3x3,
  Images,
  Mic,
  MicOff,
  RefreshCw,
  SlidersHorizontal,
  Timer,
  User,
  X,
} from 'lucide-react-native';
import { useEffect, useRef, useState, type ComponentProps } from 'react';
import { AppState, Linking, Pressable, StyleSheet, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import { useSafeAreaFrame, useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Camera,
  useCameraDevice,
  useCameraPermission,
  useMicrophonePermission,
  useVideoOutput,
  type CameraRef,
} from 'react-native-vision-camera';

import { useAccount } from '@/account/use-account';
import { minutesOf, noneLeft, secondsLeft } from '@/account/words';
import { IconButton } from '@/components/icon-button';
import { SafeArea } from '@/components/safe-area';
import { Still } from '@/components/still';
import { ThemedText } from '@/components/themed-text';
import { DIMMED, OnVideo, OUTLINE, Radius, Spacing, TouchTarget } from '@/constants/theme';
import { recentClips, type SessionSummary } from '@/data/library';
import { rememberSetup } from '@/data/setup';
import { useLibrary } from '@/data/use-library';
import { useAroundPicture } from '@/hooks/use-theme';
import { bestMatch } from '@/recording/quality';
import { bytesNeeded, SPARE_BYTES, type Snapshot } from '@/recording/runner';
import { change, expected, planOf, type Setup } from '@/recording/setup';
import { ActiveSession, type ScreenWish } from './active-session';
import { placesIn, roomIn, SIDE, topIsOnPicture, trayIsOnPicture } from './layout';
import { BAR_HEIGHT, PullBar } from './pull-bar';
import { beginRun, camera as cameraState, finishRun, type Run } from './run';
import { setupNotice, summary } from './setup-notice';
import { SetupPanel } from './setup-panel';
import { SetupView, type CameraAccess } from './setup-view';
import { useQualities } from './use-qualities';
import { useTurn } from './use-turn';
import { onlyASetting, useZoom } from './use-zoom';

const CAMERA_PROBLEM = 'The camera had a problem. Close other apps that use it, then open Clipterval again.';
const LIVE: ScreenWish = { cameraOn: true, dimmed: false, locked: false };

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
  const turn = useTurn();
  const camera = useCameraPermission();
  const microphone = useMicrophonePermission();
  const power = usePowerState();
  const newest = useLibrary('newest', async (database) => (await recentClips(database))[0] ?? null);

  const [setup, setSetup] = useState(saved);
  /** Two rulers can change it before the screen is drawn again. */
  const latest = useRef(saved);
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
  const [{ cameraOn, dimmed, locked }, setScreen] = useState(LIVE);
  const [cameraStuck, setCameraStuck] = useState(cameraState.stuck);
  const screenFrame = useSafeAreaFrame();
  const bars = useSafeAreaInsets();
  // Known before the first drawing, so nothing jumps as the app opens. What is measured later wins.
  const [places, setPlaces] = useState(() => placesIn(roomIn(screenFrame, bars)));
  const starting = useRef(false);
  const inFront = useInFront();

  const device = useCameraDevice(side);
  const qualities = useQualities(device);
  const quality = active?.quality ?? bestMatch(setup.quality, qualities);
  const sound = active?.sound ?? (setup.sound && microphone.hasPermission);
  const output = useVideoOutput({ targetResolution: quality.size, enableAudio: sound });

  const lens = useRef<CameraRef>(null);
  const { zoom, kept, pinch, normal, step, forget } = useZoom(device, lens, camera.hasPermission && !panel && !dimmed && !locked);

  const { account, state: mine } = useAccount();
  const left = mine && secondsLeft(mine);
  const noMinutes = left === 0;
  const totalExpected = expected(setup, quality.bytesPerSecond);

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
    secondsLeft: left,
    videoSeconds: totalExpected.videoSeconds,
    endless: setup.sessionMinutes === null,
  });
  const access: CameraAccess = camera.hasPermission
    ? 'allowed'
    : asked || !camera.canRequestPermission
      ? 'refused'
      : 'unasked';
  /** What stops the start comes first. */
  const none = noMinutes && mine?.balance ? noneLeft(mine.balance.renewsAt) : undefined;
  const words = notice?.stopsStart ? notice.text : (message ?? none ?? notice?.text ?? null);
  const canStart = notice?.stopsStart !== true && access !== 'refused';

  const choose = (choice: Partial<Setup>) => {
    const next = change(latest.current, choice);
    latest.current = next;
    setSetup(next);
    setMessage(null);
    void rememberSetup(db, next);
  };

  const turnOn = async () => {
    const allowed = camera.hasPermission || (await camera.requestPermission());
    if (allowed && microphone.canRequestPermission) await microphone.requestPermission();
    setAsked(true);
    return allowed;
  };

  const startSession = async () => {
    if (starting.current || active) return;
    // The first tap only asks. The person then sees the picture before starting.
    if (!camera.hasPermission) {
      await turnOn();
      return;
    }
    if (mine?.shouldAskToSignIn) {
      router.push('/sign-in');
      return;
    }
    starting.current = true;
    try {
      if (setup.sound && !microphone.hasPermission && microphone.canRequestPermission) {
        // The camera changes over to sound first, so this tap only asks.
        if (await microphone.requestPermission()) {
          setMessage('Sound is on. Tap the record button when you are ready.');
          return;
        }
      }
      const run = await beginRun(db, output, setup, quality, sound, into?.id ?? null, account?.payer() ?? null);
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
    void account?.refresh();
    onDone(savedClips > 0 ? active.sessionId : null);
  };

  const hasLight = device?.hasTorch === true && camera.hasPermission;
  const totals = summary(totalExpected, setup.sessionMinutes === null);
  const covers = topIsOnPicture(places);
  const around = useAroundPicture();
  const start = trayIsOnPicture(places)
    ? { ring: OnVideo.text, dot: OnVideo.record, bar: OnVideo.mark, outline: OUTLINE.shape }
    : { ring: around.ink, dot: around.record, bar: around.line, outline: null };
  const showCamera = camera.hasPermission && device !== undefined;

  return (
    <GestureDetector gesture={pinch}>
      <View style={[styles.fill, dimmed ? styles.black : { backgroundColor: around.fill }]}>
        {focused && <StatusBar style={dimmed ? 'light' : 'auto'} hidden={dimmed} />}
        {focused && <NavigationBar style={dimmed ? 'light' : 'auto'} />}
        {/* A screen reader must not reach what lies behind the open settings. */}
        <SafeArea style={styles.fill} importantForAccessibility={panel && !active ? 'no-hide-descendants' : 'auto'}>
          {/* Its own view: the safe area counts the phone's bars as part of itself. */}
          <View
            style={styles.fill}
            onLayout={({ nativeEvent }) => {
              const { width, height } = nativeEvent.layout;
              setPlaces(placesIn({ width, height }));
            }}>
            <View pointerEvents="none" style={[styles.picture, places.picture]}>
              {showCamera && (
                <Camera
                  ref={lens}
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
                  // Resting puts the camera back to normal, so it is told again when it runs.
                  zoom={resting || kept === null ? undefined : kept}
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
                    if (onlyASetting(error)) return;
                    console.warn('Camera problem', error);
                    setMessage(CAMERA_PROBLEM);
                  }}
                />
              )}
              {showCamera && setup.grid && !dimmed && <Grid />}
              {dimmed && <View style={[StyleSheet.absoluteFill, styles.black]} />}
            </View>

            <View style={[places.top, styles.top]}>
              {!active && (
                <>
                  <Top covers={covers} label="Account" icon={User} turn={turn} onPress={() => router.push('/account')} />
                  <View style={styles.switches}>
                    <Top
                      covers={covers}
                      label="Sound"
                      icon={setup.sound ? Mic : MicOff}
                      on={setup.sound}
                      turn={turn}
                      onPress={() => choose({ sound: !setup.sound })}
                    />
                    <Top
                      covers={covers}
                      label="Grid"
                      icon={Grid3x3}
                      on={setup.grid}
                      turn={turn}
                      onPress={() => choose({ grid: !setup.grid })}
                    />
                    {hasLight && (
                      <Top
                        covers={covers}
                        label="Light"
                        icon={light ? Flashlight : FlashlightOff}
                        on={light === true}
                        turn={turn}
                        onPress={() => setLight(!light)}
                      />
                    )}
                    {/* The camera is not known at once. Its room is kept, or the next button would move under a finger. */}
                    {camera.hasPermission && !device && <View style={styles.light} />}
                    <Top
                      covers={covers}
                      label="Session settings"
                      icon={SlidersHorizontal}
                      turn={turn}
                      onPress={() => setPanel(true)}
                    />
                  </View>
                  {into ? (
                    <Top
                      covers={covers}
                      label="Record a new session instead"
                      icon={X}
                      turn={turn}
                      onPress={() => router.setParams({ into: undefined })}
                    />
                  ) : (
                    <Top
                      covers={covers}
                      label={left === null ? 'Minutes' : left === Infinity ? 'Unlimited minutes' : `${minutesOf(left)} minutes left`}
                      icon={Timer}
                      text={left === null || left === Infinity ? undefined : `${minutesOf(left)} min`}
                      turn={turn}
                      onPress={() => router.push('/minutes')}
                    />
                  )}
                </>
              )}
            </View>

            <View style={places.frame} pointerEvents="box-none">
              {!active && (
                <SetupView
                  turn={turn}
                  setup={setup}
                  into={into && (into.name ?? 'Adding to a session')}
                  words={totals}
                  notice={words}
                  zoom={zoom}
                  onNormalZoom={normal}
                  onZoomStep={step}
                  access={showCamera ? 'allowed' : access}
                  onTurnOn={() => void turnOn()}
                  onOpenSettings={() => void Linking.openSettings()}
                  onChange={choose}
                  onOpenSettingsPanel={() => setPanel(true)}
                />
              )}
            </View>

            <View style={places.tray}>
              {!active && (
                <Tray turn={turn} look={{ ...start.outline, backgroundColor: start.bar }} onOpen={() => setPanel(true)}>
                  <View style={styles.buttons}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Sessions"
                      onPress={() => router.push('/sessions')}
                      style={styles.round}>
                      <Images size={20} color={OnVideo.text} style={{ transform: [{ rotate: `${turn}deg` }] }} />
                      {newest && <Still clip={newest} style={{ transform: [{ rotate: `${turn}deg` }] }} />}
                    </Pressable>
                    {noMinutes ? (
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => router.push('/minutes')}
                        style={({ pressed }) => [styles.more, { transform: [{ rotate: `${turn}deg` }] }, pressed && styles.faded]}>
                        <ThemedText type="small" maxFontSizeMultiplier={1.2} style={styles.moreWords}>
                          Get more minutes
                        </ThemedText>
                      </Pressable>
                    ) : (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Start session"
                      accessibilityState={{ disabled: !canStart }}
                      disabled={!canStart}
                      onPress={() => void startSession()}
                      style={({ pressed }) => [
                        styles.start,
                        start.outline,
                        { borderColor: start.ring },
                        (pressed || !canStart) && styles.faded,
                      ]}>
                      <View style={[styles.dot, { backgroundColor: start.dot }]} />
                    </Pressable>
                    )}
                    <IconButton
                      label="Flip camera"
                      icon={RefreshCw}
                      turn={turn}
                      fill={OnVideo.button}
                      ink={OnVideo.text}
                      onPress={() => {
                        setLight(null);
                        forget();
                        setSide(side === 'back' ? 'front' : 'back');
                      }}
                    />
                  </View>
                </Tray>
              )}
            </View>
          </View>
        </SafeArea>

        {active && (
          <ActiveSession runner={active.runner} turn={turn} zoom={zoom} places={places} onScreen={setScreen} onFinished={(...end) => void finish(...end)} />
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
      </View>
    </GestureDetector>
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

/** The start button and its neighbours, below the pull bar. Held another way, the bar is below the ruler instead. */
function Tray({ children, ...bar }: ComponentProps<typeof PullBar>) {
  if (bar.turn === 0) return <PullBar {...bar}>{children}</PullBar>;
  return <View style={[styles.fill, styles.withoutBar]}>{children}</View>;
}

/** A small button in the row above the picture. Yellow is on, and the icon or the picture shows it too. */
type TopProps = Omit<Parameters<typeof IconButton>[0], 'fill' | 'ink'> & { covers: boolean };

function Top({ covers, ...props }: TopProps) {
  const around = useAroundPicture();
  const { ink, marker } = covers ? { ink: OnVideo.text, marker: OnVideo.marker } : around;
  return <IconButton {...props} fill={covers ? OnVideo.button : OnVideo.clear} ink={props.on ? marker : ink} />;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  black: { backgroundColor: DIMMED },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.two,
  },
  switches: { flexDirection: 'row' },
  light: { width: TouchTarget.normal },
  // Black behind the camera, also before it is on.
  picture: { overflow: 'hidden', backgroundColor: DIMMED },
  across: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: OnVideo.line },
  down: { position: 'absolute', top: 0, bottom: 0, width: 1, backgroundColor: OnVideo.line },
  withoutBar: { paddingTop: BAR_HEIGHT },
  buttons: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SIDE,
  },
  round: {
    width: TouchTarget.normal,
    height: TouchTarget.normal,
    borderRadius: Radius.full,
    backgroundColor: OnVideo.button,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  start: {
    width: 68,
    height: 68,
    borderRadius: 24,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // As high as the start button, so nothing moves.
  more: {
    width: 96,
    height: 68,
    borderRadius: 24,
    paddingHorizontal: Spacing.two,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: OnVideo.buttonOn,
  },
  moreWords: { textAlign: 'center', color: OnVideo.onButtonOn },
  dot: { width: 48, height: 48, borderRadius: 15 },
  faded: { opacity: 0.4 },
});
