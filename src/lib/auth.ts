import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { oneTimeToken } from "better-auth/plugins/one-time-token";
import { db } from "@/lib/db/client";
import { ensureDefaultCollections } from "@/lib/db/queries";
import { account, session, user, verification } from "@/lib/db/schema";
import { rootCause } from "@/lib/utils/errors";
import { notifySlackUserLogin } from "@/lib/utils/slack";

const DAY = 60 * 60 * 24;

export const auth = betterAuth({
  baseURL: process.env.BETTER_AUTH_URL,
  secret: process.env.BETTER_AUTH_SECRET,
  database: drizzleAdapter(db, { provider: "pg", schema: { user, session, account, verification } }),
  socialProviders: {
    github: {
      clientId: process.env.GITHUB_CLIENT_ID ?? "",
      clientSecret: process.env.GITHUB_CLIENT_SECRET ?? "",
    },
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID ?? "",
      clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
    },
  },
  // Extended at most once a day while in use, so only 90 days away signs someone out
  session: { expiresIn: 90 * DAY, updateAge: DAY },
  account: { encryptOAuthTokens: true },
  advanced: {
    database: { generateId: "uuid" },
    // Railway sets X-Real-IP. Rate limits count requests per address.
    ipAddress: { ipAddressHeaders: ["x-real-ip"] },
  },
  // Hands a session to the desktop app (src/app/auth/callback-desktop)
  plugins: [oneTimeToken({ disableClientRequest: true, storeToken: "hashed", expiresIn: 3 })],
  // For failures that Better Auth can't tie to a sign-in, which has its own error page
  onAPIError: { errorURL: "/login" },
  logger: {
    log: (level, message, ...args) =>
      console[level === "debug" ? "log" : level](`[Better Auth] ${message}`, ...args.map(rootCause)),
  },
  databaseHooks: {
    session: {
      create: {
        after: async (newSession, ctx) => {
          // Neither of these should stop someone signing in.
          try {
            await ensureDefaultCollections(newSession.userId);
            const signedIn = await ctx?.context.internalAdapter.findUserById(newSession.userId);
            await notifySlackUserLogin({
              email: signedIn?.email,
              name: signedIn?.name,
              provider: ctx?.params?.id,
            });
          } catch (err) {
            console.error("After sign-in:", rootCause(err));
          }
        },
      },
    },
  },
});
