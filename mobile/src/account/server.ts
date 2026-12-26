/** Our server's address and public key. Both ship inside the app. Without them, minutes are not counted. */
export type Server = { url: string; key: string };

export function serverFrom(url: string | undefined, key: string | undefined): Server | null {
  return url && key ? { url, key } : null;
}

/** Written out in full, because Expo puts the values in while building. */
export const server = serverFrom(process.env.EXPO_PUBLIC_SUPABASE_URL, process.env.EXPO_PUBLIC_SUPABASE_KEY);

const WORDS = [
  'signed_out',
  'too_many_requests',
  'server_error',
  'not_a_guest',
  'guest_token_expired',
  'wrong_code',
  /** Ours: no answer at all. */
  'offline',
] as const;
export type Word = (typeof WORDS)[number];

/** Something the app knows how to answer. */
export class Trouble extends Error {
  constructor(readonly word: Word) {
    super(word);
    this.name = 'Trouble';
  }
}
export const wordOf = (error: unknown): Word => (error instanceof Trouble ? error.word : 'server_error');

const WAIT_MS = 15_000;

/**
 * The phone's own `fetch` can wait for ever, also halfway through an answer. So the whole answer is
 * read here, in time, and only the parts that are used are passed on.
 */
export async function fetchInTime(address: RequestInfo | URL, options?: RequestInit): Promise<Response> {
  const stop = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new TypeError('No answer in time'));
      stop.abort();
    }, WAIT_MS);
  });
  const whole = async () => {
    const answer = await fetch(address, { ...options, signal: stop.signal });
    const { ok, status, headers } = answer;
    const text = await answer.text();
    return { ok, status, headers, text: async () => text, json: async () => JSON.parse(text) as unknown } as Response;
  };
  try {
    return await Promise.race([whole(), late]);
  } finally {
    clearTimeout(timer);
  }
}

type Request = { method?: 'GET' | 'POST' | 'DELETE'; body?: object; token?: string };

export async function ask(to: Server, path: string, { method = 'GET', body, token }: Request = {}): Promise<unknown> {
  const answer = await fetchInTime(`${to.url}/functions/v1/api${path}`, {
    method,
    headers: {
      apikey: to.key,
      ...(token !== undefined && { Authorization: `Bearer ${token}` }),
      ...(body && { 'Content-Type': 'application/json' }),
    },
    body: body && JSON.stringify(body),
  }).catch(() => {
    throw new Trouble('offline');
  });
  const said = (await answer.json().catch(() => null)) as { error?: unknown } | null;
  if (answer.ok) return said;
  throw new Trouble(WORDS.find((word) => word === said?.error) ?? 'server_error');
}
