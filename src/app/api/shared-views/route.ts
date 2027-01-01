import { NextResponse } from "next/server";
import { createSharedView } from "@/lib/db/queries";
import { withUser } from "@/lib/utils/api";
import { generateShareSlug } from "@/lib/utils/slug";

export async function POST(request: Request) {
  return withUser(async (userId) => {
    const body = await request.json();

    // Always create a new shared view (title makes each share unique)
    const slug = generateShareSlug();
    await createSharedView(userId, {
      slug,
      collection_id: body.collection_id || null,
      collection_uncategorized: !!body.collection_uncategorized,
      filter: body.filter || null,
      priority: body.priority || null,
      sort: body.sort || null,
      search: body.search || null,
      title: body.title || null,
    });

    return NextResponse.json({ slug, url: `/share/${slug}` }, { status: 201 });
  });
}
