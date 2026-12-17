# Schedule a job

Run a server with the `all` or `scheduler` role. On the first start it schedules `system` to run `search.repair` daily at 03:00 UTC. You can edit, pause or remove that schedule. Restarts preserve the change.

Use the owner's `system` session on the API host. Include the trusted origin and `X-CSRF` header on POST requests.

## Preview and create

POST a rule to `/system/schedules/preview`.

```json
{ "rule": { "kind": "cron", "expression": "0 9 * * 1-5", "timezone": "Asia/Kolkata" } }
```

The response contains up to five UTC instants as Unix milliseconds. The preview uses the server clock. A relative interval starts when you save it.

POST the full definition to `/system/schedules`. For example, on a development stack with Alpha enabled, this runs a demo job on weekday mornings.

```json
{
  "app": "alpha",
  "job": "demo.echo",
  "input": { "message": "Daily check" },
  "rule": { "kind": "cron", "expression": "0 9 * * 1-5", "timezone": "Asia/Kolkata" },
  "misfire": "catch_up_once",
  "allowOverlap": false
}
```

| Rule       | Fields                   | Timing                                                                                                                                                             |
| ---------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `cron`     | `expression`, `timezone` | Five fields for minute, hour, day of month, month and weekday. Use an IANA time zone. Skip nonexistent local times and use the first occurrence of repeated times. |
| `interval` | `everyMs`                | Fixed elapsed time from 1 second through 365 days. A late run preserves the original alignment.                                                                    |
| `once`     | `at`                     | A future Unix timestamp in milliseconds. After its occurrence, `nextAt` becomes null.                                                                              |

The server validates inputs against the registered job. Supply references for private objects. Keep secrets out of schedule definitions.

## Handle missed runs

The server saves each run, its scheduled instant and the next due time in one PostgreSQL transaction. A second scheduler cannot claim the same instant. If the transaction fails, the original instant remains due.

- `catch_up_once` is the default. Submit the latest missed occurrence and advance to the next future instant.
- `skip` drops the backlog when an occurrence is at least one minute late or a second instant is already due.
- `catch_up_all` submits the earliest missed occurrences up to `catchUpLimit`, then skips the rest. Set `allowOverlap` to true for this mode. The limit defaults to 10 and accepts 1 through 50.

By default, an active run skips the next scheduled occurrence and blocks a manual trigger with HTTP 409. Set `allowOverlap` to true only when concurrent runs are safe.

## Manage an existing schedule

GET `/system/schedules` for IDs, revisions, pause state and upcoming instants. Use the following paths under `/system/schedules/:id`.

| Method | Path       | Body or result                                                                                                                                             |
| ------ | ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| POST   | `/update`  | Full definition plus current `revision`. This recalculates the next instant and preserves the pause state.                                                 |
| POST   | `/pause`   | Send `{"revision":1}` with the current revision. Installed runs from the old revision are cancelled.                                                       |
| POST   | `/resume`  | Send the current revision. The missed-run policy applies to the paused period.                                                                             |
| POST   | `/trigger` | Send `{"key":"<new UUID>"}` to run now while active. Reuse that key for a retry on the same revision. The response contains the run ID.                    |
| POST   | `/delete`  | Send the current revision to stop future submissions.                                                                                                      |
| GET    | `/runs`    | Up to 100 recent submissions with run ID, revision, scheduled time and submission time. Manual runs have a null scheduled time. History survives deletion. |

After an edit conflict, read the latest revision and check the new definition before retrying.

## Schedule an installed job

Use the installation UUID as `app` and the signed job name as `job`. The server checks grants and the input contract, then pins the schedule to that installation revision. Review and update the schedule after an installation change. A stale revision cannot dispatch work.

Jobs that declare `intervalMinutes` run when [the worker polls](workers.md#run-an-installed-application-worker). You cannot schedule or trigger them separately. The scheduler pauses any existing schedule for these jobs when it becomes due. Edit it to target a different job before resuming, or delete it.

For a journal app that declares the example job, grant `jobs.run` and `notifications.send`. Choose the `summary.ready` category in notification preferences. This payload sends a count of entries updated in the last seven days each Monday. Replace the example UUID.

```json
{
  "app": "167d4b73-5d99-45ca-b939-e753dc8fea26",
  "job": "digest.weekly",
  "misfire": "catch_up_once",
  "expiresAfterMs": 3600000,
  "input": {},
  "rule": { "kind": "cron", "expression": "0 9 * * 1", "timezone": "UTC" }
}
```

## Schedule from an app

Use `@envoyos/runtime/Jobs` in an owner session or a leased owner job with `jobs.run`. Declare the target job and its input schema in the signed manifest. Use `submit` for immediate work. A future timer occupies no worker slot.

```ts
const reminder = {
  job: "note.remind",
  version: 1,
  key: "note:42",
  input: { noteId: "42" },
  misfire: "catch_up_once" as const,
  expiresAfterMs: 60000
}
const saved = yield * Jobs.schedule({ ...reminder, at: dueAt })
const moved = yield * Jobs.replaceSchedule({
  ...reminder,
  rule: { kind: "once", at: quietHoursEnd }
}, saved.revision)
```

The app decides quiet hours. Preview up to five instants with `Jobs.previewSchedule(rule)` before saving. Register a repeating rule with `Jobs.recurring({ job, version, key, input, rule })`. For maintenance shared by the installation, put `recurring: { rule }` on the signed job instead. Its input must accept `{}`. Core reconciles the declaration on installation changes. Choose one of `intervalMinutes` and `recurring`.

Retry a registration with the same key and definition. A different definition conflicts. Use `Jobs.inspectSchedule(key)` to recover the revision and `Jobs.cancelSchedule(key, revision)` to retire the key. Pick a new key after cancellation. An installation can hold 10,000 pending app timers. Replacing a timer resumes it and invalidates older assignments. Cancellation cannot undo an external action already sent.

One-off app timers and scheduled notification jobs require both a missed-run policy and `expiresAfterMs` between 1 and 31536000000. Expiry starts at the scheduled instant. Installed catch-up batches also respect the app's capacity. Inspect the assignment's `schedule.scheduledAt` and recheck the user's preferences before sending. Console shows the next instant, last skip reason, dispatch delay and attempts. Manual runs of installed schedules require a signed `retrySafe: true` job without expiry.
