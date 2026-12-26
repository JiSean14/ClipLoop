import { createRemoteJWKSet } from 'jose';
import postgres from 'postgres';

import { createApi } from './api.ts';
import { readSettings } from './settings.ts';

const settings = readSettings(Deno.env.toObject());

Deno.serve(
  createApi({
    ...settings,
    // Supabase puts a connection pooler in between, which cannot keep prepared statements.
    db: postgres(settings.databaseUrl, { prepare: false, max: 3 }),
    keys: createRemoteJWKSet(new URL(`${settings.supabaseUrl}/auth/v1/.well-known/jwks.json`)),
    send: fetch,
  }),
);
