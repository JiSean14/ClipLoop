import { z } from 'zod';

const needed = z.object({
  /** The first three are always there on Supabase. */
  SUPABASE_URL: z.url(),
  SUPABASE_DB_URL: z.string().min(1),
  SUPABASE_SECRET_KEYS: z.string().transform((text, context) => {
    try {
      return z.object({ default: z.string().min(1) }).parse(JSON.parse(text)).default;
    } catch {
      context.addIssue('Not the list of keys that Supabase gives');
      return z.NEVER;
    }
  }),
  /** Made by Supabase when the email hook is switched on: "v1,whsec_…". */
  SEND_CODE_SECRET: z.string().startsWith('v1,whsec_'),
  /** Any long random text. Never change it: used purchases could be claimed again. */
  SCRAMBLE_KEY: z.string().min(32),
  RESEND_KEY: z.string().min(1),
  /** "Clipterval <codes@our-domain>" */
  EMAIL_FROM: z.string().min(1),
  OWNER_EMAIL: z.email(),
  /** Where our web pages are, without a slash at the end. */
  WEB_ORIGIN: z.url(),
});

/** Stops the server at the start, naming only what is missing, never a value. */
export function readSettings(env: Record<string, string>) {
  const read = needed.safeParse(env);
  if (!read.success) {
    throw new Error(
      `Settings missing or wrong: ${read.error.issues.map((issue) => issue.path[0]).join(', ')}`,
    );
  }
  const { data } = read;
  return {
    supabaseUrl: data.SUPABASE_URL,
    databaseUrl: data.SUPABASE_DB_URL,
    secretKey: data.SUPABASE_SECRET_KEYS,
    sendCodeSecret: data.SEND_CODE_SECRET.replace('v1,', ''),
    scrambleKey: data.SCRAMBLE_KEY,
    resendKey: data.RESEND_KEY,
    emailFrom: data.EMAIL_FROM,
    ownerEmail: data.OWNER_EMAIL,
    webOrigin: data.WEB_ORIGIN,
  };
}

export type Settings = ReturnType<typeof readSettings>;
