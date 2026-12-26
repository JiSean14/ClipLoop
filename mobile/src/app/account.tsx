import { useRouter } from 'expo-router';
import { FileText, LifeBuoy, LogOut, RotateCcw, Shield, Trash2 } from 'lucide-react-native';
import { ScrollView, StyleSheet } from 'react-native';

import { LookCard } from '@/account/look-card';
import { notConnected } from '@/account/not-connected';
import { Button } from '@/components/button';
import { Card, CardRow } from '@/components/card';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { VersionCard } from '@/components/version-card';
import { Spacing } from '@/constants/theme';

export default function Account() {
  const router = useRouter();
  return (
    <Screen title="Account">
      <ScrollView contentContainerStyle={styles.content}>
        <Card>
          <ThemedText type="subtitle">No limit</ThemedText>
          <ThemedText themeColor="textSecondary">Minutes are not counted in this test version.</ThemedText>
          <Button look="second" label="Get minutes" onPress={() => router.push('/minutes')} />
        </Card>
        <Button label="Sign in" onPress={() => router.push('/sign-in')} />
        <LookCard />
        <Card>
          <CardRow icon={RotateCcw} label="Restore purchases" onPress={notConnected} />
          <CardRow icon={LifeBuoy} label="Contact support" onPress={notConnected} />
          <CardRow icon={Shield} label="Privacy policy" onPress={notConnected} />
          <CardRow icon={FileText} label="Terms" onPress={notConnected} />
        </Card>
        <Card>
          <CardRow icon={LogOut} label="Sign out" onPress={notConnected} />
          <CardRow icon={Trash2} label="Delete account" onPress={notConnected} />
        </Card>
        <VersionCard />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({ content: { padding: Spacing.three, gap: Spacing.three } });
