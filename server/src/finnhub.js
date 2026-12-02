const { fetchJson } = require("./http");

const DAY_MS = 24 * 60 * 60 * 1000;

// Finnhub company news, used as a backup when Alpaca has no fresh news for
// a stock. Articles come back in Alpaca's shape so the same news filter
// (summarizeNews) judges both sources. Each symbol is cached briefly to
// stay well inside Finnhub's free limit of 60 calls a minute.
function createFinnhubNews({
  apiKey,
  baseUrl = "https://finnhub.io",
  cacheMs = 60_000,
  fetchImpl = fetch,
  now = () => Date.now(),
}) {
  const cache = new Map();

  function isConfigured() {
    return Boolean(apiKey);
  }

  async function getNews(symbol) {
    const cached = cache.get(symbol);

    if (cached && now() - cached.at < cacheMs) {
      return cached.articles;
    }

    // Yesterday and today (UTC dates); summarizeNews applies the exact age.
    const to = new Date(now()).toISOString().slice(0, 10);
    const from = new Date(now() - DAY_MS).toISOString().slice(0, 10);

    const url = new URL(`${baseUrl}/api/v1/company-news`);
    url.searchParams.set("symbol", symbol);
    url.searchParams.set("from", from);
    url.searchParams.set("to", to);
    url.searchParams.set("token", apiKey);

    const items = await fetchJson(url, {}, { fetchImpl });

    const articles = (Array.isArray(items) ? items : []).map((item) => ({
      headline: item.headline,
      created_at: new Date(item.datetime * 1000).toISOString(),
      source: item.source ? `${item.source} via Finnhub` : "Finnhub",
      url: item.url,
      // Finnhub lists the tickers an article is about; a long list marks
      // a market roundup, which the news filter then ignores.
      symbols: String(item.related || "")
        .split(",")
        .map((ticker) => ticker.trim())
        .filter(Boolean),
    }));

    cache.set(symbol, { articles, at: now() });

    return articles;
  }

  return { isConfigured, getNews };
}

module.exports = { createFinnhubNews };
