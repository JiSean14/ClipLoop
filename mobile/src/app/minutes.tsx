import { useRouter } from 'expo-router';
import { Clapperboard, Timer } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';

import { notConnected } from '@/account/not-connected';
import { wordOf } from '@/account/server';
import { useAccount } from '@/account/use-account';
import { balanceWords, minutesOf, troubleWords } from '@/account/words';
import { Button } from '@/components/button';
import { Card, CardRow } from '@/components/card';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';

const STORE = Platform.OS === 'ios' ? 'App Store' : 'Google Play';

/** Prices are left out: the real ones come from the stores. */
export default function Minutes() {
  const router = useRouter();
  const { account, state } = useAccount();
  const [trouble, setTrouble] = useState<string | null>(null);

  const person = state?.person?.id;
  useEffect(() => {
    let open = true;
    account?.meetGuest().then(
      () => open && setTrouble(null),
      (error: unknown) => {
        if (open) setTrouble(troubleWords(wordOf(error), 'Connect to the internet to get more minutes.'));
      },
    );
    return () => {
      open = false;
    };
  }, [account, person]); // Tried again after signing in.

  const { title, detail } = state
    ? balanceWords(state)
    : { title: account ? ' ' : 'No limit', detail: account ? ' ' : 'Minutes are not counted in this test version.' };
  const more = state ? minutesOf(state.moreWhenSignedIn) : 0;
  return (
    <Screen title="Minutes">
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.balance}>
          <ThemedText type="title" style={styles.centered}>
            {title}
          </ThemedText>
          <ThemedText themeColor="textSecondary" style={styles.centered}>
            {detail}
          </ThemedText>
          {trouble !== null && (
            <ThemedText accessibilityLiveRegion="polite" style={styles.centered}>
              {trouble}
            </ThemedText>
          )}
        </View>
        {more > 0 && (
          <Button label={`Sign in for ${more} more free minutes`} onPress={() => router.push('/sign-in')} />
        )}
        {!state?.unlimited && (
          <>
            <Card>
              <ThemedText type="subtitle">Unlimited</ThemedText>
              <ThemedText themeColor="textSecondary">No limit, no ads</ThemedText>
              <Button look={more > 0 ? 'second' : 'main'} label="Yearly" onPress={notConnected} />
              <Button look="second" label="Monthly" onPress={notConnected} />
              <ThemedText type="small" themeColor="textSecondary">
                Renews automatically until you cancel in your {STORE} settings.
              </ThemedText>
            </Card>
            <Card>
              <CardRow icon={Timer} label="60-minute pack" detail="Never expires" onPress={notConnected} />
              <CardRow icon={Clapperboard} label="Watch an ad" detail="+3 min" onPress={notConnected} />
            </Card>
          </>
        )}
        <Button look="plain" label="Restore purchases" onPress={notConnected} />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: Spacing.three, gap: Spacing.three },
  balance: { alignItems: 'center', gap: Spacing.one, paddingVertical: Spacing.three },
  centered: { textAlign: 'center' },
});
