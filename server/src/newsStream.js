const DEFAULT_URL = "wss://stream.data.alpaca.markets/v1beta1/news";
const MAX_RECONNECT_DELAY_MS = 60_000;

// Parse a stream message into an array. Bad JSON or a non-array gives [].
function parseJsonArray(raw) {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

// Alpaca's news WebSocket sends each message as a JSON array that mixes
// articles ({ T: "n", ... }) with control messages (connected,
// subscription, error). Return only the articles that name at least one
// ticker, in our own shape. Bad JSON returns [] instead of crashing.
function parseNewsMessages(raw) {
  return parseJsonArray(raw)
    .filter(
      (message) =>
        message?.T === "n" &&
        Array.isArray(message.symbols) &&
        message.symbols.length > 0,
    )
    .map((message) => ({
      id: message.id,
      headline: message.headline,
      symbols: message.symbols,
      createdAt: message.created_at,
      source: message.source,
      url: message.url,
    }));
}

// Connects to Alpaca's news stream, logs in, subscribes to all news and
// calls onArticle for each article. Reconnects with a growing delay if the
// connection drops, so a network blip never stops the alerts for good.
function createNewsStream({
  keyId,
  secretKey,
  url = DEFAULT_URL,
  onArticle,
  log = console.log,
  WebSocketImpl = globalThis.WebSocket,
  reconnectDelayMs = 5_000,
}) {
  let socket = null;
  let stopped = false;
  let delay = reconnectDelayMs;
  let timer = null;

  function send(message) {
    socket.send(JSON.stringify(message));
  }

  function handleMessage(raw) {
    for (const message of parseJsonArray(raw)) {
      if (message?.T === "success" && message.msg === "connected") {
        send({ action: "auth", key: keyId, secret: secretKey });
      } else if (message?.T === "success" && message.msg === "authenticated") {
        delay = reconnectDelayMs;
        send({ action: "subscribe", news: ["*"] });
        log("News stream connected");
      } else if (message?.T === "error") {
        log(`News stream error ${message.code}: ${message.msg}`);
      }
    }

    for (const article of parseNewsMessages(raw)) {
      onArticle(article);
    }
  }

  function connect() {
    socket = new WebSocketImpl(url);
    socket.addEventListener("message", (event) => handleMessage(event.data));
    socket.addEventListener("close", () => {
      if (stopped) return;
      log(`News stream closed. Reconnecting in ${delay / 1000}s...`);
      timer = setTimeout(connect, delay);
      timer.unref?.();
      delay = Math.min(delay * 2, MAX_RECONNECT_DELAY_MS);
    });
    // An error is always followed by "close", which handles reconnecting.
    socket.addEventListener("error", () => {});
  }

  function start() {
    stopped = false;
    connect();
  }

  function stop() {
    stopped = true;
    clearTimeout(timer);
    socket?.close();
  }

  return { start, stop };
}

module.exports = { parseNewsMessages, createNewsStream };
