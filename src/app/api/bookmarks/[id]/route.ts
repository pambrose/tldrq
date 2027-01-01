import { NextResponse } from "next/server";
import { deleteBookmark, updateBookmark } from "@/lib/db/queries";
import { errorResponse, withUser } from "@/lib/utils/api";
import { PRIORITY_LEVELS } from "@/lib/utils/priority";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  return withUser(async (userId) => {
    const { id } = await params;
    const body = await request.json();

    // Only allow updating is_read, collection_id, and priority
    if (body.priority !== undefined && !(PRIORITY_LEVELS as readonly string[]).includes(body.priority)) {
      return errorResponse("Invalid priority value", 400);
    }

    const updates: Parameters<typeof updateBookmark>[2] = {};
    if (typeof body.is_read === "boolean") updates.is_read = body.is_read;
    if (body.collection_id !== undefined) updates.collection_id = body.collection_id || null;
    if (body.priority !== undefined) updates.priority = body.priority;

    if (Object.keys(updates).length === 0) {
      return errorResponse("No valid fields to update", 400);
    }

    const bookmark = await updateBookmark(userId, id, updates);
    return bookmark ? NextResponse.json(bookmark) : errorResponse("Bookmark not found", 404);
  });
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  return withUser(async (userId) => {
    const { id } = await params;
    await deleteBookmark(userId, id);
    return NextResponse.json({ success: true });
  });
}
