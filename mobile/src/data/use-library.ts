import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState, useSyncExternalStore } from 'react';

import type { Database } from './database';
import { libraryVersion } from './library';

/**
 * Reads from the library, and again after every change. `undefined` while loading the first time.
 * `key` names what is read: change it to read something else.
 */
export function useLibrary<T>(key: string, read: (db: Database) => Promise<T>): T | undefined {
  const db = useSQLiteContext();
  const version = useSyncExternalStore(libraryVersion.subscribe, libraryVersion.get);
  const [result, setResult] = useState<{ key: string; value: T }>();
  const [failure, setFailure] = useState<unknown>();

  useEffect(() => {
    let current = true;
    read(db).then(
      (value) => current && setResult({ key, value }),
      // Something older on the screen is better than none, above all while recording.
      (error) => current && result?.key !== key && setFailure(() => error),
    );
    return () => {
      current = false;
    };
    // `read` is a new function on every draw, and `key` says when it really differs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, key, version]);

  // Reaches the "Something stopped working" screen.
  if (failure) throw failure;
  return result?.key === key ? result.value : undefined;
}
