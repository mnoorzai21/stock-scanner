require("dotenv").config({ quiet: true });

const { loadConfig } = require("./src/config");
const { createAlpacaClient } = require("./src/alpaca");
const { createFloatProvider } = require("./src/float");
const { createScanner, createScanService } = require("./src/scanner");
const { createApp } = require("./src/app");
const { createNewsStream } = require("./src/newsStream");
const { createAlertService } = require("./src/alerts");

const config = loadConfig();

const alpaca = createAlpacaClient(config.alpaca);
const floats = createFloatProvider(config.massive);

const scanner = createScanner({
  alpaca,
  floats,
  criteria: config.criteria,
  log: config.debug ? console.log : () => {},
});

const service = createScanService({
  scanner,
  intervalMs: config.scanIntervalMs,
  idleTimeoutMs: config.idleTimeoutMs,
});

// News-triggered alerts: each headline puts its tickers on a hot list that
// is checked against all five criteria right away and every few seconds.
const alerts = createAlertService({
  scanner,
  intervalMs: config.hotListIntervalMs,
  earlyWarningPercent: config.earlyWarningPercent,
  alertPercent: config.criteria.minChangePercent,
});

const app = createApp({ service, alerts, alpaca, floats, config });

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
