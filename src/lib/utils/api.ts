import { NextResponse } from "next/server";
import { CollectionNotFoundError } from "@/lib/db/queries";
import { getCurrentUser } from "@/lib/session";
import { rootCause } from "@/lib/utils/errors";

export function errorResponse(error: string, status: number) {
  return NextResponse.json({ error }, { status });
}

/** Runs an API handler for the signed-in user, turning anything it throws into a JSON error. */
export async function withUser(handler: (userId: string) => Promise<Response>): Promise<Response> {
  try {
    const user = await getCurrentUser();
    if (!user) return errorResponse("Unauthorized", 401);
    return await handler(user.id);
  } catch (err) {
    if (err instanceof CollectionNotFoundError) return errorResponse(err.message, 400);
    console.error("API error:", rootCause(err));
    return errorResponse("Something went wrong", 500);
  }
}
