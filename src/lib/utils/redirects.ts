// Accepts only a plain port number, because the value goes into the desktop app's callback URL.
export function parseLoopbackPort(value: string | null): number | null {
  if (!value || !/^\d{1,5}$/.test(value)) return null;
  const port = Number(value);
  return port >= 1 && port <= 65535 ? port : null;
}
