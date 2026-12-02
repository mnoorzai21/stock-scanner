const test = require("node:test");
const assert = require("node:assert/strict");

const { createFinnhubNews } = require("../src/finnhub");

// 9:30 AM ET on 2026-12-02.
const NOW = Date.parse("2026-12-02T14:30:00Z");

function fakeFetch(items) {
  const urls = [];
  const fetchImpl = async (url) => {
    urls.push(new URL(url));
    return new Response(JSON.stringify(items), { status: 200 });
  };
  return { urls, fetchImpl };
}

test("returns Finnhub company news in Alpaca's article shape", async () => {
  const { urls, fetchImpl } = fakeFetch([
    {
      headline: "EZGO Technologies Closes $825K Private Placement",
      datetime: Date.parse("2026-12-02T13:24:00Z") / 1000,
      source: "Benzinga",
      url: "https://example.com/ezgo",
      related: "EZGO",
    },
  ]);
  const news = createFinnhubNews({
    apiKey: "test-key",
    fetchImpl,
    now: () => NOW,
  });

  const articles = await news.getNews("EZGO");

  assert.deepEqual(articles, [
    {
      headline: "EZGO Technologies Closes $825K Private Placement",
      created_at: "2026-12-02T13:24:00.000Z",
      source: "Benzinga via Finnhub",
      url: "https://example.com/ezgo",
      symbols: ["EZGO"],
    },
  ]);
  assert.equal(urls[0].pathname, "/api/v1/company-news");
  assert.equal(urls[0].searchParams.get("symbol"), "EZGO");
  assert.equal(urls[0].searchParams.get("from"), "2026-12-01");
  assert.equal(urls[0].searchParams.get("to"), "2026-12-02");
  assert.equal(urls[0].searchParams.get("token"), "test-key");
});

test("caches each symbol for a minute", async () => {
  let clock = NOW;
  const { urls, fetchImpl } = fakeFetch([]);
  const news = createFinnhubNews({
    apiKey: "test-key",
    fetchImpl,
    now: () => clock,
  });

  await news.getNews("EZGO");
  clock += 30_000;
  await news.getNews("EZGO");
  assert.equal(urls.length, 1);

  clock += 31_000;
  await news.getNews("EZGO");
  assert.equal(urls.length, 2);
});

test("is not configured without an API key", () => {
  assert.equal(createFinnhubNews({}).isConfigured(), false);
});
