import { randomUUID } from "node:crypto";
import { load } from "cheerio";
import { enrichAtomBooks } from "./topic-details";
import type { NewBook } from "../db/schema";
import { batchUpsertBooks, createCrawlHistory, updateCrawlHistory } from "./repository";

export function parseAtomFeed(xml: string, forumId: number): NewBook[] {
  const $ = load(xml, { xml: true });
  const feed = $("feed");
  if (feed.children("id").text().trim() !== `tag:rto.feed,2000:/f/${forumId}`) {
    throw new Error("Unexpected RuTracker feed");
  }

  const books = new Map<number, NewBook>();
  for (const entry of feed.children("entry").toArray()) {
    const item = $(entry);
    const href = item.children("link:not([rel])").attr("href");
    const topic = href?.match(/^https:\/\/rutracker\.org\/forum\/viewtopic\.php\?t=(\d+)$/);
    const raw = item.children("title").text().trim();
    const updated = Date.parse(item.children("updated").text());
    if (!topic || !raw || !Number.isFinite(updated)) {
      throw new Error("Invalid RuTracker feed entry");
    }

    const size = raw.match(/\s+\[([\d.,]+ [KMGT]B)\]$/i);
    const title = size ? raw.slice(0, size.index) : raw;
    const authors = title.match(/^(.+?)\s+[-–—]\s+/)?.[1];
    const audio = title.match(/\[([^\[\]]+), (\d{4}), ([^,\]]+), ([^,\]]+)\]$/);
    const externalId = Number(topic[1]);
    books.set(externalId, {
      id: randomUUID(),
      externalId,
      url: topic[0],
      title,
      topicTitle: title,
      category: feed.children("title").text().trim(),
      authorName: authors,
      authors,
      performer: audio?.[1],
      year: audio ? Number(audio[2]) : undefined,
      bitrate: audio?.[3],
      audioCodec: audio?.[4],
      size: size?.[1],
      // The initial post is the only topic activity available in Atom.
      lastCommentDate: new Date(updated).toISOString().slice(0, 16).replace("T", " "),
    });
  }
  if (!books.size) throw new Error("Empty RuTracker feed");
  return Array.from(books.values());
}

export async function importAtomFeed(forumId: number): Promise<void> {
  const historyId = await createCrawlHistory(forumId);
  try {
    const response = await fetch(`https://feed.rutracker.cc/atom/f/${forumId}.atom`, {
      signal: AbortSignal.timeout(20_000),
      redirect: "error",
    });
    if (!response.ok) throw new Error(`RuTracker feed HTTP ${response.status}`);
    const books = parseAtomFeed(await response.text(), forumId);
    // Keep existing books and their richer forum metadata intact.
    await batchUpsertBooks(books);
    await enrichAtomBooks(books, forumId);
    await updateCrawlHistory(historyId, {
      status: "completed",
      pagesCrawled: 1,
      torrentsFound: books.length,
      completedAt: new Date().toISOString(),
    });
  } catch (error) {
    await updateCrawlHistory(historyId, {
      status: "failed",
      completedAt: new Date().toISOString(),
    });
    throw error;
  }
}
