import { useColorScheme } from 'react-native';

import { AroundPicture, Colors } from '@/constants/theme';

const useMode = () => (useColorScheme() === 'dark' ? 'dark' : 'light');

export const useTheme = () => Colors[useMode()];

export const useAroundPicture = () => AroundPicture[useMode()];
