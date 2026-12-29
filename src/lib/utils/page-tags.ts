import { Tokenizer } from "htmlparser2";

/**
 * How much of a page to read. Tags usually sit in the first few KB, but some sites put them
 * after inline scripts (about 860 KB in on YouTube), so this leaves plenty of room.
 */
const MAX_PAGE_BYTES = 5 * 1024 * 1024;

/** How long to spend reading a page, once it has started arriving */
const MAX_PAGE_MS = 5000;

/** `<meta>` tags to collect, by their `property` or `name` */
const META_KEYS = [
  "og:title",
  "og:description",
  "og:image",
  "og:site_name",
  "description",
] as const;

type MetaKey = (typeof META_KEYS)[number];

export type PageTags = Partial<Record<MetaKey | "title", string>>;

/** Read a response body as text, stopping the download at MAX_PAGE_BYTES or MAX_PAGE_MS */
export async function readPage(response: Response): Promise<string> {
  if (!response.body) return "";

  const reader = response.body.getReader();
  const stop = () => reader.cancel().catch(() => {});
  // Canceling makes a waiting read() report done, so a slow page still gives what has arrived
  const timeout = setTimeout(stop, MAX_PAGE_MS);

  const decoder = new TextDecoder();
  let html = "";
  let bytes = 0;
  try {
    while (bytes < MAX_PAGE_BYTES) {
      const { done, value } = await reader.read();
      if (done) break;
      html += decoder.decode(value, { stream: true });
      bytes += value.length;
    }
  } finally {
    clearTimeout(timeout);
    stop();
  }
  return html + decoder.decode();
}

/** Trim, and drop NUL characters, which Postgres can't store in a text column */
function clean(text: string | undefined): string | undefined {
  return text?.replaceAll("\0", "").trim();
}

/**
 * Collect a page's `<title>` and the metadata tags in META_KEYS, using the first non-empty
 * value of each.
 *
 * Pages are untrusted, so this scans the tags in one pass and never builds a document tree: the
 * cost of a tree can grow much faster than the page does. htmlparser2's Parser tracks open tags,
 * which has a similar cost, so this uses the Tokenizer beneath it.
 */
export function readPageTags(html: string): PageTags {
  const tags: PageTags = {};
  let title: string | null = null; // text so far, while inside <title>
  let meta: Record<string, string> | null = null; // attributes so far, while inside <meta ...>
  let attribute = "";
  let value = "";

  function endTag() {
    if (!meta) return;
    for (const key of META_KEYS) {
      const attributeName = key.startsWith("og:") ? "property" : "name";
      if (meta[attributeName] === key) tags[key] ||= clean(meta.content);
    }
    meta = null;
    if (tags["og:title"] && tags["og:description"] && tags["og:image"] && tags["og:site_name"]) {
      tokenizer.pause(); // nothing left to look for
    }
  }

  const ignore = () => {};
  const tokenizer = new Tokenizer({}, {
    onopentagname(start, end) {
      const name = html.slice(start, end).toLowerCase();
      if (name === "meta") meta = {};
      else if (name === "title") title = "";
    },
    onattribname(start, end) {
      attribute = html.slice(start, end).toLowerCase();
      value = "";
    },
    onattribdata(start, end) {
      if (meta) value += html.slice(start, end);
    },
    onattribentity(codePoint) {
      if (meta) value += String.fromCodePoint(codePoint);
    },
    onattribend() {
      if (meta && (attribute === "property" || attribute === "name" || attribute === "content")) {
        meta[attribute] ??= value;
      }
    },
    onopentagend: endTag,
    onselfclosingtag: endTag,
    ontext(start, end) {
      if (title !== null) title += html.slice(start, end);
    },
    ontextentity(codePoint) {
      if (title !== null) title += String.fromCodePoint(codePoint);
    },
    onclosetag(start, end) {
      if (title !== null && html.slice(start, end).toLowerCase() === "title") {
        tags.title ||= clean(title);
        title = null;
      }
    },
    oncomment: ignore,
    oncdata: ignore,
    ondeclaration: ignore,
    onprocessinginstruction: ignore,
    onend: ignore,
  });

  tokenizer.write(html);
  return tags;
}
