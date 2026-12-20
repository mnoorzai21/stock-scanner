// Remembers each stock's recent prices (one per full scan) to spot fast
// moves, like +5% in the last 5 minutes, before a stock reaches the
// full +20% day gain.
function createPriceMemory({ windowMs = 5 * 60_000 } = {}) {
  const history = new Map();

  // Saves the latest price of every stock from one scan.
  function record(stocks, at) {
    for (const { symbol, price } of stocks) {
      const points = history.get(symbol) ?? [];
      points.push({ at, price });

      // Keep only what the window needs.
      while (points.length > 1 && at - points[0].at > windowMs) {
        points.shift();
      }

      history.set(symbol, points);
    }
  }

  // Stocks whose price rose at least minPercent within the window,
  // comparing the latest price with the oldest one still in it.
  function movers({ minPercent, minPrice = 0, maxPrice = Infinity }) {
    const result = [];

    for (const [symbol, points] of history) {
      if (points.length < 2) continue;

      const first = points[0];
      const last = points[points.length - 1];
      const move = ((last.price - first.price) / first.price) * 100;

      if (
        move >= minPercent &&
        last.price >= minPrice &&
        last.price <= maxPrice
      ) {
        result.push({
          symbol,
          price: last.price,
          move: Number(move.toFixed(2)),
          minutes: Math.round((last.at - first.at) / 60_000),
        });
      }
    }

    return result.sort((a, b) => b.move - a.move);
  }

  return { record, movers };
}

module.exports = { createPriceMemory };
