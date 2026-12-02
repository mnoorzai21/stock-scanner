const test = require("node:test");
const assert = require("node:assert/strict");

const { parseNewsMessages, createNewsStream } = require("../src/newsStream");

test("returns the news articles from a stream message", () => {
  const raw = JSON.stringify([
    {
      T: "n",
      id: 101,
      headline: "ABCD wins FDA approval",
      symbols: ["ABCD"],
      created_at: "2026-12-01T13:00:00Z",
      source: "benzinga",
      url: "https://example.com/abcd",
    },
  ]);

  assert.deepEqual(parseNewsMessages(raw), [
    {
      id: 101,
      headline: "ABCD wins FDA approval",
      symbols: ["ABCD"],
      createdAt: "2026-12-01T13:00:00Z",
      source: "benzinga",
      url: "https://example.com/abcd",
    },
  ]);
});

test("ignores control messages like connected and subscription", () => {
  const raw = JSON.stringify([
    { T: "success", msg: "connected" },
    { T: "subscription", news: ["*"] },
  ]);

  assert.deepEqual(parseNewsMessages(raw), []);
});

test("skips articles without symbols and survives bad JSON", () => {
  const raw = JSON.stringify([
    { T: "n", id: 102, headline: "Market wrap", symbols: [] },
  ]);

  assert.deepEqual(parseNewsMessages(raw), []);
  assert.deepEqual(parseNewsMessages("not json"), []);
});

// A stand-in for WebSocket that records what we send and lets the test
// play the server's messages.
class FakeSocket {
  static instances = [];

  constructor(url) {
    this.url = url;
    this.sent = [];
    this.listeners = {};
    FakeSocket.instances.push(this);
  }

  addEventListener(type, listener) {
    this.listeners[type] = listener;
  }

  send(text) {
    this.sent.push(JSON.parse(text));
  }

  close() {}

  receive(messages) {
    this.listeners.message({ data: JSON.stringify(messages) });
  }
}

test("news stream logs in, subscribes and passes articles on", () => {
  const articles = [];
  const stream = createNewsStream({
    keyId: "key",
    secretKey: "secret",
    onArticle: (article) => articles.push(article),
    log: () => {},
    WebSocketImpl: FakeSocket,
  });

  stream.start();
  const socket = FakeSocket.instances.at(-1);

  socket.receive([{ T: "success", msg: "connected" }]);
  assert.deepEqual(socket.sent[0], { action: "auth", key: "key", secret: "secret" });

  socket.receive([{ T: "success", msg: "authenticated" }]);
  assert.deepEqual(socket.sent[1], { action: "subscribe", news: ["*"] });

  socket.receive([{ T: "n", id: 7, headline: "ABCD signs contract", symbols: ["ABCD"] }]);
  assert.equal(articles.length, 1);
  assert.equal(articles[0].headline, "ABCD signs contract");

  stream.stop();
});