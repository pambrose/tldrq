"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { parseLoopbackPort } from "@/lib/utils/redirects";

function LoginDesktopContent() {
  const searchParams = useSearchParams();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const provider = searchParams.get("provider");
    const port = parseLoopbackPort(searchParams.get("port"));
    if ((provider === "google" || provider === "github") && port) {
      authClient.signIn
        .social({
          provider,
          callbackURL: `/auth/callback-desktop?port=${port}`,
          errorCallbackURL: "/login?error=auth",
        })
        .then(({ error }) => setFailed(!!error));
    }
  }, [searchParams]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-950 text-gray-300">
      <p>{failed ? "Sign-in couldn’t start. Please try again from the app." : "Redirecting to sign in..."}</p>
    </div>
  );
}

export default function LoginDesktopPage() {
  return (
    <Suspense>
      <LoginDesktopContent />
    </Suspense>
  );
}
