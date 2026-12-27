import { PixelRatio, Platform } from 'react-native';

/** From the approved design, "Look". */
export const Colors = {
  light: {
    text: '#332C28',
    background: '#F0E6DA',
    backgroundElement: '#FBF7F1',
    backgroundSelected: '#E3D5C5',
    textSecondary: '#5F534A',
    border: '#8A7B6E',
    accent: '#4C6B5C',
    onAccent: '#FFFFFF',
    highlight: '#4C6B5C',
    onHighlight: '#FFFFFF',
    onHighlightSecond: '#E4EDE6',
    chosen: '#4C6B5C',
    onChosen: '#FFFFFF',
    record: '#B93A1E',
    onRecord: '#FFFFFF',
    marker: '#A8700A',
  },
  dark: {
    text: '#F0E6DA',
    background: '#211B17',
    backgroundElement: '#302823',
    backgroundSelected: '#4F443C',
    textSecondary: '#C4B5A6',
    border: '#94857A',
    accent: '#8FBBA5',
    onAccent: '#211B17',
    highlight: '#3F5C4E',
    onHighlight: '#F0E6DA',
    onHighlightSecond: '#D5DDD2',
    chosen: '#4F7D68',
    onChosen: '#FFFFFF',
    record: '#FF8A6B',
    onRecord: '#211B17',
    marker: '#F2C14E',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

/** The waiting screen is pure black, not the dark background, to save battery. */
export const DIMMED = '#000000';

/** On top of camera pictures and clips, in both modes. */
export const OnVideo = {
  text: '#FFFFFF',
  frame: '#17120F',
  shade: 'rgba(15, 11, 9, 0.72)',
  button: 'rgba(33, 27, 23, 0.6)',
  clear: 'transparent',
  buttonOn: '#F0E6DA',
  onButtonOn: '#211B17',
  line: 'rgba(255, 255, 255, 0.4)',
  /** Marks on the ruler, which must show on a bright picture too. */
  mark: 'rgba(255, 255, 255, 0.85)',
  marker: Colors.dark.marker,
  record: Colors.dark.record,
  onRecord: Colors.dark.onRecord,
} as const;

/** Around the camera picture: the app's beige in light mode, black in dark mode. */
export const AroundPicture = {
  light: {
    fill: Colors.light.background,
    ink: Colors.light.text,
    line: Colors.light.border,
    marker: Colors.light.marker,
    record: Colors.light.record,
  },
  dark: { fill: DIMMED, ink: OnVideo.text, line: OnVideo.mark, marker: OnVideo.marker, record: OnVideo.record },
} as const;

/** Android counts this in the screen's own dots and blurs less for the same number, so this makes both phones alike. */
const blur = (size: number) => (Platform.OS === 'android' ? ((size / 2) * PixelRatio.get() - 0.5) / 0.577 : size);

/** Keeps words and thin lines readable straight on the picture, without a dark area behind them. */
export const OUTLINE = {
  words: { textShadowColor: '#000000', textShadowRadius: blur(4), textShadowOffset: { width: 0, height: 1 } },
  /** Tight around the letters. See `TextOnPicture`. */
  edge: { textShadowColor: '#000000', textShadowRadius: blur(2), textShadowOffset: { width: 0, height: 0 } },
  shape: { boxShadow: '0px 0px 0px 0.5px rgba(0, 0, 0, 0.3), 0px 0px 4px rgba(0, 0, 0, 0.95)' },
} as const;

/** Behind a question or a panel. */
export const SCRIM = 'rgba(15, 11, 9, 0.65)';

/**
 * Each weight is its own font, so never add `fontWeight` to these: Android would thicken it again.
 * `app.json` builds them into the app under the same names on both platforms.
 */
export const Fonts = {
  regular: 'DMSans-Regular',
  medium: 'DMSans-Medium',
  semiBold: 'DMSans-SemiBold',
  mono: Platform.select({ ios: 'Menlo', default: 'monospace' }),
} as const;

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const Radius = { small: 12, card: 20, camera: 28, full: 999 } as const;

/** Smallest size of anything to tap. Pause and Stop are taller. */
export const TouchTarget = { normal: 48, large: 64 } as const;
