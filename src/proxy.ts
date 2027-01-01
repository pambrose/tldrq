import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { appUrl } from "@/lib/utils/app-url";
import { rootCause } from "@/lib/utils/errors";

const RETRY_AFTER_SECONDS = 30;

const UNAVAILABLE_PAGE = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta http-equiv="refresh" content="${RETRY_AFTER_SECONDS}">
    <title>tldrq.com</title>
  </head>
  <body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#030712;color:#9ca3af;font-family:system-ui,sans-serif;text-align:center;padding:0 1rem">
    <p>tldrq.com is temporarily unavailable. This page will retry automatically.</p>
  </body>
</html>`;

// The database couldn't say who the user is, which is different from them being signed out.
function serviceUnavailable(pathname: string) {
  const retryAfter = { "Retry-After": String(RETRY_AFTER_SECONDS) };

  if (pathname.startsWith("/api/")) {
    return NextResponse.json(
      { error: "Service temporarily unavailable" },
      { status: 503, headers: retryAfter }
    );
  }

  return new NextResponse(UNAVAILABLE_PAGE, {
    status: 503,
    headers: { ...retryAfter, "Content-Type": "text/html; charset=utf-8" },
  });
}

function isPublicRoute(pathname: string) {
  return (
    pathname === "/login" ||
    pathname === "/api/health" ||
    pathname.startsWith("/api/auth/") ||
    pathname.startsWith("/auth/") ||
    pathname.startsWith("/share/")
  );
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (isPublicRoute(pathname)) return NextResponse.next();

  let result;
  try {
    result = await auth.api.getSession({ headers: request.headers, returnHeaders: true });
  } catch (err) {
    console.error("Session check failed:", rootCause(err));
    return serviceUnavailable(pathname);
  }

  const response = result.response ? NextResponse.next() : NextResponse.redirect(appUrl("/login"));
  // Checking a session can extend it. Pages can't set cookies, so pass the new one on here.
  for (const cookie of result.headers.getSetCookie()) {
    response.headers.append("Set-Cookie", cookie);
  }
  return response;
}

export const config = {
  matcher: [
    /*
     * Match all request paths except:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - public folder assets
     */
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
