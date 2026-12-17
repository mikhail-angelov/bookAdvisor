import { fetchFromMirrors } from "./fetcher";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { setTimeout as delay } from "node:timers/promises";
import { book, getAppDbAsync } from "../db/index";
import type { NewBook } from "../db/schema";
import { RutrackerDetailsParser } from "./parsers";
import { createFreshTorrentDetailCrawlRecords, markCrawlRecordFailed, updateCrawlRecord } from "./repository";
import { CrawlStatus } from "./types";

function fetchDetails(id: number, forumId: number, unavailable: Set<string>) {
  return fetchFromMirrors(`/forum/viewtopic.php?t=${id}`, ($) => {
    if (!$(`a[href$="viewforum.php?f=${forumId}"]`).length) {
      throw new Error("Unexpected forum");
    }
    const details = new RutrackerDetailsParser().parse($, String(id));
    if (!details.description || details.description === ":") throw new Error("Missing description");
    return details;
  }, unavailable);
}

export async function enrichAtomBooks(entries: NewBook[], forumId: number): Promise<void> {
  const db = await getAppDbAsync();
  const missing = await db.select({ url: book.url, id: book.externalId }).from(book)
    .where(and(inArray(book.url, entries.map(entry => entry.url)), isNull(book.description)));
  const unavailable = new Set<string>();

  for (const { url, id } of missing) {
    if (!id) continue;
    const [recordId] = await createFreshTorrentDetailCrawlRecords([url]);
    const details = await fetchDetails(id, forumId, unavailable);
    if (!details) {
      await markCrawlRecordFailed(recordId, "No mirror returned valid details");
      continue;
    }

    // Keep the canonical URL, title and author from Atom. Never ingest links to arbitrary pages.
    await db.update(book).set({
      description: details.description,
      imageUrl: details.imageUrl?.startsWith("https://") ? details.imageUrl : undefined,
      genre: details.genre || undefined,
      series: details.series || undefined,
      bookNumber: details.bookNumber || undefined,
      editionType: details.editionType || undefined,
      duration: details.duration || undefined,
      updatedAt: new Date().toISOString(),
    }).where(eq(book.url, url));
    await updateCrawlRecord(recordId, { status: CrawlStatus.COMPLETED });
    await delay(800);
  }
}
