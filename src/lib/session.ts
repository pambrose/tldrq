import { cache } from "react";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";

/** The signed-in user, or null. Throws if the database can't be reached. Runs once per request. */
export const getCurrentUser = cache(async () => {
  const session = await auth.api.getSession({ headers: await headers() });
  return session?.user ?? null;
});
