import axios from "axios";
import { load, type CheerioAPI } from "cheerio";
import { setTimeout as delay } from "node:timers/promises";
import { decodeStoredHtml } from "./parser-service";
import type { FetchResult } from "./types";

// Each local SSH forward in docker-compose.yml targets HTTPS on the named host.
const mirrors = [
  ["rutr.life", 8443],
  ["rutracker.org", 8444],
  ["rutracker.net", 8445],
  ["rutracker.cc", 8446],
  ["rutracker.nl", 8447],
  ["r.iss.one", 8448],
] as const;

export async function fetchFromMirrors<T>(
  path: string,
  read: ($: CheerioAPI, page: FetchResult) => T,
  unavailable = new Set<string>(),
): Promise<T | undefined> {
  const url = new URL(path, "https://rutracker.org");
  const topicId = url.searchParams.get("t");

  for (const [host, port] of mirrors) {
    if (unavailable.has(host)) continue;
    const origin = process.env.CRAWLER_GATEWAY_HOST ? `https://${host}:${port}` : `https://${host}`;
    try {
      const response = await axios.get<Buffer>(origin + url.pathname + url.search, {
        headers: { Host: host },
        responseType: "arraybuffer",
        maxRedirects: 0,
        maxContentLength: 2_000_000,
        signal: AbortSignal.timeout(12_000),
        proxy: false,
      });
      const html = response.data.toString("latin1");
      const $ = load(decodeStoredHtml(html, "crawler-raw"));
      if (topicId) {
        const link = $("#topic-title").attr("href");
        if (!link || new URL(link, url).searchParams.get("t") !== topicId) {
          throw new Error("Unexpected topic");
        }
      } else if (!$('tr.hl-tr a.torTopic[href*="viewtopic.php"]').length) {
        throw new Error("Missing forum topics");
      }

      return read($, {
        url: url.href,
        html,
        status: response.status,
        contentType: response.headers["content-type"],
        encoding: "raw-latin1",
      });
    } catch (error) {
      if (axios.isAxiosError(error)) {
        const status = error.response?.status;
        if (!status || status === 403 || status === 429 || status >= 500) unavailable.add(host);
      }
      console.warn(`${host}${url.pathname}${url.search}:`, error instanceof Error ? error.message : String(error));
    }
  }
}

export interface FetchOptions {
  retryAttempts?: number;
  retryDelayMs?: number;
}

export async function fetchUrl(
  url: string,
  { retryAttempts = 3, retryDelayMs = 1000 }: FetchOptions = {},
): Promise<FetchResult> {
  for (let attempt = 0; attempt <= retryAttempts; attempt++) {
    if (attempt) await delay(retryDelayMs);
    const page = await fetchFromMirrors(url, (_, result) => result);
    if (page) return page;
  }
  return { url, html: "", status: 0, error: "No mirror returned a valid page" };
}
