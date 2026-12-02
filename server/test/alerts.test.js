const test = require("node:test");
const assert = require("node:assert/strict");

const { createHotList, createAlertService } = require("../src/alerts");

test("hot list forgets symbols after their watch time", () => {
  let clock = 0;
  const hotList = createHotList({ ttlMs: 1000, now: () => clock });

  hotList.add(["ABCD", "WXYZ"]);
  clock = 500;
  hotList.add(["WXYZ"]); // new news restarts the watch time
  assert.deepEqual(hotList.symbols(), ["ABCD", "WXYZ"]);

  clock = 1000;
  assert.deepEqual(hotList.symbols(), ["WXYZ"]);

  clock = 1500;
  assert.deepEqual(hotList.symbols(), []);
});

test("news triggers a check of only the hot symbols, and alerts once per day", async () => {
  const scanned = [];
  const scanner = {
    scan: async ({ symbols }) => {
      scanned.push(symbols);
      return {
        results: [
          {
            symbol: "ABCD",
            change: 45,
            price: 3.2,
            headline: "ABCD wins FDA approval",
          },
        ],
      };
    },
  };
  const service = createAlertService({
    scanner,
    now: () => new Date("2026-12-01T14:00:00Z"),
    log: () => {},
  });

  const first = await service.onArticle({ symbols: ["ABCD"] });
  assert.deepEqual(scanned, [["ABCD"]]);
  assert.equal(first[0].symbol, "ABCD");

  // Later checks still pass, but the same stock doesn't alert twice today.
  const second = await service.check();
  assert.deepEqual(second, []);
  assert.equal(service.getAlerts().length, 1);
  assert.equal(service.getAlerts()[0].symbol, "ABCD");
  assert.equal(service.getAlerts()[0].alertedAt, "2026-12-01T14:00:00.000Z");
});

test("does nothing when the hot list is empty, and survives scan errors", async () => {
  let scans = 0;
  const service = createAlertService({
    scanner: {
      scan: async () => {
        scans++;
        throw new Error("Alpaca down");
      },
    },
    log: () => {},
  });

  assert.deepEqual(await service.check(), []);
  assert.equal(scans, 0);

  assert.deepEqual(await service.onArticle({ symbols: ["ABCD"] }), []);
  assert.equal(scans, 1);
  assert.equal(service.getAlerts().length, 0);
});

test("warns early at +10%, then alerts again when the stock reaches +20%", async () => {
  let change = 15;
  const calls = [];
  const scanner = {
    scan: async (options) => {
      calls.push(options);
      return {
        results: [
          { symbol: "ABCD", change, price: 3, headline: "ABCD signs contract" },
        ],
      };
    },
  };
  const service = createAlertService({
    scanner,
    earlyWarningPercent: 10,
    alertPercent: 20,
    now: () => new Date("2026-12-01T14:00:00Z"),
    log: () => {},
  });

  // The hot list is checked with the lower early-warning gain.
  const first = await service.onArticle({ symbols: ["ABCD"] });
  assert.deepEqual(calls[0], { symbols: ["ABCD"], minChangePercent: 10 });
  assert.equal(first[0].level, "early");

  // Still +15%: no repeat.
  assert.deepEqual(await service.check(), []);

  // Reaches +25%: the full alert fires once.
  change = 25;
  const second = await service.check();
  assert.equal(second[0].level, "full");
  assert.deepEqual(await service.check(), []);

  assert.deepEqual(
    service.getAlerts().map((alert) => alert.level),
    ["full", "early"],
  );
});

test("passes each new alert to onAlert, once", async () => {
  const sent = [];
  const service = createAlertService({
    scanner: {
      scan: async () => ({
        results: [
          {
            symbol: "ABCD",
            change: 25,
            price: 3,
            headline: "ABCD signs contract",
          },
        ],
      }),
    },
    onAlert: (alert) => sent.push(alert),
    now: () => new Date("2026-12-01T14:00:00Z"),
    log: () => {},
  });

  await service.onArticle({ symbols: ["ABCD"] });
  await service.check();

  assert.equal(sent.length, 1);
  assert.equal(sent[0].symbol, "ABCD");
  assert.equal(sent[0].level, "full");
});

test("full-scan matches alert once, sharing memory with the hot list", async () => {
  const sent = [];
  const stock = {
    symbol: "EZGO",
    change: 133,
    price: 2.89,
    headline: "EZGO closes private placement",
  };
  const service = createAlertService({
    scanner: { scan: async () => ({ results: [stock] }) },
    onAlert: (alert) => sent.push(alert),
    now: () => new Date("2026-12-02T14:13:00Z"),
    log: () => {},
  });

  service.recordResults([stock]); // the full scan finds it
  await service.onArticle({ symbols: ["EZGO"] }); // the hot list finds it too
  service.recordResults([stock]); // and the next full scan again

  assert.equal(sent.length, 1);
  assert.equal(sent[0].level, "full");
});