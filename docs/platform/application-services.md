# Shared services for installed apps

Declare each capability in the signed manifest. Call `discover(application, operation, resource)` from a protected server route to decide which controls to show. Core checks the current installation, actor and grant again when the action runs. A successful lookup reserves neither space nor money. An app-defined grant still needs the app's own record check.

| Discovery result | What the app should do                                                          |
| ---------------- | ------------------------------------------------------------------------------- |
| Available        | Offer the action. Handle a refusal if access changes.                           |
| Disabled         | Leave the optional feature off. Keep unrelated reads working.                   |
| NotConfigured    | Tell the owner which assignment, provider or link is missing.                   |
| Denied           | Hide the control and discard protected results.                                 |
| Expired          | Ask the owner to reconnect or renew the binding and fetch its current revision. |
| QuotaExceeded    | Show usage and wait for space or budget.                                        |
| Unavailable      | Keep the draft and let the user retry discovery later.                          |

## Service matrix

Rows use the signed-in owner and current installation unless stated otherwise. Workers need separate lease or background authority. Never accept an owner or installation ID from a form as proof of access. Times below are the installed session's limits for a Core request. Stream consumption, provider calls and queued work have separate lifetimes.

| Grant or local API                                  | Scope and dependency                                                             | Cost and timeout                                     | Failure, retry and cleanup                                                                                                                           |
| --------------------------------------------------- | -------------------------------------------------------------------------------- | ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `sharing.documents`                                 | Owner, declared resource and one record UUID                                     | 5 s session call, 2 s resolver                       | [Review the source](identity.md#share-one-document). Check the active grants before repeating a failed publication.                                  |
| `storage.objects.configure`                         | Declared resource collection                                                     | Local policy, 5 s                                    | Fix invalid limits before resubmitting. Core owns collection policy.                                                                                 |
| `storage.objects.reserve`                           | Collection, actor and storage location                                           | Reserved bytes, 5 s                                  | On quota exhaustion free space. Reuse the reservation key. Core expires abandoned holds.                                                             |
| `storage.objects.write`                             | Reservation and part, object store                                               | Bandwidth, 5 s to sign and 120 s per streamed PUT    | On expiry request a fresh signature. Replay identical input or abort the reservation.                                                                |
| `storage.objects.publish`                           | Verified upload, optional scan and preview                                       | Stored bytes, 3 min                                  | Complete missing parts. Stop on rejection or digest mismatch. Core reconciles staging.                                                               |
| `storage.objects.read`                              | Published version and current access                                             | Transfer, 5 s per Core call                          | Renew an expired link after checking permission. Discard bytes on digest mismatch.                                                                   |
| `storage.objects.delete`, `storage.objects.share`   | Owned file, optional guest or link                                               | Local metadata, 5 s                                  | Recheck state after a conflict. Revoke unused links. Core reclaims unreferenced blobs.                                                               |
| `storage.processing.run`                            | File read plus output grants for derivatives, configured tool and remote consent | CPU or provider fees, 3 min                          | Inspect job state. Skip missing optional previews. Core bounds attempts and tracks derived files.                                                    |
| `intelligence.use`                                  | Assigned role, enabled profile and allowed data policy                           | Owner and app budgets, 3 min                         | Check the charge receipt. Cancel unused streams. Core reconciles uncertain charges.                                                                  |
| `agents.run`                                        | Approved definition and tools                                                    | Model and tool usage, 3 min for the request          | Check the existing run before resubmission. Core owns its checkpoint.                                                                                |
| `notifications.send`                                | Declared category, local inbox and optional channels                             | Inbox row and channel quota, 5 s                     | Reuse the dedupe key. Core groups occurrences and handles quiet hours and delivery retries.                                                          |
| `telegram.commands`                                 | Opt-in command and linked chat                                                   | Bot traffic, 5 s for link lookup                     | On missing link offer setup. Core keeps bot credentials and expires interactions.                                                                    |
| `connections.list`, `connections.execute`           | Granted slot, target, operation and binding revision                             | Provider quota, 5 s to list and 3 min to execute     | On Reauthorize reconnect, then list again. A revoked revision can return Denied. Inspect receipts before repeating a write. Core owns vault cleanup. |
| `jobs.run`, `events.publish`                        | Declared jobs and event references                                               | Local queue, 5 s to submit                           | Keep stable keys. Core owns leases and delivery. The app decides whether side effects can be repeated.                                               |
| `search.index`, `search.content`, `search.semantic` | Declared resources, PostgreSQL and optional external index or embeddings         | Index space and optional model cost, 5 s per request | Reconcile revisions and withdrawals. Core filters inaccessible results. Invalidate app caches on withdrawal.                                         |
| `telemetry.emit`                                    | Allowed diagnostics for this installation                                        | Bounded telemetry, 5 s                               | Drop a failed optional report. Never log prompts, personal records, tokens or signed URLs.                                                           |
| Runtime Live, Cache and Sync                        | Authorized actor and resource revision, local process and app database           | Memory and database reads, 5 s per issuer check      | On a cursor gap read again. Stop on revocation. The app invalidates variants after commit and resolves sync conflicts.                               |
| Runtime Portability                                 | Authorized source and destination, app archive                                   | Local bytes, caller sets deadline                    | Dry-run with the target's permission, available bytes and content checks. Resolve conflicts before writing. The app deletes temporary copies.        |

## Recovery rules

Stream uploads from a replayable source with a known length and SHA-256. Core verifies publication. Signed downloads are bearer links for up to five minutes. Revocation stops new links. Use `readPart` when each chunk needs a new access check. See [storage](storage.md) and [processing](processing.md).

Use the returned model and charge status for [AI](../intelligence/ai.md). Keep the request key for reconciliation. Only retry a transient failure known to be uncharged, within a bounded policy. An unresolved cost is never zero by assumption. This beta restricts installed model calls to the owner. It does not give testers access to the owner's external models.

Create one live publisher per app process. Publish declared topics after committing a revision. Subscribers recheck permission on signals, on each revocation Core pushes and once a minute while idle. A missed hint or restart causes a fresh authorized read from the last revision. No Valkey service is required. Discard cached variants across actors when a resource changes.

## What stays in Tide

- `server/src/platform/storage/Transfers.ts`, `Ticket.ts` and `ObjectStorage.ts` connect capture uploads and media to Tide's own records and transfer tickets. Core owns quota, signatures and publication.
- `server/src/platform/models/Gateway.ts` and `Models.ts` translate Tide's model jobs and output schemas. Prompts, editorial choices and which jobs can be retried belong to Tide. Core chooses providers and accounts for spend.
- `web/src/lib/live.ts` maps changes to Tide's account, people, plan and library queries. A generic topic cannot know which screens depend on a capture.
- `server/src/platform/http/Idempotency.ts` associates HTTP retries with Tide's own mutations and response bodies. A downstream service receipt only proves that service accepted its part of the request.

Use [Notes](../development/standalone.md) as the independent example. Its inbox action is optional. Its local reads and archive require only the app's own permissions.
