import { useState } from 'react';
import { Share, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { readLog, saveToGallery, trialName, type Trial } from './files';
import { TrialButton } from './trial-button';

export function TrialReport({ trial }: { trial: Trial }) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  const save = async () => {
    setSaving(true);
    try {
      const { saved, already, failed } = await saveToGallery(trial);
      setMessage(`${saved} saved to the gallery, ${already} already there, ${failed} failed.`);
    } catch (error) {
      setMessage(`Could not save: ${String(error)}`);
    } finally {
      setSaving(false);
    }
  };

  const share = async () => {
    try {
      await Share.share({ message: readLog(trial) });
    } catch (error) {
      setMessage(`Could not share: ${String(error)}`);
    }
  };

  return (
    <View style={styles.report}>
      <ThemedText>Trial from {trialName(trial)}</ThemedText>
      <TrialButton label="Share report" onPress={share} />
      <TrialButton
        label={saving ? 'Saving' : 'Save clips to gallery'}
        disabled={saving}
        onPress={save}
      />
      <TrialButton label={open ? 'Hide report' : 'Show report'} onPress={() => setOpen(!open)} />
      {message !== '' && <ThemedText accessibilityLiveRegion="polite">{message}</ThemedText>}
      {open && (
        <ThemedText type="code" selectable>
          {readLog(trial)}
        </ThemedText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  report: { gap: Spacing.two, paddingTop: Spacing.four },
});
