import { Camera as CameraIcon } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { TextOnPicture } from '@/components/text-on-picture';
import { ThemedText } from '@/components/themed-text';
import { Upright } from '@/components/upright';
import { OnVideo, OUTLINE, Radius, Spacing, TouchTarget } from '@/constants/theme';
import { shortTime } from '@/format';
import type { Turn } from '@/modules/video-tools';
import { GAP_SECONDS, USUAL, type Setup } from '@/recording/setup';
import { SIDE } from './layout';
import { PullBar } from './pull-bar';
import { Ruler } from './ruler';
import type { summary } from './setup-notice';
import { zoomWords } from './use-zoom';

export type CameraAccess = 'unasked' | 'refused' | 'allowed';

type Props = {
  turn: Turn;
  setup: Setup;
  /** The session the clips are added to. */
  into: string | null;
  words: ReturnType<typeof summary>;
  notice: string | null;
  access: CameraAccess;
  zoom: number;
  onNormalZoom: () => void;
  onZoomStep: (closer: boolean) => void;
  onTurnOn: () => void;
  onOpenSettings: () => void;
  onChange: (choice: Partial<Setup>) => void;
  onOpenSettingsPanel: () => void;
};

/** What lies over the camera before a session starts. */
export function SetupView(props: Props) {
  const { turn, setup, into, words, notice, access, onChange, onOpenSettingsPanel } = props;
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
            <TextOnPicture type="small" maxFontSizeMultiplier={1.6}>
              One clip every
            </TextOnPicture>
            <TextOnPicture type="strong" maxFontSizeMultiplier={1.4} style={styles.value}>
              {shortTime(setup.gapSeconds)}
            </TextOnPicture>
          </View>
          {access === 'allowed' && <Zoom {...props} />}
          <View accessible style={styles.summary}>
            <TextOnPicture type="strong" maxFontSizeMultiplier={1.6} style={styles.right}>
              {words.clips}
            </TextOnPicture>
            <TextOnPicture type="small" maxFontSizeMultiplier={1.6} style={styles.right}>
              {words.video}
            </TextOnPicture>
          </View>
        </View>
        <Ruler
          label="One clip every"
          choices={GAP_SECONDS}
          usual={USUAL.gapSeconds}
          value={setup.gapSeconds}
          words={shortTime}
          onChange={(gapSeconds) => onChange({ gapSeconds })}
          turn={turn}
          line={OnVideo.mark}
          marker={OnVideo.marker}
        />
        {turn !== 0 && <PullBar key={turn} turn={turn} look={styles.bar} onOpen={onOpenSettingsPanel} />}
      </View>
    </Upright>
  );
}

function Into({ name }: { name: string }) {
  return (
    <View style={styles.into}>
      <TextOnPicture type="small" numberOfLines={1} maxFontSizeMultiplier={1.4} style={styles.center}>
        {name}
      </TextOnPicture>
    </View>
  );
}

/** Shows how far the pinch has zoomed. A tap goes back to normal. */
function Zoom({ zoom, onNormalZoom, onZoomStep }: Props) {
  return (
    <Pressable
      accessibilityRole="adjustable"
      accessibilityLabel="Zoom"
      accessibilityHint="Double tap for the normal view"
      accessibilityValue={{ text: zoomWords(zoom) }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }, { name: 'activate' }]}
      onAccessibilityAction={({ nativeEvent: { actionName } }) =>
        actionName === 'activate' ? onNormalZoom() : onZoomStep(actionName === 'increment')
      }
      onPress={onNormalZoom}
      style={styles.zoom}>
      <TextOnPicture type="small" maxFontSizeMultiplier={1.2}>
        {zoomWords(zoom)}
      </TextOnPicture>
    </Pressable>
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
  zoom: { minWidth: TouchTarget.normal, height: TouchTarget.normal, alignItems: 'center', justifyContent: 'center' },
  into: { marginTop: Spacing.two, marginHorizontal: Spacing.three },
  lower: { paddingHorizontal: SIDE },
  bar: { ...OUTLINE.shape, backgroundColor: OnVideo.mark },
  onVideo: { ...OUTLINE.words, color: OnVideo.text, textAlign: 'center' },
  center: { textAlign: 'center' },
  right: { textAlign: 'right' },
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
