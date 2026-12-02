const test = require("node:test");
const assert = require("node:assert/strict");

const { formatAlert, createTelegramNotifier } = require("../src/telegram");

const stock = {
  symbol: "ABCD",
  change: 25.5,
  price: 3.2,
  rvol: 12.4,
  floatMillions: 4.5,
  headline: "ABCD wins FDA approval",
};

test("formats full alerts and early warnings for a phone screen", () => {
  assert.equal(
    formatAlert({ ...stock, level: "full" }),
    "🚨 ALERT: ABCD +25.5%\n$3.20 · RVOL 12.4x · Float 4.5M\nABCD wins FDA approval",
  );
  assert.equal(
    formatAlert({ ...stock, level: "early", change: 14, rvol: null }),
    "⚡ EARLY: ABCD +14%\n$3.20 · RVOL new · Float 4.5M\nABCD wins FDA approval",
  );
});

test("sends the message to the configured chat", async () => {
  const requests = [];
  const notifier = createTelegramNotifier({
    botToken: "123:abc",
    chatId: "42",
    fetchImpl: async (url, options) => {
      requests.push({ url, options });
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    },
  });

  assert.equal(notifier.isConfigured(), true);
  await notifier.send("hello");

  assert.equal(
    requests[0].url,
    "https://api.telegram.org/bot123:abc/sendMessage",
  );
  assert.equal(requests[0].options.method, "POST");
  assert.deepEqual(JSON.parse(requests[0].options.body), {
    chat_id: "42",
    text: "hello",
    disable_web_page_preview: true,
  });
});

test("is not configured without a token and chat ID", () => {
  assert.equal(createTelegramNotifier({}).isConfigured(), false);
});
