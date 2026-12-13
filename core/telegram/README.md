# Telegram

One bot can send platform alerts and accept Tide commands. Each installation links the owner to a private chat. Reconnecting the bot replaces the previous chat across apps.

## Pair a chat

1. Put the token and username for the same bot in `.env.dev.local`. With `ENVIRONMENT=development`, the scheduler polls for updates.
2. For production, set `TELEGRAM_WEBHOOK_SECRET` and expose `/integrations/telegram/updates` on the API origin. Use separate bots for simultaneous development and production.
3. In Console, choose Notifications → Connect Telegram. Open the private link and press Start within 15 minutes.

## Where to make changes

[TelegramConfig.ts](src/TelegramConfig.ts) reads `TELEGRAM_BOT_TOKEN` and `TELEGRAM_BOT_USERNAME`. [Delivery.ts](src/Delivery.ts) builds the outbound message request. Keep the token on the server.

The [notifications package](../notifications/README.md) owns chat linking and delivery preferences. Tide uses the same bot configuration for its commands.

## Check the result

Trigger a test alert and confirm delivery in the paired chat. If pairing stalls, check for a webhook on a bot intended for development polling. Sending `/unlink` disconnects the channel for every app.

See [Telegram setup](../../docs/execution/notifications.md) and the [behavior checks](../../apps/server/test/database/Notifications.test.ts).
