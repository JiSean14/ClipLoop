import * as Updates from 'expo-updates';
import { useState } from 'react';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { ThemedText } from '@/components/themed-text';
import { longDate, timeOfDay } from '@/format';
import { useHour24 } from '@/hooks/use-hour24';

/** For testing: says which version this is, and gets a newer one without installing the app again. */
export function VersionCard() {
  const hour24 = useHour24();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  if (!Updates.isEnabled) return null;

  const made = Updates.createdAt?.getTime();
  const getLatest = async () => {
    setBusy(true);
    setResult(null);
    try {
      const { isAvailable } = await Updates.checkForUpdateAsync();
      if (isAvailable) {
        await Updates.fetchUpdateAsync();
        await Updates.reloadAsync();
      } else setResult('You have the latest version.');
    } catch {
      setResult('Could not get the latest version. Check your connection and try again.');
    }
    setBusy(false);
  };

  return (
    <Card>
      <ThemedText type="strong">Test version</ThemedText>
      {made !== undefined && (
        <ThemedText themeColor="textSecondary">{`${longDate(made)}, ${timeOfDay(made, hour24)}`}</ThemedText>
      )}
      {result !== null && <ThemedText accessibilityLiveRegion="polite">{result}</ThemedText>}
      <Button
        look="second"
        label={busy ? 'Getting the latest version' : 'Get the latest version'}
        disabled={busy}
        onPress={() => void getLatest()}
      />
    </Card>
  );
}
