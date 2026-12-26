import type { Settings } from './settings.ts';

type Mail = { to: string; subject: string; text: string };

export async function sendEmail(mail: Mail, settings: Settings, send: typeof fetch) {
  const answer = await send('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${settings.resendKey}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from: settings.emailFrom, ...mail, to: [mail.to] }),
    signal: AbortSignal.timeout(8000),
  });
  await answer.body?.cancel();
  if (!answer.ok) throw new Error('The email was not accepted');
}

export const codeEmail = (to: string, code: string): Mail => ({
  to,
  subject: `${code} is your Clipterval code`,
  text:
    `Your code is ${code}. It works for 10 minutes.\n\nIf you did not ask for it, you can ignore this email. Never give the code to anyone.`,
});

export const WARN_AT = 50;
export const warning = (to: string): Mail => ({
  to,
  subject: `Clipterval sent ${WARN_AT} sign-in emails today`,
  text:
    `The free email plan stops at 100 a day. After that nobody can sign in by email until midnight UTC. If this is more than you expect, someone may be misusing it.`,
});
