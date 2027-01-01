import { NextResponse } from "next/server";
import { createBookmark, findOrCreateCollection, hasBookmark, listBookmarks } from "@/lib/db/queries";
import { errorResponse, withUser } from "@/lib/utils/api";
import { fetchOGMetadata, isYouTubeUrl, isTwitterUrl, isVimeoUrl, isTikTokUrl, isGitHubUrl, isGitLabUrl } from "@/lib/utils/metadata";
import { PRIORITY_LEVELS } from "@/lib/utils/priority";
import type { Priority } from "@/lib/utils/priority";

export async function GET(request: Request) {
  return withUser(async (userId) => {
    const { searchParams } = new URL(request.url);
    const isRead = searchParams.get("is_read");

    return NextResponse.json(
      await listBookmarks(userId, {
        collection: searchParams.get("collection_id"),
        filter: isRead === "true" ? "read" : isRead === "false" ? "unread" : null,
        priority: searchParams.get("priority"),
      })
    );
  });
}

export async function POST(request: Request) {
  return withUser(async (userId) => {
    const { url, collection_id, priority } = await request.json();
    const safePriority: Priority = (PRIORITY_LEVELS as readonly string[]).includes(priority) ? priority : "normal";

    if (!url) return errorResponse("URL is required", 400);

    try {
      const parsed = new URL(url);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        return errorResponse("URL must start with http:// or https://", 400);
      }
    } catch {
      return errorResponse("Invalid URL format", 400);
    }

    if (await hasBookmark(userId, url)) {
      return errorResponse("This URL has already been bookmarked", 409);
    }

    // Fetch OG metadata server-side
    const metadata = await fetchOGMetadata(url);

    // Auto-assign URLs to collections based on site (defaults to "Articles")
    const autoCollection =
      (isYouTubeUrl(url) || isVimeoUrl(url) || isTikTokUrl(url)) ? "Videos" :
      isTwitterUrl(url) ? "Tweets" :
      (isGitHubUrl(url) || isGitLabUrl(url)) ? "Repos" : "Articles";

    const bookmark = await createBookmark(userId, {
      url,
      collection_id: collection_id || (await findOrCreateCollection(userId, autoCollection)),
      priority: safePriority,
      title: metadata.title,
      description: metadata.description,
      image_url: metadata.image_url,
      site_name: metadata.site_name,
      repo_stars: metadata.repo_stars ?? null,
      repo_forks: metadata.repo_forks ?? null,
      repo_language: metadata.repo_language ?? null,
    });

    return NextResponse.json(bookmark, { status: 201 });
  });
}
