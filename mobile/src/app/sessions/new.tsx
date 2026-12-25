import { randomUUID } from 'expo-crypto';
import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { Alert, ScrollView, StyleSheet } from 'react-native';

import { Button } from '@/components/button';
import { NameField } from '@/components/name-field';
import { Screen } from '@/components/screen';
import { Spacing } from '@/constants/theme';
import { createSession } from '@/data/library';

export default function NewSession() {
  const db = useSQLiteContext();
  const router = useRouter();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);

  const create = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const id = randomUUID();
      await createSession(db, id, name, Date.now());
      router.replace(`/sessions/${id}`);
    } catch {
      setBusy(false);
      Alert.alert('The session could not be made.', 'Try again.');
    }
  };

  return (
    <Screen title="New session">
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <NameField autoFocus value={name} onChangeText={setName} onSubmitEditing={() => void create()} />
        <Button label="Create session" disabled={busy} onPress={() => void create()} />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({ content: { padding: Spacing.three, gap: Spacing.three } });
