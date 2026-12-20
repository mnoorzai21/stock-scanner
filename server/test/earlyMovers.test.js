const test = require("node:test");
const assert = require("node:assert/strict");

const { createEarlyMoverAlerts } = require("../src/earlyMovers");

const criteria = { minPrice: 1, maxPrice: 20 };

// A price memory with fixed movers, and pillar results per symbol.
function setup({ movers, passedBySymbol, clock }) {
  const sent = [];
  const service = createEarlyMoverAlerts({
    scanner: {
      explain: async (symbol) => ({
        symbol,
        passed: passedBySymbol[symbol],
        pillars: {},
      }),
    },
    priceMemory: { movers: () => movers },
    criteria,
    onAlert: (alert) => sent.push(alert),
    now: () => clock.time,
    log: () => {},
  });

  return { service, sent };
}

test("alerts on fast movers that pass at least 3 pillars", async () => {
  const { service, sent } = setup({
    movers: [
      { symbol: "GOOD", price: 3, move: 7, minutes: 4 },
      { symbol: "WEAK", price: 5, move: 6, minutes: 5 },
    ],
    passedBySymbol: { GOOD: 3, WEAK: 2 },
    clock: { time: 0 },
  });

  await service.check();

  assert.deepEqual(
    sent.map((alert) => alert.symbol),
    ["GOOD"],
  );
  assert.equal(sent[0].level, "mover");
  assert.equal(sent[0].passed, 3);
});

test("alerts each stock at most once every 30 minutes", async () => {
  const clock = { time: 0 };
  const { service, sent } = setup({
    movers: [{ symbol: "GOOD", price: 3, move: 7, minutes: 4 }],
    passedBySymbol: { GOOD: 4 },
    clock,
  });

  await service.check();
  clock.time = 10 * 60_000;
  await service.check();
  assert.equal(sent.length, 1);

  clock.time = 31 * 60_000;
  await service.check();
  assert.equal(sent.length, 2);
});
