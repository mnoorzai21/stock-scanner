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
