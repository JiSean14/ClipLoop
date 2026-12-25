import { useLocalSearchParams } from 'expo-router';

import { SessionScreen } from '@/library/session-screen';

export default function SessionRoute() {
  const { id, pick, at } = useLocalSearchParams<'/sessions/[id]', { pick?: string; at?: string }>();
  return <SessionScreen key={id} id={id} pick={pick} pickedAt={at} />;
}
