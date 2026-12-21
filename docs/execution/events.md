# Deliver events and update browsers

Use an event to record a change for delivery after commit. Use a live update to tell a browser when to read again.

Run `pnpm dev` for one server. Processes with the `all` or `scheduler` role poll the application database and claim deliveries. PostgreSQL enforces subscriber limits across processes. Each subscriber keeps up to its `capacity` deliveries in flight and claims the next one as soon as a slot frees, so one slow delivery does not hold back the others. The engine database holds no events.

For separate scheduler and API processes, use the same enabled applications, [Valkey profile and environment](../platform/workspace.md#choose-a-cache-profile) on every instance. Without Valkey, live hints stay in the publishing process. During an outage, PostgreSQL delivery continues. Connected browsers periodically refresh and the transport requests a refresh after recovery.

## Decide how to communicate

Call a typed service directly when the caller needs a result. Use a [workflow](workflows.md) for a job with checkpoints or approvals. Publish an event when independent subscribers need to react to a committed change.

The application transaction saves the change, an envelope and its initial deliveries together. The envelope carries a scoped resource reference, version, revision, time, trace and causal IDs. Lifecycle triggers cover writes from the API, workers and maintenance commands. At startup, scheduler roles record changes to the enabled app set. Only the first observation of each change emits an event.

Delivery is at least once. Subscribers can finish in any order. Search loads the current source record before it opens its transaction, then writes it under a lock on that one document and records a receipt with the write. The revision guard keeps a record loaded before a concurrent delete from bringing the document back. If the process dies before acknowledgement, a replacement can reuse that receipt. A failed search does not block live refreshes. The [scheduled repair](scheduling.md) handles gaps.

## Inspect the installation

Use an owner session on the API host. Scalar at `/docs` lists the event routes and their schemas. The table uses paths relative to `/system/events`. POST requests require the trusted origin and session CSRF proof.

| Request                                       | Result                                                                                                                 |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `GET /catalogue`                              | Registered names, versions, reference shapes and subscribers                                                           |
| `GET` on the base path                        | Up to 100 newest events. Filter by `app` and `name`. Set `before` to the last event ID for the next page.              |
| `GET /:id`                                    | Reference, revision, time and trace                                                                                    |
| `GET /:id/deliveries` and `GET /:id/attempts` | Current dispositions and recent attempts                                                                               |
| `GET /failures`                               | Failed, quarantined and uncertain deliveries                                                                           |
| `GET /audit`                                  | Recent decisions, optionally filtered by `event`                                                                       |
| `GET /subscribers`                            | Capacity, active claims, `backlog` (pending, claimed and retrying) and `attention` (failed, uncertain and quarantined) |
| `POST /subscribers/:subscriber`               | Set `mode`, `reason` and optionally `capacity` from 1 to 64                                                            |
| `POST /:id/replay`                            | Select one event with an action, reason, preview flag and optional subscriber                                          |

The local CLI uses trusted database access. Load the server environment in a private shell. In Compose use `docker exec "$project-server-1" node apps/server/bundle/Operator.js events subscribers` with your Compose project in `project`.

```sh
pnpm events catalogue
pnpm events list --app alpha --name workflow.report.published
pnpm events inspect "$event"
pnpm events failures
pnpm events subscribers
pnpm events audit
```

## Repair a delivery

1. Inspect the event, its attempts and the subscriber. Claims expire after 30 seconds. A consumer has 20 seconds to return. Temporary errors use bounded backoff and jitter. A stale generation cannot acknowledge a replacement's work.
2. Fix the cause. For `CheckContractVersion`, restore the decoder or migrate the retained data. For `VerifyProviderOutcome`, check the remote system before making a decision.
3. Preview the selection and then submit it with a reason. A retry skips completed work. Inspect the original ID again to see the new generation and audit entry.

```sh
pnpm events replay "$event" --subscriber search --preview
pnpm events replay "$event" --subscriber search --reason "Restored the provider"
```

Use `--action rebuild` to reload the current searchable resource through the dedicated `search.rebuild` subscriber. A rebuild fails with a conflict, 409 over HTTP, while the previous rebuild delivery for that event is still unfinished. Only use `--action confirmed` or `--action absent` with an explicit subscriber and evidence about an uncertain write. Confirmation records completion. Absence requeues the delivery. No external provider ships in this phase.

Pause blocks claims. Drain lets active work finish and starts no new attempts. It parks abandoned claims as retries, which run when the subscriber resumes. Both preserve the backlog. Resume restores admission.

```sh
pnpm events pause search --reason "Inspect provider"
pnpm events drain search --reason "Replace worker"
pnpm events resume search --capacity 4 --reason "Provider healthy"
```

The hourly retention pass deletes an event once it is older than the owner's `activity` window, every delivery completed before that window and no automation run still names it. Its deliveries, attempts, receipts and publications go with it, so an app's publish key stops deduplicating after the window. Keep the window at least as long as any provider deduplication period. Automation runs follow the `runs` window, and the audit log follows `audit`. Revision counters survive. Run `pnpm retention run --dry-run` to count what the next pass would delete. See [Retention](../platform/database.md#retention).

## Connect a static app

Subscribe through the central app API or the app's configured same-origin proxy. For a local example, sign into Alpha and open `/?live`. Beta demonstrates the proxy. The [fixture](../../fixtures/apps/Live.ts) connects before loading its initial value.

```ts
import { subscribe } from "@envoyos/react/Live"
import { Stream } from "effect"

const changes = subscribe({
  app: "alpha",
  baseUrl: "https://api.example.com/alpha",
  resource: "settings",
  id: "timezone"
})

const watch = changes.pipe(Stream.runForEach((message) => "revoked" in message ? clearPrivateView : reloadTimezone))
```

Here `clearPrivateView` and `reloadTimezone` are effects supplied by the app. Run the stream in the view's scope and interrupt it on unmount. Discard older responses when requests race. A proxy client supplies an absolute URL ending in `/api` instead.

The server sends an initial refresh and five-second SSE heartbeats. A hint contains only the application, resource type, ID, event name and revision. The client coalesces duplicate revisions and refreshes every 30 seconds while connected. Overflow and reconnect request current state. Guest streams receive only refreshes for their own demo scope. A revoked session ends the stream. Each resource request checks permissions independently.

## Extend the catalogue

Register the name, resource and routes (`search`, `webhooks`, `inbox`) in [the lifecycle list](../../core/events/src/Lifecycle.ts), and seed the same row in `events.routes` in a migration. Every event also goes to `live`. `events.publish` and the webhook and inbox trigger route from that table, and a database test fails when the two differ. An event without a route fails its write. Use [publish](../../core/events/src/Outbox.ts) inside the transaction that owns the resource. Pass the parent envelope for a derived event. For rows already covered by a migration trigger, let the trigger publish once. Never pass credentials, file bodies or link secrets as identifiers.

Register the subscriber's admission policy in a migration, its implementation in [the server dispatcher](../../apps/server/src/modules/events/Dispatch.ts) and its task name in [the scheduler role](../../apps/server/src/roles/Scheduler.ts). The scheduler wakes it on `events:<subscriber>`, and a database test checks the three lists agree. Use the supplied idempotency key for remote writes. Return an unknown outcome if the provider may have accepted a write. Keep older decoders while retained envelopes use them. New consumers receive future publications. Plan an explicit backfill for historical data.

Inspect metrics prefixed with `platform_events_` and `platform_live_` for backlog age, attempts, failures, replay, dropped hints, connections and transport health. Use the owner event record for the event ID. When a submitting span exists, the delivery trace links back to it. See the [waterfall guide](../operations/tracing.md). Metric labels exclude resource and event IDs.

## Automate an installed application

Open **Automations**. The owner can select an installed event, filter one field by exact value and map strings into later steps. **Dry run** checks the current grants, schemas and field references. It sends nothing to apps or providers. Saving pins the participating releases. Review and save again after a grant or release changes.

For example, to record scanned receipts in a journal app that declares an entry creation job, follow these steps.

1. Select the source app’s `storage.object.created` event. Filter `event.mediaType` to `image/jpeg`.
2. Add **Scan file**, **Request approval** and **Extract text**. Use the same collection for both processors. OCR needs read, reserve, write, publish and processing grants. Allow external processing only if intended.
3. Grant the journal app `jobs.run`, `events.receive` and `entries.write`. Add `entry.create`. Map the file name to `title` and the extracted text to `content`.
4. Add **Notify owner**, set the daily start limit, dry run and save. Approve the matching run before its deadline. Approval must still be valid when the worker claims the job.

Daily limits reset at midnight UTC. AI generation also requires a role, a positive per-run USD limit and the app's normal AI budget. Connection steps use a granted operation at a specific binding revision. Review uncertain provider outcomes in Connections before retrying.

Pause blocks new starts and stops further steps. It cannot reverse a committed write. Retrying a failed step keeps its delivery key. An expired approval requires a new run. After a backup restore, rules are paused and unfinished runs are marked unknown. Check external receipts before resuming.

## Publish from an app

Declare an event such as `entry.created` with its version, resource type and allowed field names. Request `events.publish`. Write a UUID and the event details in your app transaction. After commit, call `publish` from `@envoyos/runtime/Events` under the installed owner session. Keep that UUID on retries. The issuer prefixes the topic with the installation slug. A reused key with a different payload fails.

Send references whenever possible. Declared event fields are stored in PostgreSQL. Never publish secrets or document bodies. Send only the entry ID and revision. Avoid publishing another event from the worker write. The issuer also excludes derived files and rejects event publication through an automation lease.
