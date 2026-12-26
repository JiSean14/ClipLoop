import {
  GoTrueClient,
  isAuthRetryableFetchError,
  type AuthError,
  type User,
} from '@supabase/auth-js';

import './crypto';
import type { Keys, Person } from './keys';
import { fetchInTime, Trouble, type Server } from './server';

/** Where Google sends the person back to. The server allows no other address. */
export const RETURN_ADDRESS = 'clipterval://sign-in';

/** Opens the page and gives the address it came back with, or null when the person closed it. */
export type OpenPage = (url: string, back: string) => Promise<string | null>;

function troubleFrom(error: AuthError): Trouble {
  if (isAuthRetryableFetchError(error)) return new Trouble(error.status ? 'server_error' : 'offline');
  if (error.status === 429) return new Trouble('too_many_requests');
  return new Trouble('server_error');
}

/** One sign-in, kept in secure storage. The account and the guest each have their own. */
export class Login {
  private readonly client: GoTrueClient;
  /** The same sign-in, but with the one-time proof that a page in the browser needs. */
  private readonly forPages: GoTrueClient;

  /** Told at the first failure, because the library itself keeps trying for half a minute. */
  private onFailure: (trouble: Trouble) => void = () => {};

  constructor(
    private readonly server: Server,
    private readonly keys: Keys,
    private readonly name: string,
  ) {
    const client = (flowType: 'implicit' | 'pkce') =>
      new GoTrueClient({
        url: `${server.url}/auth/v1`,
        headers: { apikey: server.key },
        storageKey: name,
        storage: {
          getItem: keys.get,
          setItem: (key, value) => keys.set(key, withoutGoogleTokens(value)),
          removeItem: keys.remove,
        },
        // Renewed when next needed, so a phone in a pocket stays quiet.
        autoRefreshToken: false,
        detectSessionInUrl: false,
        flowType,
        fetch: this.fetch,
      });
    this.client = client('implicit');
    this.forPages = client('pkce');
  }

  /**
   * When a renewal fails, the library drops the sign-in for almost every reason, also "too busy".
   * So it only hears about a clear "no". Anything else looks like no internet to it.
   */
  private readonly fetch = async (address: RequestInfo | URL, options?: RequestInit) => {
    try {
      const answer = await fetchInTime(address, options);
      const renewing = String(address).includes('grant_type=refresh_token');
      if (answer.ok || !renewing || (await isClearNo(answer))) return answer;
      throw new Trouble(answer.status === 429 ? 'too_many_requests' : 'server_error');
    } catch (error) {
      this.onFailure(error instanceof Trouble ? error : new Trouble('offline'));
      throw error;
    }
  };

  private orFailure<T>(work: Promise<T>): Promise<T> {
    const failure = new Promise<never>((_, reject) => {
      this.onFailure = reject;
    });
    return Promise.race([work, failure]);
  }

  async sendCode(email: string) {
    const { error } = await this.client.signInWithOtp({ email });
    if (error) throw troubleFrom(error);
  }

  async checkCode(email: string, code: string): Promise<Person> {
    const { data, error } = await this.client.verifyOtp({ email, token: code, type: 'email' });
    if (error && (error.status === 403 || error.status === 400)) throw new Trouble('wrong_code');
    if (error) throw troubleFrom(error);
    return personFrom(data.user);
  }

  /** Null when the person closed the page or said no there. */
  async withGoogle(open: OpenPage): Promise<Person | null> {
    const started = await this.forPages.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: RETURN_ADDRESS, skipBrowserRedirect: true },
    });
    if (started.error) throw troubleFrom(started.error);
    const back = await open(started.data.url, RETURN_ADDRESS);
    if (back === null) return null;
    // Only the code is used. Tokens in the address are ignored: anyone could send such a link.
    if (/[?&]error=access_denied/.test(back)) return null;
    const code = /[?&]code=([^&#]+)/.exec(back)?.[1];
    if (code === undefined) throw new Trouble('server_error');
    const { data, error } = await this.forPages.exchangeCodeForSession(decodeURIComponent(code));
    if (error) throw troubleFrom(error);
    return personFrom(data.user);
  }

  async asGuest() {
    const { error } = await this.client.signInAnonymously();
    if (error) throw troubleFrom(error);
  }

  exists = async () => (await this.keys.get(this.name)) !== null;

  /** For one request. Renews the sign-in when it is too old, which can end it. */
  async token(): Promise<string> {
    const { data, error } = await this.orFailure(this.client.getSession());
    if (data.session) return data.session.access_token;
    // Only a clear "no" removes the sign-in. Without internet the person stays signed in.
    if (error && (await this.exists())) throw troubleFrom(error);
    throw new Trouble('signed_out');
  }

  /** Says `signed_out` only after a clear "no". */
  async renew() {
    const { error } = await this.orFailure(this.client.refreshSession());
    if (error) throw isAuthRetryableFetchError(error) ? troubleFrom(error) : new Trouble('signed_out');
  }

  /** Never waits for the internet. The server is told if it can be reached, so the sign-in ends there too. */
  async leave() {
    const kept = await this.keys.get(this.name);
    await this.keys.remove(this.name);
    if (kept === null) return;
    const access_token = /"access_token":"([^"]+)"/.exec(kept)?.[1];
    void fetchInTime(`${this.server.url}/auth/v1/logout?scope=local`, {
      method: 'POST',
      headers: { apikey: this.server.key, Authorization: `Bearer ${access_token}` },
    }).catch(() => {});
  }
}

const CLEAR_NO = [
  'refresh_token_not_found',
  'refresh_token_already_used',
  'session_not_found',
  'session_expired',
  'user_not_found',
  'user_banned',
];

async function isClearNo(answer: Response) {
  const said = (await answer.json().catch(() => null)) as { error_code?: unknown } | null;
  return CLEAR_NO.some((code) => code === said?.error_code);
}

function personFrom(user: User | null): Person {
  if (!user) throw new Trouble('server_error');
  return { id: user.id, email: user.email || null };
}

/** Google also gives keys to its own services. Nothing here uses them, so they are not kept. */
function withoutGoogleTokens(value: string) {
  if (!value.includes('provider_token')) return value;
  const { provider_token, provider_refresh_token, ...rest } = JSON.parse(value) as Record<string, unknown>;
  return JSON.stringify(rest);
}
