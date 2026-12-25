import { useIsFocused, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback } from 'react';

import { sessionById } from '@/data/library';
import { loadSetup } from '@/data/setup';
import { useLibrary } from '@/data/use-library';
import { CameraReady } from './camera-ready';
import { Loading } from '@/components/loading';

/** Record setup and Recording. Waits for the last choices, so the sliders do not jump. */
export function CameraScreen() {
  const router = useRouter();
  const focused = useIsFocused();
  /** Set by "Record into this session". */
  const { into } = useLocalSearchParams<{ into?: string }>();
  const setup = useLibrary('setup', loadSetup);
  const session = useLibrary(`into ${into}`, async (db) => (into ? sessionById(db, into) : null));

  const onDone = useCallback(
    (sessionId: string | null) => {
      router.setParams({ into: undefined });
      if (sessionId) router.push(`/sessions/${sessionId}`);
    },
    [router],
  );

  if (!setup) return <Loading />;
  return <CameraReady saved={setup} into={session ?? null} focused={focused} onDone={onDone} />;
}
