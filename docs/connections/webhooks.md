# Receive and deliver webhooks

A trusted relay must verify the provider's notification and sign a new request for EnvoyOS. For example, [Google Calendar push notifications](https://developers.google.com/workspace/calendar/api/guides/push) need an adapter. Connecting Google or PostHog alone creates no subscription.

For outbound delivery, [choose which events to send](#deliver-and-recover).

## Register an endpoint

Configure the [credential vault](../platform/identity.md). Generate a separate key per endpoint using 32 cryptographically random bytes. Encode the bytes as standard base64 and prefix the result with `whsec_`. Transfer it to the peer over a secure channel. Keep keys out of URLs, shell history and logs.

Use a fresh owner session and the usual CSRF proof for writes. Send the following fields to `POST /system/webhooks`. Both directions require a label, key and between 1 and 100 distinct event names in `events`.

| Direction  | Additional fields                                             | Example selection                         |
| ---------- | ------------------------------------------------------------- | ----------------------------------------- |
| `incoming` | `connection` holds the active account UUID                    | `calendar.changed` from the trusted relay |
| `outgoing` | `app` and `destination` select one app and approved HTTPS URL | `system` and `webhook.received`           |

Set `direction` to the value in the first column. Save the returned endpoint ID and key version. Use `GET /system/webhooks` to inspect subscriptions and rejection counts. A disconnected account or changed connection revision invalidates intake. Register a new endpoint for the current account revision.

Before registering an outgoing endpoint, set `WEBHOOK_DESTINATIONS` on the API and delivery processes. Use comma-separated exact HTTPS URLs with public IPv4 DNS records. Omit credentials, query strings and fragments. An empty list disables outbound sends. Each attempt checks the approved URL again, resolves and validates the addresses, and verifies TLS for the original hostname. Redirects are never followed.

## Sign and receive

Send a server-to-server JSON POST to `/webhooks/:provider/:id` using the registered provider and endpoint UUID. Omit Origin, Authorization and cookies. The body must fit within 64 KiB. Larger requests return HTTP 413 before signature verification. For example, `{"type":"calendar.changed","data":{}}` announces a change.

Use the [Standard Webhooks](https://github.com/standard-webhooks/standard-webhooks/blob/main/spec/standard-webhooks.md) v1 signing format.

- Set `webhook-id` to a stable delivery ID of 1–160 letters, digits, underscores or hyphens.
- Set `webhook-timestamp` to Unix seconds within five minutes of the server clock.
- Sign the ID, a period, the timestamp, a period and the exact request bytes with HMAC-SHA256. Use the decoded key bytes. Set `webhook-signature` to `v1,` followed by the standard base64 digest.

A successful response returns `{"accepted":true}`. When retrying, sign the same bytes and ID with a fresh timestamp. Identical deliveries for the same provider and connection produce one receipt and one `webhook.received` event. Reusing an ID with different bytes fails. EnvoyOS stores hashes and receipt metadata. Fetch current provider state through the connection when needed.

## Deliver and recover

Only events marked for webhooks in the event catalogue qualify. Outgoing JSON contains the event name in `type` and the event ID, app, version, resource, resource ID, revision and occurrence time in `data`. Verify the signature over the original bytes. Deduplicate by `webhook-id` before changing state. Return a 2xx response within eight seconds with at most 16 KiB. The `webhook-key-version` header helps select a key and is outside the signed message.

Use `GET /system/webhooks/:id/deliveries` for the latest 100 receipts, deliveries and attempts each. DNS errors, refused connections, failed TLS handshakes, 429 and 5xx responses are retried after 5 seconds, 30 seconds, 2, 10 and 30 minutes, then 1, 2, 4 and 8 hours, each with up to 10% jitter. That covers about 16 hours. A `Retry-After` in seconds or as an HTTP date can lengthen a wait up to 8 hours. After the tenth attempt the delivery is `failed` until you retry it. Timeouts, expired send leases and oversized responses can leave the outcome unknown.

Send an `action` to `POST /system/webhooks/deliveries/:id/replay` using the delivery UUID.

- Use `retry` after fixing a failed delivery.
- For an unknown delivery, check the receiver by delivery ID first. Use `confirmed` if it applied the event or `absent` if it has no record. Leave the delivery untouched if the evidence is inconclusive.

A replay that schedules another send requires a fresh owner session, an enabled endpoint, an active source app and an approved destination. The worker checks the app and destination again at dispatch. You can still confirm an already delivered event while the endpoint is paused.

To pause intake or sends, POST `{"enabled":false}` to `/system/webhooks/:id/configure`. In-flight requests can finish. Re-enabling resumes queued deliveries. To rotate, provision the receiver first, then POST the new `key` to `/system/webhooks/:id/rotate`. Coordinate incoming key changes with the relay. The previous key stops working immediately for new requests.
