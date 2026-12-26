import { useEvent } from 'expo';
import { NavigationBar } from 'expo-navigation-bar';
import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { useVideoPlayer, VideoView } from 'expo-video';
import { ChevronLeft, ChevronRight, Pause, Play, RotateCw, SquareCheck, Trash2, X } from 'lucide-react-native';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { SafeAreaView } from 'react-native-safe-area-context';

import { IconButton } from '@/components/icon-button';
import { ThemedText } from '@/components/themed-text';
import { Upright } from '@/components/upright';
import { DIMMED, OnVideo, Spacing } from '@/constants/theme';
import { removeClips } from '@/data/clip-actions';
import { extraTurn, videoFile } from '@/data/clip-files';
import { turnClips, type Clip } from '@/data/library';
import { clock, longDate } from '@/format';

const SWIPE = 60;

type Props = {
  clip: Clip;
  place: string;
  previous?: () => void;
  next?: () => void;
  /** Called just before the clip goes. */
  onDeleted: () => void;
};

/** Dark in both modes, like Recording. */
export function ClipPlayer({ clip, place, previous, next, onDeleted }: Props) {
  const db = useSQLiteContext();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const player = useVideoPlayer(videoFile(clip.fileName).uri, (made) => made.play());
  const { isPlaying } = useEvent(player, 'playingChange', { isPlaying: player.playing });
  const { status } = useEvent(player, 'statusChange', { status: player.status });
  const broken = status === 'error';

  const toggle = () => {
    if (isPlaying) return player.pause();
    if (player.currentTime >= player.duration - 0.1) player.replay();
    player.play();
  };
  const swipe = usePanGesture({
    runOnJS: true,
    activeOffsetX: [-20, 20],
    onDeactivate: ({ translationX }) => {
      if (translationX > SWIPE) previous?.();
      else if (translationX < -SWIPE) next?.();
    },
  });

  const attempt = async (task: () => Promise<string | null>) => {
    if (busy) return;
    setBusy(true);
    const message = await task().catch(() => 'That did not work. Try again.');
    setBusy(false);
    if (message) Alert.alert(message);
  };
  /** Back to its session, with this clip ticked. */
  const select = () =>
    router.dismissTo({ pathname: '/sessions/[id]', params: { id: clip.sessionId, pick: clip.id, at: String(Date.now()) } });
  const askToDelete = () =>
    Alert.alert('Delete this clip?', "This can't be undone.", [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () =>
          void attempt(async () => {
            onDeleted();
            await removeClips(db, [clip]);
            return null;
          }),
      },
    ]);

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      <NavigationBar style="light" />
      <SafeAreaView style={styles.fill}>
        <View style={styles.top}>
          <Round label="Close" icon={X} onPress={() => router.back()} />
          <View accessible style={styles.words}>
            <ThemedText type="strong" style={[styles.onVideo, styles.centered]}>
              {longDate(clip.startedAt)}
            </ThemedText>
            <ThemedText type="small" style={styles.onVideo}>
              {`${clock(clip.lengthMs)} · ${place}`}
            </ThemedText>
          </View>
          <Round label="Select" icon={SquareCheck} onPress={select} />
        </View>
        <GestureDetector gesture={swipe}>
          <View style={styles.fill}>
            {broken ? (
              <View style={styles.broken}>
                <ThemedText style={styles.onVideo}>This clip can&apos;t be played.</ThemedText>
              </View>
            ) : (
              <>
                <Upright turn={extraTurn(clip.turns)}>
                  <VideoView
                    player={player}
                    nativeControls={false}
                    contentFit="contain"
                    // The other kind cannot be turned, and changing kind while playing is not allowed.
                    surfaceType="textureView"
                    style={styles.fill}
                  />
                </Upright>
                <Pressable accessible={false} importantForAccessibility="no" onPress={toggle} style={StyleSheet.absoluteFill} />
              </>
            )}
          </View>
        </GestureDetector>
        <View style={styles.bottom}>
          <Round label="Previous clip" icon={ChevronLeft} disabled={!previous} onPress={() => previous?.()} />
          <Round
            label="Rotate"
            icon={RotateCw}
            disabled={busy || broken}
            onPress={() => void attempt(async () => (await turnClips(db, [clip.id]), null))}
          />
          <Round label={isPlaying ? 'Pause' : 'Play'} icon={isPlaying ? Pause : Play} disabled={broken} onPress={toggle} />
          <Round label="Delete" icon={Trash2} disabled={busy} onPress={askToDelete} />
          <Round label="Next clip" icon={ChevronRight} disabled={!next} onPress={() => next?.()} />
        </View>
      </SafeAreaView>
    </View>
  );
}

type RoundProps = Pick<Parameters<typeof IconButton>[0], 'label' | 'icon' | 'disabled' | 'onPress'>;
const Round = (props: RoundProps) => <IconButton {...props} fill={OnVideo.button} ink={OnVideo.text} />;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: DIMMED },
  fill: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, padding: Spacing.three },
  words: { flex: 1, alignItems: 'center' },
  onVideo: { color: OnVideo.text },
  centered: { textAlign: 'center' },
  broken: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  bottom: { flexDirection: 'row', justifyContent: 'space-between', padding: Spacing.three },
});
