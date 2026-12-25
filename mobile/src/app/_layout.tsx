import { DarkTheme, DefaultTheme, Stack, ThemeProvider, type ErrorBoundaryProps } from 'expo-router';
import { SQLiteProvider } from 'expo-sqlite';
import { StyleSheet, useColorScheme } from 'react-native';

import { ProblemScreen } from '@/components/problem-screen';
import { ThemedView } from '@/components/themed-view';
import { DATABASE_NAME, openForUse } from '@/data/database';
import { useTheme } from '@/hooks/use-theme';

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
      {/* Keeps the screen in the app's color while the database opens. */}
      <ThemedView style={styles.screen}>
        <SQLiteProvider databaseName={DATABASE_NAME} onInit={openForUse}>
          <Stack screenOptions={{ headerShown: false }} />
        </SQLiteProvider>
      </ThemedView>
    </ThemeProvider>
  );
}

/** Shown when the database cannot be opened, or a screen fails. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  return <ProblemScreen error={error} onRetry={retry} />;
}

const styles = StyleSheet.create({ screen: { flex: 1 } });
