# Read and route notifications

In Console, open **Inbox** and select a notification to mark it read. Select the application to open it. Enable **ID** in Display options to copy an ID or follow a linked record. In **Activity**, enable **Trace** to inspect a request. Search accepts labels and original event names.

The owner inbox works without provider credentials. Workflow failures, execution failures and approval requests enter it through the transactional event outbox. Installed applications declare category keys in `manifest.notifications` and request `notifications.send`. Provide the `notifications` layer from `@envoyos/runtime/Notifications` and use `yield* (yield* Notifications).send({ category: "review", title: "Review ready", summary: "Open your draft.", urgency: "normal", dedupe: "draft.42" })` with `Notifications` from `@envoyos/sdk/Notifications`. The host identifies the owner and application. The response confirms inbox storage. Reusing a deduplication key in the same application returns the original item. A new occurrence with the same group and category reopens the item.

## Read and acknowledge

Use the owner session on the API host. Send the session's `x-csrf` header on writes.

- `GET /system/notifications` returns up to 50 groups. Filter by `app`, `category` or `unread=true`. Pass the last item ID as `before`.
- `GET /system/notifications/:id` returns the action and the latest 100 history rows. The destination checks its own permissions.
- `GET /system/notifications/unread` counts unread groups. Refetch on hints and refreshes from `/system/live?resource=notification`.
- `POST /system/notifications/:id/read` and `POST /system/notifications/read-all` return the number changed.
- `POST /system/notifications/test` sends a normal test alert through the saved rules.

## Pair destinations

Set `VAULT_FILE` as described in [Identity](../platform/identity.md). Configure only the providers in use on the API and worker hosts. Keep private keys and tokens in the deployment secret store.

| Channel                                                    | Configuration                                                                                           |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| [Email](../platform/infrastructure.md#email-and-sms)       | Select a provider, supply its credentials and verify `EMAIL_FROM`                                       |
| [Telegram](https://core.telegram.org/bots/api#sendmessage) | `TELEGRAM_BOT_TOKEN`. Set the bot username and follow the pairing steps below.                          |
| [Web Push](https://github.com/web-push-libs/web-push)      | A stable VAPID pair in `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY`, and a contact URI in `VAPID_SUBJECT` |

With a fresh owner session, post this email address to `/system/notifications/channels`.

```json
{ "label": "Personal", "destination": { "kind": "email", "address": "owner@example.com" } }
```

Post `{"code":"12345678"}` with the received eight digits to `/system/notifications/channels/:id/verify`. The code expires after ten minutes or five guesses. The code is sent after the channel is saved. Repeat registration after one minute to replace the code or retry a failed send. Use a label safe to display. The channel list omits addresses and secrets. Disable a target at `POST /system/notifications/channels/:id/disable`.

### Telegram

On a managed host, save the bot token in **Services**. In **Notifications**, choose **Check Telegram**. This verifies the current bot and callback. Choose **Connect Telegram**, then open the private link and press Start. Check again to verify the chat. Configure delivery rules, then choose **Send test notification**. Follow the inbox link to inspect delivery or retry the test after correcting a problem. The inbox works through a Telegram outage.

Rotating the token for the same bot keeps the chat. Changing bots requires pairing again. Disable the channel to revoke the chat across apps.

For local development, set `TELEGRAM_BOT_TOKEN` and `TELEGRAM_BOT_USERNAME` in `.env.dev.local`. Set `ENVIRONMENT=development` to poll on the scheduler. Production is the default. A single bot can move from development to production. For simultaneous use, give development a separate bot. Development leaves existing webhooks alone. Production requires `TELEGRAM_WEBHOOK_SECRET` (32 to 256 URL-safe letters, digits, underscores or hyphens). Registration runs in the background and retries once a minute on failure. The API registers `https://api.<domain>/integrations/telegram/updates` and checks Telegram's secret header before reading each update.

In Console, open Notifications and choose Connect Telegram. Open the private link and press Start within 15 minutes. Pairing again replaces the previous chat. Disabling the channel or sending /unlink disconnects all apps.

Use /home for unread and approval counts, /inbox for the five latest unread alerts, /approvals for unread approval alerts and /apps for installed commands. Alerts name an installed app by its slug.

Declare `telegram: [{ command: "create", job: "entry.create" }]` in the application manifest. Request `jobs.run` and `telegram.commands`. Declare the latter in the job’s capabilities and use `TelegramInput` from `@envoyos/sdk/Telegram` as its input schema. Send `/app journal create My first entry` in the linked chat. The job receives `{ command: "create", text: "My first entry" }`. Telegram IDs and credentials stay with the host.

To request a reply, add `interaction: { command: "create" }` to an alert. The Telegram button queues the job with empty text. A direct reply to that notification supplies text instead. Both include `interaction` set to the original deduplication key. The first response consumes the token, including the other choices on the same message. Tokens expire after 15 minutes or when the chat is unlinked or the installation revision changes. Unaddressed messages never go to an app. Repeated Telegram updates reuse the same job.

In a worker, check `assignment.telegram?.link` before handling a command. Call `session.invoke("telegram.commands", "link", null)` on the installed session for the current opaque link and its pairing time. Unlinking revokes active commands. If `assignment.telegram.photo` is true, use `session.invoke("telegram.commands", "photo", null)` to receive up to 5,000,000 bytes encoded as base64. Only the worker holding this lease may fetch the attached photo. Check the image format before storing it.

A Telegram command job with `notifications.send` can send its answer to the same private chat. The host prefixes the summary with the application name. To offer actions, add `interaction: { command: "choose", choices: [{ label: "Save", key: "save.42" }] }`. Register `choose` in the manifest. The next job receives the selected key as `input.interaction`. The host keeps the keys private and sends single-use tokens to Telegram. Ordinary alerts show a generic notification outside the inbox.

### Browser delivery

An application registers browser push itself. In a [user gesture](https://developer.mozilla.org/en-US/docs/Web/API/PushManager/subscribe), request notification permission and register a module worker on the application subdomain under its own root scope. Read the public key from `GET /:app/notifications/push-key` and subscribe with it. Post the subscription to `/:app/notifications/push` with the app session's CSRF proof, a display `label` and a `push` destination that holds a stable `device` ID, the `endpoint` and the `p256dh` and `auth` keys. The worker shows the alert and opens the application when it is clicked. Treat a push body that is not JSON as generic text.

Subscriptions are scoped by owner, browser origin and device. Re-register when the endpoint changes. A 404 or 410 retires that target. Alerts show only a count or generic text and link to the protected API inbox.

## Routing

In Console, open **Settings → Delivery rules** to choose destinations, quiet hours, digest frequency and a limit per 24 hours. Expand an Inbox row to see individual delivery decisions. Each destination counts each app and category separately. Unknown sends count toward the limit. Retrying a rate-limited occurrence uses its original slot.

Save a complete rule with `POST /system/notifications/preferences`. Read overrides with GET on the same path. Routing checks the app and category together, then app, then category, then the global rule. External delivery defaults to off. An empty channel list mutes delivery. A null rule removes the override.

```json
{
  "app": "*",
  "category": "*",
  "rule": {
    "channels": ["email", "push"],
    "timezone": "Asia/Kolkata",
    "urgentBypass": false,
    "dailyLimit": 50,
    "quiet": { "start": 1380, "end": 480 },
    "digest": { "minute": 540, "weekday": 1 }
  }
}
```

Times use local minutes after midnight. This rule batches messages on Mondays at 09:00 and keeps 23:00 to 08:00 quiet. Sunday is zero. Omit weekday for daily delivery or omit digest for individual alerts. Urgent bypass applies only to urgent items on enabled channels.

The dispatcher checks preferences again at delivery. Workflow failures, integration failures, approvals and budget alerts follow the owner's routing rules for the affected app. Failures of the same integration binding and operation share one inbox item. While that item is unread, a new failure adds to its history but sends nothing to channels. Mark it read to be alerted again. EnvoyOS sends these alerts even when the app lacks `notifications.send`. The dispatcher checks that grant and the declared category again for app messages.

A 429 retries after a minute for up to three total attempts. Timeouts, 5xx responses and interrupted sends leave an unknown result to avoid duplicate sends. Acceptance records provider acknowledgement only.

## Email invitations

From Home, use a fresh owner session to post to `/identity/email-invite`.

```json
{ "label": "Preview", "email": "guest@example.com", "app": "alpha", "role": "reader", "days": 7, "redeemHours": 24 }
```

The owner receives a delivery status and invitation ID. Mail goes out only after the invitation is saved. If delivery fails, invite again. The link opens `/auth` on Home. Requesting a code sends it to the original mailbox. A new code can be requested once a minute. If the mail provider refuses the code or no provider is set, the recipient can ask again at once. The recipient enters the code to begin passkey enrollment. The enrollment token is single use and expires within ten minutes. The owner must confirm the claimant before access starts. Revoking the invitation also invalidates its outstanding link and code.

## Installed app receipts

Keep the same dedupe key when retrying one send. The returned `id` identifies the inbox item, `occurrence` identifies this send and `recordedAt` is its original acceptance time in milliseconds since the Unix epoch. Grouped sends can share an item. A replay returns the original occurrence. The receipt confirms inbox acceptance. Channel delivery follows the owner's routing and quiet hours independently.
