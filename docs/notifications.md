# Notifications

In Console, select a notification to mark it as read. Select the application name to open the app. Enable ID under Columns to copy notification IDs or follow them to related records. In Activity, enable Trace under Display options to open a related trace. Search accepts both readable labels and original event names.

The owner inbox works without provider credentials. Workflow failures, execution failures and approval requests enter it through the transactional event outbox. An application can call `send(tx, owner, notification)` from `@envoyos/notifications/Inbox` inside its own transaction. Reusing a deduplication key in the same application returns the original item. A new occurrence with the same group and category reopens the item.

## Read and acknowledge

Use the owner session on the API host. Send the session's `x-envoyos-csrf` header on writes.

- `GET /system/notifications` returns up to 50 groups. Filter by `app`, `category` or `unread=true`. Pass the last item ID as `before`.
- `GET /system/notifications/:id` returns the action and the latest 100 history rows. The destination checks its own permissions.
- `GET /system/notifications/unread` counts unread groups. Refetch on hints and refreshes from `/system/live?resource=notification`.
- `POST /system/notifications/:id/read` and `POST /system/notifications/read-all` return the number changed.
- `POST /system/notifications/test` sends a normal test alert through the saved rules.

## Pair destinations

Set `ENVOYOS_VAULT_FILE` as described in [Identity](identity.md). Configure only the providers in use on the API and worker hosts. Keep private keys and tokens in the deployment secret store.

| Channel                                                           | Configuration                                                                                                                   |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| [Resend](https://resend.com/docs/api-reference/emails/send-email) | `ENVOYOS_RESEND_API_KEY` and a verified sender in `ENVOYOS_EMAIL_FROM`                                                          |
| [Telegram](https://core.telegram.org/bots/api#sendmessage)        | `ENVOYOS_TELEGRAM_BOT_TOKEN`. Set the bot username and follow the pairing steps below.                                          |
| [Web Push](https://github.com/web-push-libs/web-push)             | A stable VAPID pair in `ENVOYOS_VAPID_PUBLIC_KEY` and `ENVOYOS_VAPID_PRIVATE_KEY`, and a contact URI in `ENVOYOS_VAPID_SUBJECT` |

With a fresh owner session, post this email address to `/system/notifications/channels`.

```json
{ "label": "Personal", "destination": { "kind": "email", "address": "owner@example.com" } }
```

Post `{"code":"12345678"}` with the received eight digits to `/system/notifications/channels/:id/verify`. The code expires after ten minutes or five guesses. Repeat registration after one minute to replace the code. Use a label safe to display. The channel list omits addresses and secrets. Disable a target at `POST /system/notifications/channels/:id/disable`.

### Telegram

Set `ENVOYOS_TELEGRAM_BOT_TOKEN` and `ENVOYOS_TELEGRAM_BOT_USERNAME` in `.env.dev.local` for development or [Dokploy Environment](operations/dokploy.md) in production. Set `ENVOYOS_ENVIRONMENT=development` to poll on the scheduler. Production is the default. A single bot can move from development to production. For simultaneous use, give development a separate bot. Development leaves existing webhooks alone. Production requires `ENVOYOS_TELEGRAM_WEBHOOK_SECRET` (32 to 256 URL-safe letters, digits, underscores or hyphens). The API registers `https://api.<domain>/integrations/telegram/updates` and checks Telegram's secret header before reading each update.

In Console, open Notifications and choose Connect Telegram. Open the private link and press Start within 15 minutes. Tide Settings connects the same bot. Pairing again replaces the previous chat. Disabling the channel or sending /unlink disconnects all apps.

Use /home or /brief for an overview, /apps for installed commands, /inbox for unread alerts and /approvals for approval alerts. With Tide enabled, /tide shows account activity and /ask starts a conversation.

### Browser delivery

Publish `@envoyos/client/NotificationWorker` as a module worker on each application subdomain under its own root scope. If an application already has a worker, import the module there. Run `registerPush` from `@envoyos/client/Push` in a [user gesture](https://developer.mozilla.org/en-US/docs/Web/API/PushManager/subscribe) with a FetchHttpClient layer. Pass the application's API prefix as `baseUrl`, the app session's `csrf`, the same-origin `workerUrl`, a stable `device` ID and a display `label`.

The client reads `GET /:app/notifications/push-key` and posts the subscription to `/:app/notifications/push`. Subscriptions are scoped by owner, browser origin and device. Re-register when the endpoint changes. A 404 or 410 retires that target. Alerts show only a count or generic text and link to the protected API inbox.

## Routing

Save a complete rule with `POST /system/notifications/preferences`. Read overrides with GET on the same path. Routing checks the app and category together, then app, then category, then the global rule. External delivery defaults to off. An empty channel list mutes delivery. A null rule removes the override.

```json
{
  "app": "*",
  "category": "*",
  "rule": {
    "channels": ["email", "push"],
    "timezone": "Asia/Kolkata",
    "urgentBypass": false,
    "quiet": { "start": 1380, "end": 480 },
    "digest": { "minute": 540, "weekday": 1 }
  }
}
```

Times use local minutes after midnight. This rule batches messages on Mondays at 09:00 and keeps 23:00 to 08:00 quiet. Sunday is zero. Omit weekday for daily delivery or omit digest for individual alerts. Urgent bypass applies only to urgent items on enabled channels.

The dispatcher checks preferences again at delivery. A 429 retries after a minute for up to three total attempts. Timeouts, 5xx responses and interrupted sends leave an unknown result to avoid duplicate sends. Acceptance records provider acknowledgement only.

## Email invitations

From the auth host, use a fresh owner session to post to `/identity/email-invite`.

```json
{ "label": "Preview", "email": "guest@example.com", "app": "alpha", "role": "reader", "days": 7, "redeemHours": 24 }
```

The owner receives a delivery status and invitation ID. The link opens the auth page. Requesting a code sends it to the original mailbox. The recipient enters the code to begin passkey enrollment. The enrollment token is single use and expires within ten minutes. The owner must confirm the claimant before access starts. Revoking the invitation also invalidates its outstanding link and code.
