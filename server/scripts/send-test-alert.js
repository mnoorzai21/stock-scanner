// Sends one sample alert to your Telegram bot to check the setup:
//   npm run alert:test
require("dotenv").config({ quiet: true });

const { loadConfig } = require("../src/config");
const { createTelegramNotifier, formatAlert } = require("../src/telegram");

const telegram = createTelegramNotifier(loadConfig().telegram);

if (!telegram.isConfigured()) {
  console.error(
    "Set TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID in server/.env first.",
  );
  process.exit(1);
}

telegram
  .send(
    formatAlert({
      level: "early",
      symbol: "TEST",
      change: 12.5,
      price: 3.2,
      rvol: 8.1,
      floatMillions: 4.5,
      headline: "Test alert from my stock scanner",
    }),
  )
  .then(() => console.log("Test alert sent. Check your phone."))
  .catch((error) => {
    console.error(`Telegram test failed: ${error.message}`);
    process.exit(1);
  });
