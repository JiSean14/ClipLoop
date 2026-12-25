import { DarkTheme, DefaultTheme, Stack, ThemeProvider, type ErrorBoundaryProps } from 'expo-router';
import { SQLiteProvider } from 'expo-sqlite';
import { useColorScheme } from 'react-native';

import { ProblemScreen } from '@/components/problem-screen';
import { useTheme } from '@/hooks/use-theme';
import { DATABASE_NAME, openForUse } from '@/data/database';

export default function RootLayout() {
  const theme = useTheme();
  const base = useColorScheme() === 'dark' ? DarkTheme : DefaultTheme;
  const colors = {
    ...base.colors,
    primary: theme.accent,
    background: theme.background,
    card: theme.background,
    text: theme.text,
    border: theme.border,
    notification: theme.record,
  };
  return (
    <ThemeProvider value={{ ...base, colors }}>
      <SQLiteProvider databaseName={DATABASE_NAME} onInit={openForUse}>
        <Stack screenOptions={{ headerShown: false }} />
      </SQLiteProvider>
    </ThemeProvider>
  );
}

/** Shown when the database cannot be opened, or a screen fails. */
export function ErrorBoundary({ retry }: ErrorBoundaryProps) {
  return <ProblemScreen onRetry={retry} />;
}
