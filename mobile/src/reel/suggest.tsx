import { useSQLiteContext } from 'expo-sqlite';
import { useKeepAwake } from 'expo-keep-awake';
import { Check } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Loading } from '@/components/loading';
import { Screen } from '@/components/screen';
import { Still } from '@/components/still';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Radius, Spacing } from '@/constants/theme';
import { allSessions, clipsOf, type Clip, type SessionSummary } from '@/data/library';
import { measurementsOf } from '@/data/measurements';
import { useLibrary } from '@/data/use-library';
import { count, longDate } from '@/format';
import { useTheme } from '@/hooks/use-theme';
import { sessionTitle } from '@/library/session-screen';
import VideoTools from '@/modules/video-tools';
import { choose, FEWEST_CLIPS, LENGTHS, lengthsFor, type Choice, type Length, type Measured } from './choose';
import { newJob } from './job';
import { Progress } from './making';

type Props = {
  /** Already ticked. */
  session: string | undefined;
  onChosen: (choice: Choice, clips: number) => void;
};

/** Asks which sessions and how long, then looks through the clips. */
export function Suggest({ session, onChosen }: Props) {
  const groups = useLibrary('suggest', async (db) => {
    const found = [];
    for (const one of await allSessions(db)) {
      if (one.clips > 0) found.push({ session: one, clips: await clipsOf(db, one.id) });
    }
    return found;
  });
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set(session ? [session] : []));
  const [wanted, setWanted] = useState<Length>(30);
  const [looking, setLooking] = useState<{ clips: readonly Clip[]; length: Length } | null>(null);
  if (!groups) return <Loading />;
  if (looking) {
    const { clips, length } = looking;
    return (
      <Looking
        clips={clips}
        onCancel={() => setLooking(null)}
        onDone={(measured) => onChosen(choose(measured, length), clips.length)}
      />
    );
  }

  const used = groups.filter((group) => ticked.has(group.session.id));
  const clips = used.flatMap((group) => group.clips).sort((a, b) => a.startedAt - b.startedAt);
  const possible = lengthsFor(clips);
  const length = possible.includes(wanted) ? wanted : possible[possible.length - 1];
  const summary =
    used.length === 0
      ? 'Choose at least one session.'
      : clips.length < FEWEST_CLIPS
        ? `Needs at least ${FEWEST_CLIPS} clips.`
        : `Using ${count(clips.length, 'clip')} from ${count(used.length, 'session')}`;
  const toggle = (id: string) => {
    const next = new Set(ticked);
    if (!next.delete(id)) next.add(id);
    setTicked(next);
  };

  return (
    <Screen title="Suggested edit">
      <ScrollView contentContainerStyle={styles.content}>
        <ThemedText>
          Choose one or more sessions. We pick the clear, lively moments and put them in order.
        </ThemedText>
        <View style={styles.block}>
          <ThemedText type="strong">Length</ThemedText>
          <View accessibilityRole="radiogroup" style={styles.row}>
            {LENGTHS.map((one) => (
              <Button
                key={one}
                small
                look={one === length ? 'main' : 'second'}
                selected={one === length}
                label={`${one} sec`}
                disabled={!possible.includes(one)}
                onPress={() => setWanted(one)}
                style={styles.length}
              />
            ))}
          </View>
          {clips.length >= FEWEST_CLIPS && possible.length < LENGTHS.length && (
            <ThemedText type="small" themeColor="textSecondary">
              Add more clips for a longer edit.
            </ThemedText>
          )}
        </View>
        <View style={styles.block}>
          <ThemedText type="strong">Sessions</ThemedText>
          {groups.length === 0 && (
            <ThemedText themeColor="textSecondary">No clips yet. Record a session first.</ThemedText>
          )}
          {groups.map((group) => (
            <SessionTick
              key={group.session.id}
              session={group.session}
              ticked={ticked.has(group.session.id)}
              onPress={() => toggle(group.session.id)}
            />
          ))}
        </View>
      </ScrollView>
      <View style={styles.bottom}>
        <ThemedText type="small" accessibilityLiveRegion="polite" style={styles.centered}>
          {summary}
        </ThemedText>
        <Button
          label="Make suggested edit"
          disabled={clips.length < FEWEST_CLIPS}
          onPress={() => setLooking({ clips, length })}
        />
      </View>
    </Screen>
  );
}

type TickProps = { session: SessionSummary; ticked: boolean; onPress: () => void };

function SessionTick({ session, ticked, onPress }: TickProps) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={`${sessionTitle(session)}, ${count(session.clips, 'clip')}`}
      accessibilityState={{ checked: ticked }}
      onPress={onPress}>
      <ThemedView
        type="backgroundElement"
        style={[styles.session, { borderColor: ticked ? theme.accent : theme.backgroundElement }]}>
        <View style={[styles.picture, { backgroundColor: theme.backgroundSelected }]}>
          {session.cover && <Still clip={session.cover} />}
        </View>
        <View style={styles.words}>
          <ThemedText type="strong">{sessionTitle(session)}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {[...(session.name ? [longDate(session.date)] : []), count(session.clips, 'clip')].join(' · ')}
          </ThemedText>
        </View>
        <View
          style={[
            styles.circle,
            { borderColor: ticked ? theme.accent : theme.border },
            ticked && { backgroundColor: theme.accent },
          ]}>
          {ticked && <Check size={16} strokeWidth={3} color={theme.onAccent} />}
        </View>
      </ThemedView>
    </Pressable>
  );
}

type LookingProps = { clips: readonly Clip[]; onCancel: () => void; onDone: (measured: Measured[]) => void };

function Looking({ clips, onCancel, onDone }: LookingProps) {
  useKeepAwake();
  const db = useSQLiteContext();
  const [at, setAt] = useState(0);
  const [failed, setFailed] = useState(false);
  const done = useRef(onDone);

  useEffect(() => {
    let current = true;
    const job = newJob();
    const look = async () => {
      const measured: Measured[] = [];
      for (const clip of clips) {
        const found = await measurementsOf(db, clip, job);
        if (!current) return;
        measured.push({ clip, measured: found });
        setAt(measured.length);
      }
      done.current(measured);
    };
    look().catch((error) => {
      console.warn('Could not look through the clips', error);
      if (current) setFailed(true);
    });
    return () => {
      current = false;
      void VideoTools.stopWork(job).catch(() => {});
    };
  }, [db, clips]);

  if (failed) {
    return (
      <Screen title="Suggested edit">
        <View style={styles.failed}>
          <ThemedText style={styles.centered}>We could not look through your clips. They are safe.</ThemedText>
          <Button label="Try again" onPress={onCancel} />
        </View>
      </Screen>
    );
  }
  return (
    <Screen title="Suggested edit">
      <Progress
        words={`Looking through your clips, ${Math.min(at + 1, clips.length)} of ${clips.length}`}
        part={at / clips.length}
        onCancel={onCancel}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: Spacing.three, gap: Spacing.four },
  block: { gap: Spacing.two },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  length: { flexGrow: 1 },
  session: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.two,
    borderRadius: Radius.card,
    borderWidth: 2,
  },
  picture: { width: 56, height: 56, borderRadius: Radius.small, overflow: 'hidden' },
  words: { flex: 1 },
  circle: {
    width: 26,
    height: 26,
    marginRight: Spacing.two,
    borderWidth: 2,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centered: { textAlign: 'center' },
  failed: { flex: 1, justifyContent: 'center', padding: Spacing.four, gap: Spacing.three },
  bottom: { padding: Spacing.three, gap: Spacing.two },
});
