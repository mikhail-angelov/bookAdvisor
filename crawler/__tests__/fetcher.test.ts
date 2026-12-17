import axios from "axios";
import * as iconv from "iconv-lite";
import { fetchUrl } from "../fetcher";

const url = "https://rutracker.org/forum/viewtopic.php?t=123";
const topic = '<a id="topic-title" href="viewtopic.php?t=123">Книга</a>';

function response(html: string) {
  return { data: iconv.encode(html, "windows-1251"), status: 200, headers: {} };
}

describe("fetchUrl", () => {
  const gateway = process.env.CRAWLER_GATEWAY_HOST;
  afterEach(() => {
    jest.restoreAllMocks();
    if (gateway === undefined) delete process.env.CRAWLER_GATEWAY_HOST;
    else process.env.CRAWLER_GATEWAY_HOST = gateway;
  });

  it("skips challenges and unrelated topics, preserving the original bytes and URL", async () => {
    process.env.CRAWLER_GATEWAY_HOST = "gateway";
    const get = jest.spyOn(axios, "get")
      .mockResolvedValueOnce(response("<title>Just a moment...</title>"))
      .mockResolvedValueOnce(response(topic.replace("123", "456")))
      .mockResolvedValueOnce(response(topic));

    const page = await fetchUrl(url);
    expect(get.mock.calls.map(([request]) => request)).toEqual([
      "https://rutr.life:8443/forum/viewtopic.php?t=123",
      "https://rutracker.org:8444/forum/viewtopic.php?t=123",
      "https://rutracker.net:8445/forum/viewtopic.php?t=123",
    ]);
    expect(page.url).toBe(url);
    expect(Buffer.from(page.html, "latin1")).toEqual(response(topic).data);
  });

  it("loads forum pages without a tunnel when running locally", async () => {
    delete process.env.CRAWLER_GATEWAY_HOST;
    const get = jest.spyOn(axios, "get").mockResolvedValue(response(
      '<table><tr class="hl-tr"><td><a class="torTopic" href="viewtopic.php?t=123">Книга</a></td></tr></table>',
    ));
    const page = await fetchUrl("https://rutracker.org/forum/viewforum.php?f=2387&start=50");
    expect(page.status).toBe(200);
    expect(get.mock.calls[0][0]).toBe("https://rutr.life/forum/viewforum.php?f=2387&start=50");
  });

  it("fails without storing error pages when all mirrors are unavailable", async () => {
    const get = jest.spyOn(axios, "get").mockResolvedValue(response("<title>Access denied</title>"));
    const page = await fetchUrl(url, { retryAttempts: 0 });
    expect(get).toHaveBeenCalledTimes(6);
    expect(page.error).toBeDefined();
    expect(page.html).toBe("");
  });
});
