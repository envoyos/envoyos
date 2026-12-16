# Recover an installed job after a crash

Core schedules the job and records progress. The application runs each step using its own database role. Keep private content in the app database. Send Core a stable record ID or cursor. Step names appear in Console, so use names like `batch.17` and omit personal details.

Use a fresh beta database and rebuild installed workers with the matching SDK and runtime. The schema and worker protocol changed together.

## Submit work with a domain write

For example, a document import needs to survive a crash between saving the document and asking Core to index it. Declare `outbox: true` on that job and request `jobs.run`. Add `Outbox.migration` from `@envoyos/runtime/Outbox` as one migration in the application database. Apps that only read data can skip this migration and the dispatcher.

Capture the owner and installation revision from the authorized write. Choose one key per logical operation. Commit both writes on the same Effect SQL client.

```ts
yield * sql.withTransaction(Effect.gen(function*() {
  yield* saveDocument(document)
  yield* Outbox.enqueue({
    installation,
    owner,
    revision,
    request: { job: "document.index", version: 1, key: operationKey, input: { id: document.id } }
  })
}))
```

Run `dispatchOutbox(manifest)` from `@envoyos/runtime/Worker` alongside the installed worker after migration verification. The dispatcher claims up to four due rows for 30 seconds and backs off when idle. Core verifies the installation, revision, owner and job. Repeating a delivery returns the original run ID. Reusing the key with a different request conflicts.

Use `Outbox.inspect(intent)` to check delivery. Acknowledgment means Core accepted the job. Follow the run ID in Console for its outcome. Rate limits and outages allow up to eight attempts with exponential backoff. A refused intent stays in the app. Investigate its reason and use `Outbox.retry(intent)` for the same authorized request after fixing the cause.

## Resume a handler

A replacement starts the handler from the top. Keep names, inputs, order and delay instants stable across attempts. The assignment identifies the actor, installation and revision, operation key, input digest, job version, restore generation, deadline and trace. The lease generation changes on redelivery. Core refuses a stale worker's completion.

Use the following operations from `@envoyos/runtime/Workflow` in sequence. Let suspension propagate to the worker.

- `step(name, input, schema, effect)` records a repeatable computation. A replay validates the saved result with the schema. For a local mutation wrap the effect in `Outbox.once({ run: assignment.id, step: name, digest: assignment.inputDigest, deadline: assignment.deadline }, schema, effect)`. The SQL mutation and local result commit together.
- `delayUntil(name, until)` gives up the worker until an absolute UTC millisecond timestamp before the deadline. Derive the timestamp from saved input.
- `deduplicated(name, input, schema, key => send(key))` supplies a stable key across attempts. Use it only if the receiver honors the key throughout the replay window.
- `external(name, input, send)` records the intent before contacting a receiver without deduplication. It records null on success. An interruption or ambiguous error pauses the run for review.

A typed `StepFailure` can report a permanent refusal, cancellation, uncertainty or a retryable failure. Only report a retryable failure when the effect has definitely not happened. Rely on the job's attempt budget for automatic retries. A new job key can repeat a real-world action.

Core allows 512 named steps per run and 4 KiB of JSON per checkpoint. The app accepts 64 KiB per outbox request and 16 KiB per local receipt. Store large results locally and return a reference. Core expires terminal checkpoints after 30 days in batches of 100. Manual history pruning can remove them sooner. Run identity survives pruning. The dispatcher prunes acknowledgments 30 days after acceptance and local receipts 30 days after the deadline. Pending intents and unresolved runs survive cleanup. If using receipts alone, schedule `Outbox.prune()` in the app.

## Resolve an uncertain send

Open **Console → Runs** and select the run. Check its last completed step, attempts and next retry. Verify the outcome at the receiver. Use a recent owner sign-in for a recovery decision.

- Choose **Mark delivered** for a confirmed external send. The next attempt skips the send.
- Choose **Retry step** only when safe to replay. A keyed provider must still honor the original key.
- Choose **Stop workflow** to end further work. Stopping cannot undo a send.
- Leave the run paused if the outcome is unknown. Another owner's decision or a newer generation invalidates a stale action.

Before replacing a release, pause dispatch, drain active leases and resolve uncertain sends. Keep both databases intact. The [local crash drill](../development/launch.md#workflow-crash-drill) exercises these boundaries with a simulated receiver.

## Restore inventory

Apps with dynamic timers or pending outbox jobs should expose a read-only view named `public.envoyos_restore`. Return one JSONB column named `work` matching `RestoreWork` from `@envoyos/sdk/Jobs`. The host reads it with the app login after migrations, before startup. Derive the rows from restored domain records. Keep keys stable and exclude secrets.

For example, a documents app can store the original timer definition and the outbox UUID with each active reminder. Replace the example table and fields with your own.

```sql
CREATE VIEW public.envoyos_restore AS
SELECT jsonb_build_object('_tag', 'Timer', 'timer', reminder, 'files', jsonb_build_array(file_id)) AS work
FROM public.documents WHERE reminder IS NOT NULL AND file_id IS NOT NULL
UNION ALL
SELECT jsonb_build_object('_tag', 'Intent', 'id', send_id, 'files', jsonb_build_array(file_id))
FROM public.documents WHERE send_id IS NOT NULL AND file_id IS NOT NULL;
```

- Supply the full SDK timer and one Intent per desired pending `job_outbox.id`. Use an empty files array for work without objects. Core checks object ownership, read permission and provider metadata. Missing or unverifiable references hold dependent work.
- An absent view declares no desired work. Core removes orphaned future dynamic timers. Signed schedules and owner schedules remain subject to current grants. Core preserves pauses, deletions and delivered occurrences. A conflicting edit requires review.
- A matching completed run acknowledges an intent without sending again. New work needs the current revision, owner, job version, outbox opt-in and grants. Other intents are held. Check `Outbox.inspect`, the provider and current permissions before an explicit retry.
- Limit the view and pending outbox to 512 rows each, 140,000 bytes per JSON result and 145,000 bytes combined. Larger inventories fail recovery. Above 128 distinct file IDs, all file-dependent work needs review.

See [Recover one managed app](../operations/application-recovery.md) for the operator procedure.

## Device uploads

A background session has no browser revision. Before opening the application transaction, call `session.invoke("services.background", "revision", null)` for the authenticated owner. Use the returned positive integer for the outbox intent. Core checks it again at delivery. Never substitute a newer revision on a refused intent.
