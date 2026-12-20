// Turns fast movers into alerts when enough of the five pillars pass,
// so a stock that just started running is flagged before it reaches the
// full +20% day gain. Each stock alerts at most once per cooldown.
function createEarlyMoverAlerts({
  scanner,
  priceMemory,
  criteria,
  minPercent = 5,
  minPillars = 3,
  maxChecks = 5,
  cooldownMs = 30 * 60_000,
  onAlert = () => {},
  now = () => Date.now(),
  log = console.log,
}) {
  const lastAlertAt = new Map();

  function isCoolingDown(symbol) {
    const last = lastAlertAt.get(symbol);
    return last !== undefined && now() - last < cooldownMs;
  }

  async function check() {
    // The biggest movers first; a few per scan keeps API use small.
    const movers = priceMemory
      .movers({
        minPercent,
        minPrice: criteria.minPrice,
        maxPrice: criteria.maxPrice,
      })
      .filter((mover) => !isCoolingDown(mover.symbol))
      .slice(0, maxChecks);

    const sent = [];

    for (const mover of movers) {
      try {
        const report = await scanner.explain(mover.symbol);

        if (report.passed < minPillars) continue;

        lastAlertAt.set(mover.symbol, now());
        const alert = {
          ...mover,
          level: "mover",
          pillars: report.pillars,
          passed: report.passed,
        };

        sent.push(alert);
        onAlert(alert);
        log(
          `MOVER ${mover.symbol} +${mover.move}% in ${mover.minutes} min (${report.passed}/5 pillars)`,
        );
      } catch (error) {
        log(`Early mover check failed for ${mover.symbol}: ${error.message}`);
      }
    }

    return sent;
  }

  return { check };
}

module.exports = { createEarlyMoverAlerts };
