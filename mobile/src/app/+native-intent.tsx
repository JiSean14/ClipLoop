import { RETURN_ADDRESS } from '@/account/login';

/**
 * Coming back from Google's page also reaches the app as a link. The sign-in screen is already open
 * and waiting for it, so nothing should open on top.
 */
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }) {
  if (!path.startsWith(RETURN_ADDRESS)) return path;
  return initial ? '/' : null;
}
