import { errors, jwtVerify, type JWTVerifyGetKey } from 'jose';
import { z } from 'zod';

import { Refusal } from './refusal.ts';

export type PersonId = string & z.BRAND<'PersonId'>;
const personId = z.uuid().brand<'PersonId'>();

/** Proof that the token itself is no good. Anything else, such as keys that cannot be fetched, is our trouble. */
const BAD_TOKEN = [
  errors.JWTExpired,
  errors.JWTClaimValidationFailed,
  errors.JWTInvalid,
  errors.JWSInvalid,
  errors.JWSSignatureVerificationFailed,
  errors.JOSEAlgNotAllowed,
  errors.JWKSNoMatchingKey,
  z.ZodError,
];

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
  } catch (error) {
    if (BAD_TOKEN.some((kind) => error instanceof kind)) throw new Refusal('signed_out', { cause: error });
    throw error;
  }
}

/** The guest that joins an account. "Signed out" would be about the account, so a guest has its own answers. */
export async function guestOf(...[token, supabaseUrl, keys]: Parameters<typeof personOf>): Promise<PersonId> {
  try {
    return await personOf(token, supabaseUrl, keys);
  } catch (error) {
    if (!(error instanceof Refusal)) throw error;
    throw new Refusal(error.cause instanceof errors.JWTExpired ? 'guest_token_expired' : 'not_a_guest');
  }
}

export function tokenIn(request: Request): string {
  const token = request.headers.get('authorization')?.match(/^Bearer (\S+)$/)?.[1];
  if (!token) throw new Refusal('signed_out');
  return token;
}
