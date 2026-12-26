import { useRouter } from 'expo-router';
import { FileText, LifeBuoy, LogOut, RotateCcw, Shield, Trash2 } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { LookCard } from '@/account/look-card';
import { notConnected } from '@/account/not-connected';
import { wordOf } from '@/account/server';
import { useAccount } from '@/account/use-account';
import { balanceWords, troubleWords } from '@/account/words';
import { Button } from '@/components/button';
import { Card, CardRow } from '@/components/card';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { VersionCard } from '@/components/version-card';
import { Spacing } from '@/constants/theme';

export default function Account() {
  const { fontScale } = useWindowDimensions();
  const router = useRouter();
  const { account, state } = useAccount();
  const [deleting, setDeleting] = useState(false);

  useEffect(() => void account?.refresh(), [account]);

  const { title, detail } =
    account && state
      ? balanceWords(state)
      : { title: account ? ' ' : 'No limit', detail: account ? ' ' : 'Minutes are not counted in this test version.' };
  const person = state?.person ?? null;
  const canDelete = person !== null || state?.guestOnServer === true;

  const askToSignOut = () =>
    Alert.alert('Sign out?', 'Your clips stay on this phone. Your minutes are here again when you sign back in.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', onPress: () => void account?.signOut() },
    ]);

  const deleteNow = async () => {
    setDeleting(true);
    try {
      await account?.deleteEverything();
      Alert.alert(person ? 'Your account is deleted' : 'Your data is deleted', 'Your clips are still on this phone.');
    } catch (error) {
      const word = wordOf(error);
      if (word !== 'signed_out') {
        Alert.alert('Not deleted yet', troubleWords(word, 'Connect to the internet and try again.'));
      } else if (person) {
        Alert.alert("You've been signed out", 'If your account is still there, sign in again to delete it.');
      } else {
        Alert.alert('Nothing left to delete here', 'This phone no longer has access to any data on our server.');
      }
    } finally {
      setDeleting(false);
    }
  };
  const askToDelete = () =>
    Alert.alert(
      person ? 'Delete your account?' : 'Delete your data?',
      `You'll lose ${person ? 'your remaining minutes' : 'any minutes you bought'}. Clips on this phone are not deleted.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => void deleteNow() },
      ],
    );

  const button = [styles.button, { flexBasis: 130 * fontScale }];

  return (
    <Screen title="Account">
      <ScrollView contentContainerStyle={styles.content}>
        <Card>
          <ThemedText type="subtitle">{title}</ThemedText>
          <ThemedText themeColor="textSecondary">{detail}</ThemedText>
          <View style={styles.buttons}>
            {!person && <Button small label="Sign in" onPress={() => router.push('/sign-in')} style={button} />}
            <Button small look="second" label="Get minutes" onPress={() => router.push('/minutes')} style={button} />
          </View>
        </Card>
        {state?.wasSignedOut && (
          <ThemedText accessibilityLiveRegion="polite">
            You&apos;ve been signed out. Sign in again to see your minutes.
          </ThemedText>
        )}
        {person && (
          <ThemedText themeColor="textSecondary">
            {person.email === null ? 'Signed in' : `Signed in as ${person.email}`}
          </ThemedText>
        )}
        <LookCard />
        <Card>
          <CardRow icon={RotateCcw} label="Restore purchases" onPress={notConnected} />
          <CardRow icon={LifeBuoy} label="Contact support" onPress={notConnected} />
          <CardRow icon={Shield} label="Privacy policy" onPress={notConnected} />
          <CardRow icon={FileText} label="Terms" onPress={notConnected} />
        </Card>
        {canDelete && (
          <Card>
            {person && <CardRow icon={LogOut} label="Sign out" onPress={askToSignOut} />}
            <CardRow
              icon={Trash2}
              label={deleting ? 'Deleting' : person ? 'Delete account' : 'Delete my data'}
              onPress={() => !deleting && askToDelete()}
            />
          </Card>
        )}
        <VersionCard />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: Spacing.three, gap: Spacing.three },
  // Side by side, or below each other when large text needs the room.
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two, paddingTop: Spacing.two },
  button: { flexGrow: 1 },
});
