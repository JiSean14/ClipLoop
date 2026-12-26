import { useRouter } from 'expo-router';
import { openAuthSessionAsync } from 'expo-web-browser';
import { useState } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet } from 'react-native';

import { Button } from '@/components/button';
import { Screen } from '@/components/screen';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import type { OpenPage } from './login';
import { notConnected } from './not-connected';
import { wordOf } from './server';
import { useAccount } from './use-account';
import { troubleWords } from './words';

const openPage: OpenPage = async (url, back) => {
  const result = await openAuthSessionAsync(url, back);
  return result.type === 'success' ? result.url : null;
};

export function SignInScreen() {
  const router = useRouter();
  const { account } = useAccount();
  const [step, setStep] = useState<'choose' | 'email' | 'code'>('choose');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const attempt = async (task: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    try {
      await task();
    } catch (error) {
      setMessage(troubleWords(wordOf(error), 'Connect to the internet to sign in.'));
    } finally {
      setBusy(false);
    }
  };

  const sendCode = (again: boolean) =>
    attempt(async () => {
      await account?.sendCode(email.trim());
      setCode('');
      setStep('code');
      if (again) setMessage('A new code is on its way.');
    });
  const checkCode = () =>
    attempt(async () => {
      if (await account?.checkCode(email.trim(), code)) close();
    });
  const withGoogle = () =>
    attempt(async () => {
      if (await account?.withGoogle(openPage)) close();
    });
  const withoutAccount = () =>
    attempt(async () => {
      await account?.goOnAsGuest();
      close();
    });

  return (
    <Screen title="Sign in">
      <KeyboardAvoidingView behavior="padding" style={styles.fill}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {step === 'choose' && (
            <>
              <ThemedText type="subtitle">Get 10 free minutes a month</ThemedText>
              <ThemedText themeColor="textSecondary">
                Your account keeps your minutes and purchases. Your videos stay on this phone.
              </ThemedText>
              <Button
                look="second"
                label="Continue with Google"
                disabled={busy}
                onPress={account ? () => void withGoogle() : notConnected}
              />
              <Button
                look="second"
                label="Continue with email"
                disabled={busy}
                onPress={
                  account
                    ? () => {
                        setMessage(null);
                        setStep('email');
                      }
                    : notConnected
                }
              />
              <Button look="plain" label="Continue without an account" disabled={busy} onPress={() => void withoutAccount()} />
              <ThemedText type="small" themeColor="textSecondary" style={styles.centered}>
                5 free minutes a month instead of 10.
              </ThemedText>
            </>
          )}
          {step === 'email' && (
            <>
              <ThemedText type="subtitle">Your email address</ThemedText>
              <ThemedText themeColor="textSecondary">We send you a 6-digit code. There is no password.</ThemedText>
              <TextField
                accessibilityLabel="Email address"
                placeholder="name@example.com"
                value={email}
                onChangeText={setEmail}
                onSubmitEditing={() => void sendCode(false)}
                autoFocus
                autoCapitalize="none"
                autoComplete="email"
                autoCorrect={false}
                inputMode="email"
              />
              <Button label="Send code" disabled={busy || !email.includes('@')} onPress={() => void sendCode(false)} />
            </>
          )}
          {step === 'code' && (
            <>
              <ThemedText type="subtitle">Enter the code</ThemedText>
              <ThemedText themeColor="textSecondary">
                {`We sent it to ${email.trim()}. It works for 10 minutes.`}
              </ThemedText>
              <TextField
                accessibilityLabel="6-digit code"
                value={code}
                onChangeText={(text) => setCode(text.replace(/\D/g, '').slice(0, 6))}
                onSubmitEditing={() => void checkCode()}
                autoFocus
                autoComplete="one-time-code"
                inputMode="numeric"
                style={styles.code}
              />
              <Button label="Sign in" disabled={busy || code.length < 6} onPress={() => void checkCode()} />
              <Button look="plain" label="Send a new code" disabled={busy} onPress={() => void sendCode(true)} />
              <Button
                look="plain"
                label="Use another email address"
                disabled={busy}
                onPress={() => {
                  setMessage(null);
                  setStep('email');
                }}
              />
            </>
          )}
          {message !== null && (
            <ThemedText accessibilityLiveRegion="polite" style={styles.centered}>
              {message}
            </ThemedText>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { padding: Spacing.four, gap: Spacing.three },
  centered: { textAlign: 'center' },
  code: { fontSize: 24, letterSpacing: 6, textAlign: 'center' },
});
