# Run and inspect jobs

Run `pnpm dev` for a local server. The default `ROLE=all` combines the API, scheduler and workers. PostgreSQL saves each accepted request before dispatch. If a job stalls, [check its runner](engine.md#recover-a-stalled-run) before submitting another request.

## Submit work

Use the API origin with the application's session. Send its trusted browser origin and `X-CSRF` header on writes. The example paths below go directly to the API. Use Scalar at `/docs` for request and response schemas.

| Job               | Who can submit             | Input                                                                                                                |
| ----------------- | -------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `search.repair`   | System owner               | Use `{}`. It rebuilds the document projection; embedding models change through the search model routes.              |
| `report.generate` | App owner                  | Supply a `resourceId` UUID and optionally a [connected account](../connections/integrations.md) `bindingId`.         |
| `demo.echo`       | Owner or authorized tester | Supply a `message` of 1–40 ASCII letters or spaces. Set `wait` to true to exercise signals.                          |
| `image.checksum`  | App owner                  | Supply the `objectId` of a live image in the app. A [paired machine](workers.md) must have permission to process it. |

For example, POST this body to `/alpha/jobs/report.generate/run` with Alpha enabled.

```json
{
  "key": "4571c42e-0363-4a09-9456-707309c12163",
  "input": { "resourceId": "873d786a-6c73-48fa-b90f-2840f0df084f" },
  "priority": 2
}
```

Generate a fresh key for each intended operation. After a lost response, resend the same request with the same key. The server returns the original run ID. Changing the input under that key returns HTTP 409. Read the result at `GET /alpha/runs/:id`. Keep credentials out of inputs and progress messages.

## Review a run

Use an owner session for the system routes. Start at `GET /system/runs`. Inspect a run at `/system/runs/:id` and append `/attempts` or `/progress` for its history.

- **Waiting for approval.** Read `GET /system/approvals`. Check the app, target and action. POST the exact `digest` in a JSON object to `/system/approvals/:id/approve` or `/reject` under the same approval. The decision expires after 15 minutes or at the run deadline, whichever comes first. Repeating approval cannot publish twice. The worker checks grants and the binding revision again before acting.
- **Waiting for a signal.** POST `{"generation":1,"kind":"continue"}` to `/system/runs/:id/signal` using the current generation. A stale generation cannot resume another attempt.
- **Unknown external result.** Check the provider before sending `confirmed` or `absent` to the signal endpoint. Leave the run in reconciliation while the outcome is unknown.
- **Cancellation.** POST to `/system/runs/:id/cancel`. Wait for a terminal status before assuming work stopped. The report fixture stores a private draft. Compensation withdraws its publication marker and retains the stored object.
- **Manual retry.** POST a new `key` to `/system/runs/:id/retry` for an eligible terminal run. The new run links to the original. Preserve the new key across transport retries.

## Use the operator CLI

Run these commands only from a trusted shell. The CLI uses local owner authority. Use the server's runtime database URL and the same app and fixture settings. In Compose, run `docker exec "$project-server-1" node apps/server/bundle/Operator.js runs list` with the Compose project name in `project`.

```sh
pnpm jobs list
pnpm runs list
pnpm runs inspect "$run"
pnpm approvals list
pnpm approvals approve "$approval" --digest "$digest"
pnpm runs signal "$run" --generation "$generation"
pnpm runs cancel "$run"
pnpm runs retry "$run" --key "$new_key"
```

The hourly [retention pass](../platform/database.md#retention) deletes terminal runs once their last update is older than the `runs` window, 90 days by default. Attempts, history, steps, approvals, reports and schedule occurrences go with the run. A run that a live child still names as its parent stays. Step content of journaled runs goes after 30 days, while the run keeps its outcome and replay key.

Deleting a run frees its replay key. A client that retries a submission after the window starts a new run, as with an HTTP idempotency key. The 90-day default is far past any client retry.

## Understand dispatch limits

Each priority level from 0 to 4 gives a one-minute head start. Each app can occupy three slots per pool. The search group has one slot, reports and demos have two each, and paired work has four. Jobs allow three attempts. Temporary failures use backoff with jitter. The run deadline is one hour, or 24 hours for image checksums.

The [scheduler](scheduling.md) installs a daily search repair at 03:00 UTC. A repair continues from the saved index cursor. Monitor queue delays and attempt results alongside the run history when diagnosing slow work.

## Register another job

Define the browser-safe input in [Workflows.ts](../../packages/protocol/src/Workflows.ts). Register a version, scope and execution policy in [Jobs.ts](../../core/workflows/src/Jobs.ts). Check authorization on submission and again before side effects. Implement execution in the [dispatcher](../../apps/server/src/modules/workflows/Dispatcher.ts). Keep previous versions available until their runs finish. Test a duplicate request, a crash after a side effect and revoked access before enabling retries.
