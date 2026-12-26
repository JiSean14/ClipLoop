import { useEffect, useRef, type ComponentRef } from 'react';
import { AccessibilityInfo, type View } from 'react-native';

/** Give this to the heading of something that opens over the screen: a screen reader then starts there. */
export function useReadFirst() {
  const heading = useRef<ComponentRef<typeof View>>(null);
  useEffect(() => {
    // The heading can be reached only once it is drawn.
    const later = setTimeout(() => {
      if (heading.current) AccessibilityInfo.sendAccessibilityEvent(heading.current, 'focus');
    }, 300);
    return () => clearTimeout(later);
  }, []);
  return heading;
}
