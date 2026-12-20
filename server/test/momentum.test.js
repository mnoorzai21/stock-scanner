const test = require("node:test");
const assert = require("node:assert/strict");

const { createPriceMemory } = require("../src/momentum");

const MINUTE = 60_000;

test("finds stocks up at least 5% within the last 5 minutes", () => {
  const memory = createPriceMemory({ windowMs: 5 * MINUTE });

  memory.record(
    [
      { symbol: "FAST", price: 2.0 },
      { symbol: "SLOW", price: 4.0 },
    ],
    0,
  );
  memory.record(
    [
      { symbol: "FAST", price: 2.06 },
      { symbol: "SLOW", price: 4.04 },
    ],
    2 * MINUTE,
  );
  memory.record(
    [
      { symbol: "FAST", price: 2.12 },
      { symbol: "SLOW", price: 4.08 },
    ],
    4 * MINUTE,
  );

  // FAST: 2.00 → 2.12 = +6% in 4 minutes. SLOW: 4.00 → 4.08 = +2%.
  assert.deepEqual(memory.movers({ minPercent: 5 }), [
    { symbol: "FAST", price: 2.12, move: 6, minutes: 4 },
  ]);
});

test("forgets prices older than the window", () => {
  const memory = createPriceMemory({ windowMs: 5 * MINUTE });

  memory.record([{ symbol: "ABCD", price: 2.0 }], 0);
  memory.record([{ symbol: "ABCD", price: 2.1 }], 3 * MINUTE);
  memory.record([{ symbol: "ABCD", price: 2.12 }], 7 * MINUTE);

  // The 2.00 price is now 7 minutes old, so the move is 2.10 → 2.12 (+0.95%).
  assert.deepEqual(memory.movers({ minPercent: 5 }), []);
});

test("keeps only movers inside the price range", () => {
  const memory = createPriceMemory();

  memory.record(
    [
      { symbol: "CHEAP", price: 0.5 },
      { symbol: "OK", price: 5 },
      { symbol: "PRICEY", price: 30 },
    ],
    0,
  );
  memory.record(
    [
      { symbol: "CHEAP", price: 0.6 },
      { symbol: "OK", price: 6 },
      { symbol: "PRICEY", price: 36 },
    ],
    MINUTE,
  );

  const symbols = memory
    .movers({ minPercent: 5, minPrice: 1, maxPrice: 20 })
    .map((s) => s.symbol);
  assert.deepEqual(symbols, ["OK"]);
});
