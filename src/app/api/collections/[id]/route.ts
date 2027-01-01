import { NextResponse } from "next/server";
import { deleteCollection, updateCollection } from "@/lib/db/queries";
import { errorResponse, withUser } from "@/lib/utils/api";
import { generateShareSlug } from "@/lib/utils/slug";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  return withUser(async (userId) => {
    const { id } = await params;
    const body = await request.json();

    const updates: Parameters<typeof updateCollection>[2] = {};
    if (typeof body.name === "string") updates.name = body.name.trim();
    if (typeof body.is_public === "boolean") {
      updates.is_public = body.is_public;
      // Generate slug when making public, clear when making private
      updates.share_slug = body.is_public ? generateShareSlug() : null;
    }

    if (Object.keys(updates).length === 0) {
      return errorResponse("No valid fields to update", 400);
    }

    const collection = await updateCollection(userId, id, updates);
    return collection ? NextResponse.json(collection) : errorResponse("Collection not found", 404);
  });
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  return withUser(async (userId) => {
    const { id } = await params;
    await deleteCollection(userId, id);
    return NextResponse.json({ success: true });
  });
}
