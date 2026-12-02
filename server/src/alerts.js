const { toEasternDate } = require("./marketTime");

const MAX_ALERTS = 50;

// Symbols with fresh news, watched for a while after the headline because
// a stock often starts moving a minute or more after the news hits.
function createHotList({ ttlMs = 30 * 60_000, now = () => Date.now() } = {}) {
  const expiresAt = new Map();

  function add(symbols) {
    for (const symbol of symbols) {
      expiresAt.set(symbol, now() + ttlMs);
    }
  }

  function symbols() {
    for (const [symbol, expires] of expiresAt) {
      if (expires <= now()) expiresAt.delete(symbol);
    }

    return [...expiresAt.keys()];
  }

  return { add, symbols };
}

// Re-checks the hot list right away when news arrives, then every few
// seconds. A stock up earlyWarningPercent that meets the other criteria
// gets an "early" warning; at alertPercent it gets the "full" alert. Each
// level fires once per stock per trading day.
function createAlertService({
  scanner,
  hotList = createHotList(),
  intervalMs = 10_000,
  earlyWarningPercent = 10,
  alertPercent = 20,
  onAlert = () => {},
  now = () => new Date(),
  log = console.log,
}) {
  const alerts = [];
  const alerted = new Set();
  let inFlight = null;
  let checkAgain = false;
  let timer = null;

  // Labels each stock early or full, skips the ones already alerted today,
  // and records and sends the rest. Used by hot-list checks and full scans.
  function recordResults(results) {
    const date = toEasternDate(now());
    const fresh = results
      .map((stock) => ({
        ...stock,
        level: stock.change >= alertPercent ? "full" : "early",
      }))
      .filter(
        (stock) => !alerted.has(`${date}:${stock.symbol}:${stock.level}`),
      );

    for (const stock of fresh) {
      alerted.add(`${date}:${stock.symbol}:${stock.level}`);
      // After the full alert, an early warning would be old news.
      alerted.add(`${date}:${stock.symbol}:early`);
      const alert = { ...stock, alertedAt: now().toISOString() };
      alerts.unshift(alert);
      onAlert(alert);
      log(
        `${stock.level === "full" ? "ALERT" : "EARLY"} ${stock.symbol} +${stock.change}% $${stock.price}: ${stock.headline}`,
      );
    }

    alerts.splice(MAX_ALERTS);

    return fresh;
  }

  async function check() {
    // News that arrives mid-check gets its own check right after.
    if (inFlight) {
      checkAgain = true;
      return [];
    }

    const symbols = hotList.symbols();

    if (symbols.length === 0) {
      return [];
    }

    inFlight = scanner.scan({
      symbols,
      minChangePercent: earlyWarningPercent,
    });

    try {
      const report = await inFlight;
      return recordResults(report.results);
    } catch (error) {
      log(`Hot list check failed: ${error.message}`);
      return [];
    } finally {
      inFlight = null;

      if (checkAgain) {
        checkAgain = false;
        check();
      }
    }
  }

  function onArticle(article) {
    hotList.add(article.symbols);
    return check();
  }

  function getAlerts() {
    return alerts;
  }

  function start() {
    timer = setInterval(check, intervalMs);
    timer.unref?.();
  }

  function stop() {
    clearInterval(timer);
  }

  return { check, onArticle, recordResults, getAlerts, start, stop };
}

module.exports = { createHotList, createAlertService };
