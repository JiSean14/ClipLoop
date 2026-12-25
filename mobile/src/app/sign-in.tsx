import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet } from 'react-native';

import { notConnected } from '@/account/not-connected';
import { Button } from '@/components/button';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';

export default function SignIn() {
  const router = useRouter();
  return (
    <Screen title="Sign in">
      <ScrollView contentContainerStyle={styles.content}>
        <ThemedText type="subtitle">Sign in to keep recording</ThemedText>
        <ThemedText themeColor="textSecondary">
          Your account keeps your minutes and purchases. Your videos stay on this phone.
        </ThemedText>
        <Button look="strong" label="Continue with Apple" onPress={notConnected} />
        <Button look="second" label="Continue with Google" onPress={notConnected} />
        <Button look="second" label="Continue with email" onPress={notConnected} />
        <Button look="plain" label="Not now" onPress={() => router.back()} />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({ content: { padding: Spacing.four, gap: Spacing.three } });
