// Behind Railway's proxy, a request's own URL can hold the server's internal address, so
// redirects are built from the site's configured address instead.
export function appUrl(path: string): URL {
  return new URL(path, process.env.BETTER_AUTH_URL || "http://localhost:3000");
}
