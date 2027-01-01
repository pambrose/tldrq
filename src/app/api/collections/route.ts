import { NextResponse } from "next/server";
import { createCollection, listCollections } from "@/lib/db/queries";
import { errorResponse, withUser } from "@/lib/utils/api";

export async function GET() {
  return withUser(async (userId) => NextResponse.json(await listCollections(userId)));
}

export async function POST(request: Request) {
  return withUser(async (userId) => {
    const { name } = await request.json();
    if (typeof name !== "string" || !name.trim()) return errorResponse("Name is required", 400);

    return NextResponse.json(await createCollection(userId, name.trim()), { status: 201 });
  });
}
