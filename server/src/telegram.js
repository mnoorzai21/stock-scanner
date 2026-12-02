const { fetchJson } = require("./http");

// One short message per alert, readable on a phone lock screen.
function formatAlert(stock) {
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
