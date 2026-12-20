require("dotenv").config({ quiet: true });

const { loadConfig } = require("./src/config");
const { createAlpacaClient } = require("./src/alpaca");
const { createFloatProvider } = require("./src/float");
const { createScanner, createScanService } = require("./src/scanner");
const { createApp } = require("./src/app");
const { createNewsStream } = require("./src/newsStream");
const { createAlertService } = require("./src/alerts");
const { createTelegramNotifier, formatAlert } = require("./src/telegram");
const { createFinnhubNews } = require("./src/finnhub");
const { createPriceMemory } = require("./src/momentum");
const { createEarlyMoverAlerts } = require("./src/earlyMovers");

const config = loadConfig();

const alpaca = createAlpacaClient(config.alpaca);
const floats = createFloatProvider(config.massive);
const backupNews = createFinnhubNews(config.finnhub);

// Recent prices from each full scan, to spot fast early moves.
const priceMemory = createPriceMemory({
  windowMs: config.earlyMoveMinutes * 60_000,
});

const scanner = createScanner({
  alpaca,
  floats,
  backupNews,
  onPrices: (stocks, at) => priceMemory.record(stocks, at),
  criteria: config.criteria,
  log: config.debug ? console.log : () => {},
});

const telegram = createTelegramNotifier(config.telegram);

// Phone alerts: a failed message is logged and never stops the scanner.
function sendToPhone(alert) {
  if (!telegram.isConfigured()) return;

  telegram
    .send(formatAlert(alert))
    .catch((error) => console.warn(`Telegram alert failed: ${error.message}`));
}

// News-triggered alerts: each headline puts its tickers on a hot list that
// is checked against all five criteria right away and every few seconds.
const alerts = createAlertService({
  scanner,
  intervalMs: config.hotListIntervalMs,
  earlyWarningPercent: config.earlyWarningPercent,
  alertPercent: config.criteria.minChangePercent,
  onAlert: sendToPhone,
});

// Early movers: fast moves (e.g. +5% in 5 minutes) that pass at least
// EARLY_MOVE_MIN_PILLARS of the five pillars.
const earlyMovers = createEarlyMoverAlerts({
  scanner,
  priceMemory,
  criteria: config.criteria,
  minPercent: config.earlyMovePercent,
  minPillars: config.earlyMoveMinPillars,
  onAlert: sendToPhone,
});

// Full-market scan every minute. With SCAN_ALWAYS_ON it runs even with no
// dashboard open, and its matches alert through the same once-per-day memory.
const service = createScanService({
  scanner,
  intervalMs: config.scanIntervalMs,
  idleTimeoutMs: config.idleTimeoutMs,
  alwaysOn: config.scanAlwaysOn,
  onResults: (report) => {
    alerts.recordResults(report.results);
    earlyMovers.check().catch(() => {});
  },
});
const app = createApp({
  service,
  scanner,
  priceMemory,
  alerts,
  alpaca,
  floats,
  config,
});

if (!alpaca.isConfigured()) {
  console.warn("Warning: ALPACA_API_KEY and ALPACA_SECRET_KEY are not set.");
}

if (!floats.isConfigured()) {
  console.warn("Warning: MASSIVE_API_KEY is not set. The float filter will not work.");
}

service.start();


if (config.newsStreamEnabled && alpaca.isConfigured()) {
  createNewsStream({
    keyId: config.alpaca.keyId,
    secretKey: config.alpaca.secretKey,
    onArticle: alerts.onArticle,
  }).start();
  alerts.start();
}

app.listen(config.port, () => {
  console.log(`Server running on http://localhost:${config.port}`);
  console.log(`Market data feed: ${config.alpaca.feed}`);
});
