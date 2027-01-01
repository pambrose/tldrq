// Accepts only a plain port number, because the value goes into the desktop app's callback URL.
export function parseLoopbackPort(value: string | null): number | null {
  if (!value || !/^\d{1,5}$/.test(value)) return null;
  const port = Number(value);
  return port >= 1 && port <= 65535 ? port : null;
}

// Resolves a path from the query string against our origin. Anything that isn't a path on
// this site becomes the home page.
export function resolveNextUrl(next: string | null, origin: string): string {
  const home = `${origin}/`;
  if (!next?.startsWith("/")) return home;
  try {
    const url = new URL(next, origin);
    return url.origin === origin ? url.href : home;
  } catch {
    return home;
  }
}
