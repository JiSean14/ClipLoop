import { NavigationBar } from 'expo-navigation-bar';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider, type ErrorBoundaryProps } from 'expo-router';
import { SQLiteProvider } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, useColorScheme } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { AccountProvider } from '@/account/use-account';
import { ProblemScreen } from '@/components/problem-screen';
import { recover } from '@/data/clip-files';
import { DATABASE_NAME, openForUse, type Database } from '@/data/database';
import { applySavedLook } from '@/data/look';
import { useTheme } from '@/hooks/use-theme';

applySavedLook();

async function open(db: Database) {
  await openForUse(db);
  await recover(db);
}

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
      <GestureHandlerRootView style={[styles.screen, { backgroundColor: theme.background }]}>
        <SQLiteProvider databaseName={DATABASE_NAME} onInit={open}>
          <AccountProvider>
            <StatusBar style="auto" />
            <NavigationBar style="auto" />
            <Stack screenOptions={{ headerShown: false }} />
          </AccountProvider>
        </SQLiteProvider>
      </GestureHandlerRootView>
    </ThemeProvider>
  );
}

/** Shown when the database cannot be opened, or a screen fails. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  return <ProblemScreen error={error} onRetry={retry} />;
}

const styles = StyleSheet.create({ screen: { flex: 1 } });
