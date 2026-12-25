import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { ArrowRightLeft, Clapperboard, Download, Trash2, type LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { Alert, Linking, Platform, Pressable, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Radius, Spacing } from '@/constants/theme';
import { removeClips, saveToGallery } from '@/data/clip-actions';
import type { Clip } from '@/data/library';
import { count, fileSize } from '@/format';
import { useTheme } from '@/hooks/use-theme';

const GALLERY = Platform.OS === 'ios' ? 'Photos' : 'Gallery';

type Props = {
  chosen: readonly Clip[];
  /** Keeps only these ticked. */
  onChoose: (clips: readonly Clip[]) => void;
};

/** What can be done with the ticked clips. */
export function SelectionBar({ chosen, onChoose }: Props) {
  const db = useSQLiteContext();
  const router = useRouter();
  const [saving, setSaving] = useState(false);

  const remove = async (clips: readonly Clip[]) => {
    try {
      await removeClips(db, clips);
    } catch {
      Alert.alert('Some clips could not be deleted.', 'Try again.');
    }
  };

  const askToDelete = () =>
    Alert.alert(`Delete ${count(chosen.length, 'clip')}?`, "This can't be undone.", [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => void remove(chosen) },
    ]);

  const save = async () => {
    if (saving) return;
    setSaving(true);
    const { saved, failed, refused } = await saveToGallery(db, chosen).catch(() => ({
      saved: [],
      failed: chosen,
      refused: false,
    }));
    setSaving(false);
    onChoose(failed);
    if (refused) {
      Alert.alert('Allow photo access to save your clips.', undefined, [
        { text: 'Not now', style: 'cancel' },
        { text: 'Open settings', onPress: () => void Linking.openSettings() },
      ]);
    } else if (failed.length > 0) {
      Alert.alert(
        `${saved.length} of ${count(chosen.length, 'clip')} saved.`,
        'The rest are still selected. Check that your phone has space, then try again.',
      );
    } else {
      const bytes = saved.reduce((sum, clip) => sum + clip.bytes, 0);
      Alert.alert(
        `${count(saved.length, 'clip')} saved to ${GALLERY}.`,
        `Delete ${saved.length === 1 ? 'it' : 'them'} from Clipterval to free up ${fileSize(bytes)}?`,
        [
          { text: 'Keep', style: 'cancel' },
          { text: 'Delete copies', onPress: () => void remove(saved) },
        ],
      );
    }
  };

  const ids = chosen.map(({ id }) => id).join(',');

  return (
    <ThemedView type="backgroundElement" style={styles.bar}>
      <Action
        icon={Clapperboard}
        label={`Compile ${chosen.length}`}
        onPress={() => router.push({ pathname: '/reel', params: { ids } })}
      />
      <Action icon={ArrowRightLeft} label="Move" onPress={() => router.push({ pathname: '/move', params: { ids } })} />
      <Action icon={Download} label={saving ? 'Saving' : 'Save'} disabled={saving} onPress={() => void save()} />
      <Action icon={Trash2} label="Delete" disabled={saving} onPress={askToDelete} />
    </ThemedView>
  );
}

type ActionProps = { icon: LucideIcon; label: string; disabled?: boolean; onPress: () => void };

function Action({ icon: Icon, label, disabled = false, onPress }: ActionProps) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.action, (pressed || disabled) && styles.faded]}>
      <Icon size={20} color={theme.text} />
      <ThemedText type="small" maxFontSizeMultiplier={1.4} numberOfLines={2} style={styles.label}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

/** Lists scroll clear of the bar by this much. */
export const BAR_SPACE = 104;

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    left: Spacing.three,
    right: Spacing.three,
    bottom: Spacing.three,
    flexDirection: 'row',
    padding: Spacing.two,
    borderRadius: Radius.camera,
    elevation: 6,
  },
  action: { flex: 1, minHeight: 56, alignItems: 'center', justifyContent: 'center', gap: Spacing.half },
  label: { textAlign: 'center' },
  faded: { opacity: 0.5 },
});
