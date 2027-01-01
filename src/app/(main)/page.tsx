import { redirect } from "next/navigation";
import { listBookmarks, listCollections } from "@/lib/db/queries";
import { getCurrentUser } from "@/lib/session";
import { UrlInput } from "@/components/bookmarks/url-input";
import { CollectionTabs } from "@/components/collections/collection-tabs";
import { FilterTabs } from "@/components/bookmarks/filter-tabs";
import { BookmarkList } from "@/components/bookmarks/bookmark-list";
import { CollectionMenu } from "@/components/collections/collection-menu";
import { RefreshButton } from "@/components/bookmarks/refresh-button";
import { ExportButton } from "@/components/bookmarks/export-button";
import { ImportButton } from "@/components/bookmarks/import-button";
import { DeleteAllButton } from "@/components/bookmarks/delete-all-button";
import { ShareButton } from "@/components/share-button";
import { RefreshProvider } from "@/components/bookmarks/refresh-context";
import { BookmarkListWrapper } from "@/components/bookmarks/bookmark-list-wrapper";
import { SearchInput } from "@/components/bookmarks/search-input";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ collection?: string; filter?: string; priority?: string; sort?: string; search?: string }>;
}) {
  const { collection, filter, priority, sort, search } = await searchParams;
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  const [collections, bookmarks] = await Promise.all([
    listCollections(user.id),
    listBookmarks(user.id, { collection, filter, priority, sort, search }),
  ]);

  // Find the active collection for the menu
  const activeCollection = collection && collection !== "uncategorized"
    ? collections.find((c) => c.id === collection)
    : null;

  return (
    <div className="space-y-6">
      {/* URL Input */}
      <UrlInput collections={collections} />

      {/* Collapsible filters */}
      <details open={!!(collection || filter || priority || sort || search)} className="group">
        <summary className="flex cursor-pointer list-none items-center gap-1 text-xs font-medium uppercase text-gray-500 dark:text-gray-400 select-none">
          <svg className="h-4 w-4 transition-transform group-open:rotate-90" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
          </svg>
          Filters{(collection || filter || priority || sort || search) ? " (active)" : ""}
        </summary>
        <div className="mt-3 space-y-4">
          <SearchInput />
          <div className="flex items-center gap-2">
            <div className="flex-1">
              <CollectionTabs collections={collections} />
            </div>
            {activeCollection && <CollectionMenu collection={activeCollection} />}
          </div>
          <FilterTabs />
        </div>
      </details>

      {/* Count + refresh */}
      <RefreshProvider>
        <div className="flex items-center justify-between">
          <span className="text-xs text-gray-500 dark:text-gray-400">
            {bookmarks.length} bookmark{bookmarks.length !== 1 ? "s" : ""}
          </span>
          <div className="flex items-center gap-1">
            <DeleteAllButton ids={bookmarks.map((b) => b.id)} />
            <ImportButton collections={collections} />
            <ExportButton urls={bookmarks.map((b) => b.url)} />
            <ShareButton />
            <RefreshButton />
          </div>
        </div>

        {/* Bookmark list */}
        <BookmarkListWrapper>
          <BookmarkList bookmarks={bookmarks} collections={collections} />
        </BookmarkListWrapper>
      </RefreshProvider>
    </div>
  );
}
