const { fetchJson } = require("./http");

const PILLAR_NAMES = ["price", "gain", "rvol", "float", "news"];

// Early mover: the fast move, then which pillars pass.
function formatMoverAlert(stock) {
  const pillars = PILLAR_NAMES.filter((name) => stock.pillars[name])
    .map((name) => `${stock.pillars[name].pass ? "✅" : "❌"} ${name}`)
    .join(" ");

  return [
    `🔥 EARLY MOVER: ${stock.symbol} +${stock.move}% in ${stock.minutes} min`,
    `$${stock.price.toFixed(2)} · ${stock.passed}/5 pillars`,
    pillars,
  ].join("\n");
}

// One short message per alert, readable on a phone lock screen.
function formatAlert(stock) {
  if (stock.level === "mover") return formatMoverAlert(stock);
  const title =
    stock.level === "early"
      ? `⚡ EARLY: ${stock.symbol} +${stock.change}%`
      : `🚨 ALERT: ${stock.symbol} +${stock.change}%`;

  const details = [
    `$${stock.price.toFixed(2)}`,
    stock.rvol ? `RVOL ${stock.rvol}x` : "RVOL new",
    `Float ${stock.floatMillions}M`,
  ].join(" · ");

  return [title, details, stock.headline].filter(Boolean).join("\n");
}

// Sends messages to one Telegram chat through your own bot. The token
// never appears in error messages (they only name the host).
function createTelegramNotifier({ botToken, chatId, fetchImpl = fetch }) {
  function isConfigured() {
    return Boolean(botToken && chatId);
  }

  async function send(text) {
    return fetchJson(
      `https://api.telegram.org/bot${botToken}/sendMessage`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: chatId,
          text,
          disable_web_page_preview: true,
        }),
      },
      { fetchImpl },
    );
  }

  return { isConfigured, send };
}

module.exports = { formatAlert, createTelegramNotifier };
