import { z } from 'zod';

import { Refusal } from './refusal.ts';

const LARGEST = 64_000;
const MONTH_SECONDS = 31 * 86_400;

export const guestStart = z.object({
  seconds: z.int().min(0).max(MONTH_SECONDS),
  otherSeconds: z.int().min(0).max(MONTH_SECONDS),
  ads: z.int().min(0).max(1000),
});

export const run = z.object({
  id: z.uuid(),
  seconds: z.int().min(1).max(86_400),
  /** Dates before the app existed only come from mistakes, and some are none to the database. */
  startedAt: z.iso.datetime().refine((date) => date >= '2025'),
});
/** Each run is checked by itself, so that a bad one never blocks the others. */
export const usage = z.object({ runs: z.array(z.unknown()).min(1).max(100) });
export const runId = z.object({ id: z.string().max(100) });

export const mergeGuest = z.object({ guestToken: z.string().max(5000) });

const email = z.string().trim().toLowerCase().max(254).pipe(z.email());
export const deletionRequest = z.object({ email });
export const deletionCode = z.object({ email, code: z.string().regex(/^\d{6}$/) });

/** From Supabase, for each sign-in email. */
export const emailToSend = z.object({
  user: z.object({ email }),
  email_data: z.object({ token: z.string().regex(/^\d{6}$/), email_action_type: z.string() }),
});

export async function textOf(request: Request): Promise<string> {
  const text = await request.text();
  if (text.length > LARGEST) throw new Refusal('bad_request');
  return text;
}

export function parse<T>(shape: z.ZodType<T>, text: string): T {
  try {
    return shape.parse(JSON.parse(text));
  } catch {
    throw new Refusal('bad_request');
  }
}
