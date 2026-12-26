import { ServiceError } from './refusal.ts';
import type { Settings } from './settings.ts';

/** Supabase gives up on us after 5 seconds. A later email would hold a code that no longer works. */
const EMAIL_WAIT_MS = 4000;

type Mail = { to: string; subject: string; text: string };

export async function sendEmail(mail: Mail, settings: Settings, send: typeof fetch) {
  const answer = await send('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${settings.resendKey}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from: settings.emailFrom, ...mail, to: [mail.to] }),
    signal: AbortSignal.timeout(EMAIL_WAIT_MS),
  });
  await answer.body?.cancel();
  if (!answer.ok) throw new ServiceError('resend', answer.status);
}

export const codeEmail = (to: string, code: string): Mail => ({
  to,
  subject: `${code} is your Clipterval code`,
  text:
    `Your code is ${code}. It works for 10 minutes.\n\nIf you did not ask for it, you can ignore this email. Never give the code to anyone.`,
});

/** Twice, in case the first warning fails. */
export const WARN_AT = [50, 75];
export const warning = (to: string, today: number): Mail => ({
  to,
  subject: `Clipterval sent ${today} sign-in emails today`,
  text:
    `The free email plan stops at 100 a day. After that nobody can sign in by email until midnight UTC. If this is more than you expect, someone may be misusing it.`,
});
