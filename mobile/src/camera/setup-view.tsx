import { Camera as CameraIcon, Flashlight, Grid3x3, Mic, MicOff, SlidersHorizontal } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { IconButton } from '@/components/icon-button';
import { Shade } from '@/components/shade';
import { ThemedText } from '@/components/themed-text';
import { Upright } from '@/components/upright';
import { OnVideo, Radius, Spacing } from '@/constants/theme';
import { shortTime } from '@/format';
import type { Turn } from '@/modules/video-tools';
import { GAP_SECONDS, type Setup } from '@/recording/setup';
import { Ruler } from './ruler';
import type { summary } from './setup-notice';

export type CameraAccess = 'unasked' | 'refused' | 'allowed';

type Props = {
  turn: Turn;
  setup: Setup;
  words: ReturnType<typeof summary>;
  notice: string | null;
  access: CameraAccess;
  /** Null when the phone has no light on this side. */
  light: boolean | null;
  onTurnOn: () => void;
  onOpenSettings: () => void;
  onChange: (choice: Partial<Setup>) => void;
  onLight: () => void;
  onPanel: () => void;
};

/** What lies over the camera before a session starts. */
export function SetupView(props: Props) {
  const { turn, setup, words, notice, access, light, onChange } = props;
  return (
    <Upright turn={turn} style={styles.view}>
      {access === 'allowed' ? <View /> : <AskForCamera {...props} />}
      <View style={styles.lower}>
        <Shade />
        {notice !== null && (
          <ThemedText accessibilityLiveRegion="polite" maxFontSizeMultiplier={1.6} style={styles.onVideo}>
            {notice}
          </ThemedText>
        )}
        <View style={styles.row}>
          <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
            <ThemedText type="small" maxFontSizeMultiplier={1.6} style={styles.left}>
              One clip every
            </ThemedText>
            <ThemedText type="subtitle" maxFontSizeMultiplier={1.4} style={styles.left}>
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
          line={OnVideo.line}
          marker={OnVideo.marker}
        />
        <View style={styles.tools}>
          <Tool
            label="Sound"
            icon={setup.sound ? Mic : MicOff}
            on={setup.sound}
            onPress={() => onChange({ sound: !setup.sound })}
          />
          <Tool label="Grid" icon={Grid3x3} on={setup.grid} onPress={() => onChange({ grid: !setup.grid })} />
          {light !== null && <Tool label="Light" icon={Flashlight} on={light} onPress={props.onLight} />}
          <Tool label="Session settings" icon={SlidersHorizontal} onPress={props.onPanel} />
        </View>
      </View>
    </Upright>
  );
}

type ToolProps = Pick<Parameters<typeof IconButton>[0], 'label' | 'icon' | 'on' | 'onPress'>;

function Tool(props: ToolProps) {
  return (
    <IconButton
      {...props}
      fill={props.on ? OnVideo.buttonOn : OnVideo.button}
      ink={props.on ? OnVideo.onButtonOn : OnVideo.text}
      style={styles.tool}
    />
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
  lower: { padding: Spacing.three, paddingTop: 72 },
  onVideo: { color: OnVideo.text, textAlign: 'center' },
  left: { color: OnVideo.text },
  row: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: Spacing.two },
  summary: { alignItems: 'flex-end', flexShrink: 1 },
  tools: { flexDirection: 'row', justifyContent: 'center', gap: Spacing.two },
  tool: { width: 52, borderRadius: Radius.full },
});
