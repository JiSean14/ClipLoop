import { Stack } from 'expo-router';

/** Only in the trial app. See `app.config.js`. */
export default function TrialLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
