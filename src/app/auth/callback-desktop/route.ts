import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { appUrl } from "@/lib/utils/app-url";
import { parseLoopbackPort } from "@/lib/utils/redirects";

// The last step of desktop sign-in in the system browser, which is now signed in. Sends the
// desktop app a single-use token that /auth/desktop exchanges for the session.
export async function GET(request: Request) {
  const port = parseLoopbackPort(new URL(request.url).searchParams.get("port"));
  if (port === null) return NextResponse.redirect(appUrl("/login?error=auth"));

  try {
    const { token } = await auth.api.generateOneTimeToken({ headers: await headers() });
    // Installed copies of the desktop app expect both of these names, and need both to have
    // a value. Only access_token is used.
    const params = new URLSearchParams({ access_token: token, refresh_token: "unused" });
    return NextResponse.redirect(`http://127.0.0.1:${port}/auth/callback?${params}`);
  } catch {
    return NextResponse.redirect(appUrl("/login?error=auth"));
  }
}
