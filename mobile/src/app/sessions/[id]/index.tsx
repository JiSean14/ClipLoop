import { useLocalSearchParams } from 'expo-router';

import { SessionScreen } from '@/library/session-screen';

export default function SessionRoute() {
  const { id } = useLocalSearchParams<'/sessions/[id]'>();
  return <SessionScreen key={id} id={id} />;
}
