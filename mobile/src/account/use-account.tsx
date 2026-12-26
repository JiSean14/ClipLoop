import { useSQLiteContext } from 'expo-sqlite';
import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { Account, type AccountState } from './account';
import { phoneKeys } from './keys';
import { Login } from './login';
import { server, type Server } from './server';

const Shared = createContext<Account | null>(null);

export function AccountProvider({ children }: { children: ReactNode }) {
  return server ? <Connected to={server}>{children}</Connected> : children;
}

function Connected({ to, children }: { to: Server; children: ReactNode }) {
  const db = useSQLiteContext();
  const [account] = useState(
    () =>
      new Account({
        db,
        server: to,
        keys: phoneKeys,
        login: new Login(to, phoneKeys, 'account'),
        guest: new Login(to, phoneKeys, 'guest'),
      }),
  );
  useEffect(() => account.open(), [account]);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void account.refresh();
    });
    return () => subscription.remove();
  }, [account]);
  return <Shared value={account}>{children}</Shared>;
}

const never = () => () => {};
const nothing = () => null;

/** `account` is null while the app has no server: nothing is counted then. `state` is null for a moment at opening. */
export function useAccount(): { account: Account | null; state: AccountState | null } {
  const account = useContext(Shared);
  const state = useSyncExternalStore(account?.subscribe ?? never, account?.get ?? nothing);
  return { account, state };
}
