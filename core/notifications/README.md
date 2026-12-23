# @envoyos/notifications

The owner inbox and its delivery channels: email, SMS, Telegram and web push. An alert always lands in the inbox, even with no channel configured. Delivery rules then send it at once or hold it for the owner's delivery window. The package also mails guest invitations and runs the platform Telegram bot.

## Modules

- [Inbox.ts](src/Inbox.ts): `send(tx, owner, notification)` records an alert and its pending deliveries in the caller's transaction, so a rolled-back change sends nothing. The same `dedupe` key returns the original item. `enqueue` projects events into the inbox. `page`, `inspect`, `unread` and `markRead` serve the inbox.
- [Preferences.ts](src/Preferences.ts): `save` stores routing rules per scope. `choose` picks the rule that applies and `due` computes the civil-time delivery window.
- [Dispatcher.ts](src/Dispatcher.ts): `dispatch(concurrency)` claims a bounded batch and sends it. It is the scheduler's `Notifications.poll` task. A process lost after a send leaves an uncertain receipt for review, never an automatic retry.
- [Transport.ts](src/Transport.ts): `deliver` sends one message through the configured provider and maps the answer to a sanitized outcome. Web push requests are signed with the VAPID keys.
- [Channels.ts](src/Channels.ts): `register`, `verify`, `renew`, `disable` and `list` pair a verified destination with the owner. Destination details stay in the vault.
- [Invitations.ts](src/Invitations.ts): `invite` returns an effect that mails a one-use guest link after the transaction commits. `verifyInvite` checks the link and an independent address proof.
- [Bot.ts](src/Bot.ts), [TelegramLinks.ts](src/TelegramLinks.ts) and [TelegramCommands.ts](src/TelegramCommands.ts): the platform bot. A one-time code links a private chat to the owner. A linked chat can run overview commands and route a reply to one app job. [telegram/](src/telegram) holds the Bot API adapter.
- [NotificationsConfig.ts](src/NotificationsConfig.ts): `EMAIL_PROVIDER` (`off`, `resend`, `postmark`, `smtp` or `ses`) with `EMAIL_FROM`, `SMS_PROVIDER` (`twilio` or `sns`), the `VAPID_*` keys and `TELEGRAM_BOT_TOKEN`. The TSDoc lists every variable. A channel with missing or invalid settings is undefined and every send to it fails. A partly configured channel logs a warning at startup.
- [Retention.ts](src/Retention.ts) and [Purge.ts](src/Purge.ts): retention targets for history, receipts and expired proofs, and removal of a purged app's items.
- [Schema.ts](src/Schema.ts): the `notifications` PostgreSQL schema.

## Tests

```sh
pnpm vitest run core/notifications
pnpm test:database apps/server/test/database/NotificationInbox.test.ts apps/server/test/database/NotificationChannels.test.ts apps/server/test/database/NotificationInvitations.test.ts
```

`TelegramSetup`, `TelegramCommands` and `TelegramPhotos` in the same folder cover the bot. `pnpm test:database` starts PostgreSQL clusters in Docker.

## Used by

`apps/server`: the [notifications module](../../apps/server/src/modules/notifications) (owner routes and app push registration), the scheduler and the bot in [Runtime.ts](../../apps/server/src/Runtime.ts). [@envoyos/ai](../ai/README.md), [@envoyos/recovery](../recovery/README.md) and [@envoyos/operations](../operations/README.md) also record or read alerts.
