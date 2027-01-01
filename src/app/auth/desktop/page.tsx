"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { authClient } from "@/lib/auth-client";

// The desktop app opens this page with the single-use token from /auth/callback-desktop.
function DesktopAuthContent() {
  const searchParams = useSearchParams();
  const [status, setStatus] = useState("Signing in...");
  const started = useRef(false);

  useEffect(() => {
    const token = searchParams.get("access_token");
    // The token works once, so don't use it again if the effect reruns.
    if (!token || started.current || !navigator.userAgent.includes("Electron")) return;
    started.current = true;

    authClient.oneTimeToken.verify({ token }).then(({ error }) => {
      if (error) setStatus("Sign-in failed. Please try again.");
      // A full load rather than a client navigation, so the page is fetched with the new cookie
      else window.location.replace("/");
    });
  }, [searchParams]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-950 text-gray-300">
      <p>{status}</p>
    </div>
  );
}

export default function DesktopAuthPage() {
  return (
    <Suspense>
      <DesktopAuthContent />
    </Suspense>
  );
}
