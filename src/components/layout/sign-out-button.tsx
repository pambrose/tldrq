"use client";

import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";

export function SignOutButton() {
  const router = useRouter();

  const handleSignOut = async () => {
    // Ends only this session, not the user's sessions on other devices
    const { error } = await authClient.signOut();
    if (error) {
      alert("Failed to sign out");
      return;
    }
    router.push("/login");
  };

  return (
    <button
      onClick={handleSignOut}
      title="Sign out"
      className="rounded-lg px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-700 transition-colors"
    >
      Sign out
    </button>
  );
}
