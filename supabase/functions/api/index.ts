import { createRemoteJWKSet } from 'jose';
import postgres from 'postgres';

import { createApi } from './api.ts';
import { readSettings } from './settings.ts';

const settings = readSettings(Deno.env.toObject());

/** Supabase's own: keeps the server up until the work is done, after the answer went out. */
declare const EdgeRuntime: { waitUntil(work: Promise<unknown>): void };

Deno.serve(
  createApi({
    ...settings,
    // Without prepared statements it works with and without a connection pooler in between.
    db: postgres(settings.databaseUrl, { prepare: false, max: 3, idle_timeout: 20 }),
    keys: createRemoteJWKSet(new URL(`${settings.supabaseUrl}/auth/v1/.well-known/jwks.json`)),
    send: fetch,
    finishLater: (work) => EdgeRuntime.waitUntil(work),
  }),
);
