// A failed query's message includes the values it was given, such as session tokens. Log the
// underlying database error instead, which doesn't.
export function rootCause(err: unknown): unknown {
  let current = err;
  while (current instanceof Error && current.cause) current = current.cause;
  return current;
}
