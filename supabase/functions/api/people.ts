import { jwtVerify, type JWTVerifyGetKey } from 'jose';
import { z } from 'zod';

import { Refusal } from './refusal.ts';

export type PersonId = string & z.BRAND<'PersonId'>;
const personId = z.uuid().brand<'PersonId'>();

/** Who a sign-in token belongs to. Whether that person still exists is checked by the database, in the same step. */
export async function personOf(token: string, supabaseUrl: string, keys: JWTVerifyGetKey): Promise<PersonId> {
  try {
    const { payload } = await jwtVerify(token, keys, {
      issuer: `${supabaseUrl}/auth/v1`,
      audience: 'authenticated',
      // Never the shared-secret kind: the older public app key is one of those.
      algorithms: ['ES256', 'RS256'],
      requiredClaims: ['exp', 'sub'],
    });
    return personId.parse(payload.sub);
  } catch {
    throw new Refusal('signed_out');
  }
}

export function tokenIn(request: Request): string {
  const token = request.headers.get('authorization')?.match(/^Bearer (\S+)$/)?.[1];
  if (!token) throw new Refusal('signed_out');
  return token;
}
