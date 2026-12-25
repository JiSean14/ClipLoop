import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { Loading } from '@/components/loading';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { clipsWithIds, type Clip } from '@/data/library';
import { useLibrary } from '@/data/use-library';
import type { Choice } from '@/reel/choose';
import { itemOf, type Items } from '@/reel/reel';
import { ReelScreen } from '@/reel/reel-screen';
import { Suggest } from '@/reel/suggest';

/** `ids` for Compile, joined by commas. Without them it is Suggested edit, with `session` ticked. */
export default function ReelRoute() {
  const { ids, session } = useLocalSearchParams<{ ids?: string; session?: string }>();
  return ids ? <Compile ids={ids} /> : <Suggested session={session} />;
}

function Compile({ ids }: { ids: string }) {
  const clips = useLibrary(`compile ${ids}`, (db) => clipsWithIds(db, ids.split(',')));
  if (!clips) return <Loading />;
  if (clips.length === 0) {
    return (
      <Screen title="Compile">
        <ThemedText style={{ textAlign: 'center' }}>These clips are no longer here.</ThemedText>
      </Screen>
    );
  }
  return (
    <ReelScreen
      title="Compile"
      note="Choose, order and trim the clips yourself."
      first={clips.map((clip: Clip) => itemOf(clip, clip.id))}
    />
  );
}

function Suggested({ session }: { session: string | undefined }) {
  const [made, setMade] = useState<{ note: string; items: Items } | null>(null);
  if (made) return <ReelScreen title="Suggested edit" note={made.note} first={made.items} />;
  return (
    <Suggest
      session={session}
      onChosen={(choice, clips) =>
        setMade({
          note: noteOf(choice, clips),
          items: choice.moments.map(({ clip, fromMs, toMs }) => itemOf(clip, clip.id, fromMs, toMs)),
        })
      }
    />
  );
}

function noteOf({ allWeak, weak, moments }: Choice, clips: number) {
  if (allWeak) return 'Your clips are dark or shaky, so we used the middle of each.';
  const used = `${moments.length} of ${clips} clips used.`;
  if (weak === 0) return used;
  return `${used} ${weak} ${weak === 1 ? 'was' : 'were'} too dark, blurry or shaky.`;
}
