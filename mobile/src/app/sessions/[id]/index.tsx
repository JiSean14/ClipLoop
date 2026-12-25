import { useLocalSearchParams } from 'expo-router';

import { SessionScreen } from '@/library/session-screen';

export default function SessionRoute() {
  const { id, pick } = useLocalSearchParams<'/sessions/[id]', { pick?: string }>();
  return <SessionScreen key={id} id={id} pick={pick} />;
}
