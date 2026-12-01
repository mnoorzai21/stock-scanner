// Alpaca's news WebSocket sends each message as a JSON array that mixes
// articles ({ T: "n", ... }) with control messages (connected,
// subscription, error). Return only the articles that name at least one
// ticker, in our own shape. Bad JSON returns [] instead of crashing.
function parseNewsMessages(raw) {
  let messages;

  try {
    messages = JSON.parse(raw);
  } catch {
    return [];
  }

  if (!Array.isArray(messages)) {
    return [];
  }

  return messages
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

module.exports = { parseNewsMessages };
