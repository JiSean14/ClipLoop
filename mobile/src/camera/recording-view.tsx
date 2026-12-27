import { Circle, Lock, Pause, Play, Square } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Digits } from '@/components/digits';
import { IconButton } from '@/components/icon-button';
import { TextOnPicture } from '@/components/text-on-picture';
import { ThemedText } from '@/components/themed-text';
import { Upright } from '@/components/upright';
import { OnVideo, OUTLINE, Radius, Spacing } from '@/constants/theme';
import { clock, count } from '@/format';
import { useAroundPicture } from '@/hooks/use-theme';
import type { Turn } from '@/modules/video-tools';
import type { Snapshot } from '@/recording/runner';
import type { PauseReason } from '@/recording/session';
import { zoomWords } from './use-zoom';

const PAUSED: Record<Exclude<PauseReason, 'user'>, string> = {
  call: 'Paused because of a call.',
  left: 'Paused because the app was interrupted.',
  heat: 'Your phone is too hot. Let it cool, then tap Resume.',
};

/** More marks than this would be too thin to see. */
const MOST_MARKS = 60;

const ofTotal = (clip: number, total: number) =>
  Number.isFinite(total) ? `${clip} of ${total}` : `${clip}`;

function troubleWith(clip: number, missed: Snapshot['missed'], cameraFree: boolean) {
  if (!missed.includes(clip)) return '';
  return cameraFree
    ? `Clip ${clip} was not recorded.\n`
    : 'The camera stopped answering. Stop, then close Clipterval fully and open it again.\n';
}

/** Everything the screen says about a session, in one place. */
export function wordsFor({ session, now, savedClips, missed, cameraFree }: Snapshot) {
  const { phase, plan, totalClips } = session;
  const lost = missed.length > 0 ? `, ${missed.length} missed` : '';
  const saved =
    (Number.isFinite(totalClips) ? `${savedClips} of ${totalClips} saved` : `${count(savedClips, 'clip')} saved`) + lost;
  switch (phase.kind) {
    case 'waiting': {
      const left = phase.startsAt - now;
      const first = phase.clip === 1;
      return {
        status: first ? 'Get ready' : saved,
        line: first ? 'First clip starts in' : `${troubleWith(phase.clip - 1, missed, cameraFree)}Next clip in`,
        number: first && left <= 10_000 ? String(Math.max(0, Math.ceil(left / 1000))) : clock(left),
      };
    }
    case 'recording':
      return {
        status: `Recording clip ${ofTotal(phase.clip, totalClips)}`,
        line: '',
        number: String(Math.max(0, Math.ceil((phase.startedAt + plan.clipMs - now) / 1000))),
      };
    case 'paused':
      return {
        status: `${count(savedClips, 'clip')} saved${lost}`,
        line: phase.reason === 'user' ? '' : PAUSED[phase.reason],
        number: '',
      };
    case 'finished':
      return { status: 'Saving', line: 'Saving the last clip', number: '' };
  }
}

/** What a screen reader says when it changes: also that the session paused and why, and a clip that is missing. */
export function spokenFor(snapshot: Snapshot): string {
  const { status, line } = wordsFor(snapshot);
  const { phase } = snapshot.session;
  if (phase.kind === 'paused') return `${line.startsWith('Paused') ? line : `Paused. ${line}`} ${status}`.replace('  ', ' ');
  const trouble = phase.kind === 'waiting' && line.includes('\n') ? line.split('\n')[0] : '';
  return trouble === '' ? status : `${trouble} ${status}`;
}

/** A pill with words, and a dot while recording, so it is never shown by color alone. */
export function StatusPill({ snapshot }: { snapshot: Snapshot }) {
  const recording = snapshot.session.phase.kind === 'recording';
  return (
    <View style={[styles.pill, recording ? styles.pillOn : styles.pillOff]}>
      {recording && <Circle size={10} color={OnVideo.onRecord} fill={OnVideo.onRecord} />}
      <ThemedText
        type={recording ? 'strong' : 'small'}
        maxFontSizeMultiplier={1.6}
        style={{ fontSize: 14, lineHeight: 20, color: recording ? OnVideo.onRecord : OnVideo.text }}>
        {wordsFor(snapshot).status}
      </ThemedText>
    </View>
  );
}

/** The countdown over the lower part of the camera, or in the middle of the black screen. */
type CountdownProps = { snapshot: Snapshot; turn: Turn; locked: boolean; zoom: number };

export function Countdown({ snapshot, turn, locked, zoom }: CountdownProps) {
  const { status, line, number } = wordsFor(snapshot);
  const { dimmed } = snapshot;
  const sideways = turn === 90 || turn === 270;
  const Words = dimmed ? ThemedText : TextOnPicture;
  const size = (dimmed ? 96 : 56) * (sideways ? 0.7 : 1) * (number.length > 4 ? 0.8 : 1);
  return (
    <Upright turn={turn} style={dimmed ? styles.middle : styles.lower}>
      {!dimmed && (
        <View style={styles.top}>
          <StatusPill snapshot={snapshot} />
          {zoom !== 1 && (
            <TextOnPicture type="small" maxFontSizeMultiplier={1.4} accessibilityLabel={`Zoom ${zoomWords(zoom)}`}>
              {zoomWords(zoom)}
            </TextOnPicture>
          )}
        </View>
      )}
      <View style={[styles.count, sideways && styles.edge]} pointerEvents="none">
        {line !== '' && (
          <Words maxFontSizeMultiplier={1.6} style={styles.onVideo}>
            {line}
          </Words>
        )}
        {number === '' ? (
          <Words type="subtitle" maxFontSizeMultiplier={1.3} style={styles.onVideo}>
            {snapshot.session.phase.kind === 'paused' ? 'Paused' : ''}
          </Words>
        ) : (
          <Digits value={number} size={size} onPicture={!dimmed} />
        )}
        {dimmed && (
          <ThemedText maxFontSizeMultiplier={1.6} style={styles.dimText}>
            {locked ? status : `${status}. Tap to brighten`}
          </ThemedText>
        )}
      </View>
    </Upright>
  );
}

/** One mark for each clip. The status says the same in words. */
type MarksProps = { snapshot: Snapshot; turn: Turn; onPicture: boolean };

export function Marks({ snapshot, turn, onPicture }: MarksProps) {
  const around = useAroundPicture();
  const colors = onPicture ? { record: OnVideo.record, marker: OnVideo.marker, line: OnVideo.mark } : around;
  const { totalClips, phase } = snapshot.session;
  // Sideways, the buttons need the room.
  if (!Number.isFinite(totalClips) || totalClips > MOST_MARKS || snapshot.dimmed || turn % 180 !== 0) return null;
  const at = phase.kind === 'finished' ? totalClips + 1 : phase.clip;
  return (
    <View style={styles.marks} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {Array.from({ length: totalClips }, (_, index) => {
        const now = phase.kind === 'recording' && index + 1 === at;
        const lost = snapshot.missed.includes(index + 1);
        const color = now ? colors.record : index + 1 < at && !lost ? colors.marker : colors.line;
        return (
          <View
            key={index}
            style={[styles.mark, onPicture && OUTLINE.shape, now && styles.markNow, lost && styles.markLost, { backgroundColor: color }]}
          />
        );
      })}
    </View>
  );
}

type ControlsProps = {
  snapshot: Snapshot;
  turn: Turn;
  onPicture: boolean;
  onPause: () => void;
  onResume: () => void;
  onStop: () => void;
  onLock: () => void;
};

export function Controls({ snapshot, turn, onPicture, onPause, onResume, onStop, onLock }: ControlsProps) {
  const { kind } = snapshot.session.phase;
  if (kind === 'finished') return null;
  const paused = kind === 'paused';
  const sideways = turn === 90 || turn === 270;
  const muted = snapshot.dimmed && styles.muted;
  const wide = sideways && styles.wide;
  return (
    <Upright turn={turn} style={[styles.controls, sideways && styles.stacked]}>
      <Button
        small
        look="glass"
        icon={paused ? Play : Pause}
        label={paused ? 'Resume' : 'Pause'}
        onPress={paused ? onResume : onPause}
        style={[styles.control, wide, muted]}
      />
      {!paused && (
        <IconButton
          label="Lock the screen"
          icon={Lock}
          onPress={onLock}
          fill={OnVideo.button}
          ink={OnVideo.text}
          style={muted}
        />
      )}
      <Button
        small
        look={snapshot.dimmed ? 'glass' : onPicture ? 'bright' : 'strong'}
        icon={Square}
        label="Stop"
        onPress={onStop}
        style={[styles.control, wide, muted]}
      />
    </Upright>
  );
}

const styles = StyleSheet.create({
  lower: { justifyContent: 'space-between', alignItems: 'center' },
  middle: { justifyContent: 'center', alignItems: 'center' },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    marginTop: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one,
    borderRadius: Radius.full,
  },
  pillOn: { backgroundColor: OnVideo.record },
  pillOff: { backgroundColor: OnVideo.shade },
  count: { alignItems: 'center', alignSelf: 'stretch', gap: Spacing.one, paddingHorizontal: Spacing.three },
  top: { alignItems: 'center', gap: Spacing.one },
  edge: { paddingBottom: Spacing.three },
  onVideo: { color: OnVideo.text, textAlign: 'center' },
  dimText: { color: OnVideo.buttonOn, textAlign: 'center' },
  marks: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.half,
    height: Spacing.three,
    marginHorizontal: Spacing.four,
    marginTop: Spacing.two,
  },
  mark: { flex: 1, height: 3, borderRadius: 2 },
  markNow: { height: 8 },
  markLost: { height: 2 },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
  },
  stacked: { flexDirection: 'column', paddingHorizontal: Spacing.two },
  control: { minWidth: 112 },
  wide: { alignSelf: 'stretch' },
  muted: { opacity: 0.75 },
});
