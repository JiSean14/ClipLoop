import { Camera as CameraIcon } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { ThemedText } from '@/components/themed-text';
import { Upright } from '@/components/upright';
import { OnVideo, OUTLINE, Radius, Spacing } from '@/constants/theme';
import { shortTime } from '@/format';
import type { Turn } from '@/modules/video-tools';
import { GAP_SECONDS, type Setup } from '@/recording/setup';
import { Ruler } from './ruler';
import type { summary } from './setup-notice';

export type CameraAccess = 'unasked' | 'refused' | 'allowed';

type Props = {
  turn: Turn;
  setup: Setup;
  /** The session the clips are added to. */
  into: string | null;
  words: ReturnType<typeof summary>;
  notice: string | null;
  access: CameraAccess;
  onTurnOn: () => void;
  onOpenSettings: () => void;
  onChange: (choice: Partial<Setup>) => void;
};

/** What lies over the camera before a session starts. */
export function SetupView(props: Props) {
  const { turn, setup, into, words, notice, access, onChange } = props;
  return (
    <Upright turn={turn} style={styles.view}>
      {access === 'allowed' ? <View>{into !== null && <Into name={into} />}</View> : <AskForCamera {...props} />}
      <View style={styles.lower}>
        {notice !== null && (
          <ThemedText
            type="small"
            accessibilityLiveRegion="polite"
            maxFontSizeMultiplier={1.6}
            style={[styles.onVideo, styles.notice]}>
            {notice}
          </ThemedText>
        )}
        <View style={styles.row}>
          <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
            <ThemedText type="small" maxFontSizeMultiplier={1.6} style={styles.left}>
              One clip every
            </ThemedText>
            <ThemedText type="strong" maxFontSizeMultiplier={1.4} style={[styles.left, styles.value]}>
              {shortTime(setup.gapSeconds)}
            </ThemedText>
          </View>
          <View accessible style={styles.summary}>
            <ThemedText type="strong" maxFontSizeMultiplier={1.6} style={styles.onVideo}>
              {words.clips}
            </ThemedText>
            <ThemedText type="small" maxFontSizeMultiplier={1.6} style={styles.onVideo}>
              {words.video}
            </ThemedText>
          </View>
        </View>
        <Ruler
          label="One clip every"
          choices={GAP_SECONDS}
          value={setup.gapSeconds}
          words={shortTime}
          onChange={(gapSeconds) => onChange({ gapSeconds })}
          turn={turn}
          line={OnVideo.mark}
          marker={OnVideo.marker}
          onPicture
        />
      </View>
    </Upright>
  );
}

function Into({ name }: { name: string }) {
  return (
    <ThemedText type="small" numberOfLines={1} maxFontSizeMultiplier={1.4} style={[styles.onVideo, styles.into]}>
      {name}
    </ThemedText>
  );
}

function AskForCamera({ access, onTurnOn, onOpenSettings }: Props) {
  const refused = access === 'refused';
  return (
    <View style={styles.ask}>
      <CameraIcon size={28} color={OnVideo.text} />
      <ThemedText type="subtitle" accessibilityRole="header" maxFontSizeMultiplier={1.4} style={styles.onVideo}>
        Set up your shot
      </ThemedText>
      <ThemedText maxFontSizeMultiplier={1.6} style={styles.onVideo}>
        {refused
          ? 'Clipterval needs the camera and microphone to record.'
          : 'Your video stays on this device.'}
      </ThemedText>
      <Button
        small
        look="second"
        label={refused ? 'Open settings' : 'Turn on camera'}
        onPress={refused ? onOpenSettings : onTurnOn}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  view: { justifyContent: 'space-between' },
  ask: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.two, padding: Spacing.three },
  into: { marginTop: Spacing.two, marginHorizontal: Spacing.three },
  lower: { paddingHorizontal: Spacing.three },
  onVideo: { ...OUTLINE.words, color: OnVideo.text, textAlign: 'center' },
  left: { ...OUTLINE.words, color: OnVideo.text },
  value: { fontSize: 20, lineHeight: 26 },
  // It must be read, so it alone has a box.
  notice: {
    alignSelf: 'center',
    marginBottom: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: Radius.small,
    overflow: 'hidden',
    backgroundColor: OnVideo.shade,
  },
  row: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: Spacing.two },
  summary: { alignItems: 'flex-end', flexShrink: 1 },
});
