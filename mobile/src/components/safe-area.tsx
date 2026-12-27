import { View, type ViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * Keeps clear of the phone's own bars. `SafeAreaView` learns their size only after it is first drawn on Android, so
 * what is in it jumps down. The size is known before that here, so nothing moves.
 */
export function SafeArea({ style, ...rest }: ViewProps) {
  const { top, right, bottom, left } = useSafeAreaInsets();
  return <View {...rest} style={[style, { paddingTop: top, paddingRight: right, paddingBottom: bottom, paddingLeft: left }]} />;
}
