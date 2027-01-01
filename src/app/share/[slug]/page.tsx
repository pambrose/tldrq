import { notFound } from "next/navigation";
import { BookmarkCardReadonly } from "@/components/bookmarks/bookmark-card-readonly";
import { getPublicCollection, getSharedView } from "@/lib/db/queries";
import type { Bookmark, SharedView } from "@/types/database";

function buildViewLabel(view: SharedView, collectionName: string | null): string {
  const parts: string[] = [];
  if (collectionName) parts.push(collectionName);
  else if (view.collection_uncategorized) parts.push("Uncategorized");
  if (view.priority) parts.push(view.priority);
  if (view.filter) parts.push(view.filter);
  if (view.search) parts.push(`Search: ${view.search}`);

  return parts.length > 0 ? parts.join(" · ") : "All bookmarks";
}

function SharedBookmarks({
  title,
  kind,
  emptyMessage,
  bookmarks,
}: {
  title: string;
  kind: string;
  emptyMessage: string;
  bookmarks: Bookmark[];
}) {
  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-950">
      <header className="border-b border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-900">
        <div className="mx-auto max-w-4xl px-4 py-4">
          <h1 className="text-lg font-bold text-gray-900 dark:text-gray-100">
            {title}
          </h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            {bookmarks.length} bookmark{bookmarks.length !== 1 ? "s" : ""} &middot; {kind}
          </p>
        </div>
      </header>
      <main className="mx-auto max-w-4xl px-4 py-6">
        {bookmarks.length === 0 ? (
          <div className="rounded-lg border border-dashed border-gray-300 py-12 text-center dark:border-gray-600">
            <p className="text-sm text-gray-500 dark:text-gray-400">{emptyMessage}</p>
          </div>
        ) : (
          <div className="space-y-3">
            {bookmarks.map((bookmark) => (
              <BookmarkCardReadonly key={bookmark.id} bookmark={bookmark} />
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

export default async function SharePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  const shared = await getSharedView(slug);
  if (shared) {
    return (
      <SharedBookmarks
        title={shared.view.title || buildViewLabel(shared.view, shared.collectionName)}
        kind="Shared view"
        emptyMessage="No bookmarks match this view"
        bookmarks={shared.bookmarks}
      />
    );
  }

  // Fall back to the older collection share slug
  const legacy = await getPublicCollection(slug);
  if (!legacy) {
    notFound();
  }

  return (
    <SharedBookmarks
      title={legacy.collection.name}
      kind="Shared collection"
      emptyMessage="No bookmarks in this collection"
      bookmarks={legacy.bookmarks}
    />
  );
}
