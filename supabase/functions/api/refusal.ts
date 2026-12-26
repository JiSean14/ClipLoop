import postgres from 'postgres';

const { PostgresError } = postgres;

/** The words the app knows. Those of the database rules come from the migrations. */
const STATUS = {
  bad_request: 400,
  signed_out: 401,
  not_found: 404,
  not_a_guest: 409,
  ad_limit: 409,
  subscribed: 409,
  wrong_code: 403,
  too_many_requests: 429,
  server_error: 500,
} as const;

type Word = keyof typeof STATUS;
const isWord = (word: string): word is Word => Object.hasOwn(STATUS, word);

export class Refusal extends Error {
  constructor(readonly word: Word) {
    super(word);
  }
}

/** Every error becomes one of our words. What really happened is only logged, without anything personal. */
export function refusalFor(error: unknown, request: string): { word: Word; status: number } {
  const said = error instanceof Refusal || (error instanceof PostgresError && error.code === 'CL001');
  if (said && isWord(error.message)) return { word: error.message, status: STATUS[error.message] };
  // A database message can hold a person's data, so only its code is logged.
  const reason = error instanceof PostgresError
    ? `database ${error.code}`
    : error instanceof Error
    ? error.name
    : 'unknown';
  console.error(JSON.stringify({ request, reason }));
  return { word: 'server_error', status: STATUS.server_error };
}
