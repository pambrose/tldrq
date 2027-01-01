import { NextResponse } from "next/server";
import { errorResponse, withUser } from "@/lib/utils/api";
import { fetchOGMetadata } from "@/lib/utils/metadata";

export async function GET(request: Request) {
  return withUser(async () => {
    const url = new URL(request.url).searchParams.get("url");
    if (!url) return errorResponse("URL is required", 400);

    return NextResponse.json(await fetchOGMetadata(url));
  });
}
