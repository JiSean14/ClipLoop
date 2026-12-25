import { shareAsync } from 'expo-sharing';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Check, Download, Pencil, Share2 } from 'lucide-react-native';
import { useState } from 'react';
import { Alert, Linking, Platform, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Screen } from '@/components/screen';
import { DIMMED, Radius, Spacing } from '@/constants/theme';
import { saveReel } from '@/data/clip-actions';

const GALLERY = Platform.OS === 'ios' ? 'Photos' : 'Gallery';

type Props = {
  uri: string;
  onSaved: () => void;
  /** The phone does not say whether the person went through with it. */
  onShared: () => void;
  onEdit: () => void;
};

export function Finished({ uri, onSaved, onShared, onEdit }: Props) {
  const player = useVideoPlayer(uri, (made) => made.play());
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    const result = await saveReel(uri).catch(() => 'failed' as const);
    setBusy(false);
    if (result === 'saved') {
      setSaved(true);
      onSaved();
    } else if (result === 'refused') {
      Alert.alert('Allow photo access to save your reel.', undefined, [
        { text: 'Not now', style: 'cancel' },
        { text: 'Open settings', onPress: () => void Linking.openSettings() },
      ]);
    } else {
      Alert.alert('Your reel could not be saved.', 'Check that your phone has space, then try again.');
    }
  };
  const share = async () => {
    setBusy(true);
    player.pause();
    try {
      await shareAsync(uri, { mimeType: 'video/mp4', UTI: 'public.mpeg-4' });
      onShared();
    } catch {
      Alert.alert('Sharing did not work.', 'Save the reel, then share it from there.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen title="Your reel">
      <VideoView player={player} contentFit="contain" style={styles.video} />
      <View style={styles.buttons}>
        <Button
          icon={saved ? Check : Download}
          label={saved ? `Saved to ${GALLERY}` : `Save to ${GALLERY}`}
          disabled={busy || saved}
          onPress={() => void save()}
        />
        <View style={styles.row}>
          <Button
            look="second"
            icon={Share2}
            label="Share"
            disabled={busy}
            onPress={() => void share()}
            style={styles.half}
          />
          <Button look="second" icon={Pencil} label="Edit" disabled={busy} onPress={onEdit} style={styles.half} />
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  video: {
    flex: 1,
    marginHorizontal: Spacing.three,
    borderRadius: Radius.camera,
    overflow: 'hidden',
    backgroundColor: DIMMED,
  },
  buttons: { padding: Spacing.three, gap: Spacing.two },
  row: { flexDirection: 'row', gap: Spacing.two },
  half: { flex: 1 },
});
