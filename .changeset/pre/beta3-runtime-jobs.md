---
"@envoyos/runtime": minor
---

Jobs can be submitted durably, scheduled and run as replayable steps.

- `Worker.Work` now takes the handler's error type first: `Work<R>` becomes `Work<E, R>`, and `Worker.run` keeps both.
- `@envoyos/runtime/Outbox` commits a job submission in the same SQL transaction as the domain change. Append `Outbox.migration` to the app's migrations, call `enqueue` inside the transaction and run `Outbox.run` in the worker scope. `inspect`, `retry`, `once` and `prune` cover review, replay-safe local effects and cleanup.
- `@envoyos/runtime/Workflow` runs replayable steps inside a worker: `step`, `deduplicated`, `external` and `delayUntil`. A step that cannot finish fails with `StepFailure`.
- `Jobs.schedule` delivers a job once at a UTC instant, and `Jobs.recurring` registers a calendar or interval schedule. `previewSchedule`, `replaceSchedule`, `inspectSchedule` and `cancelSchedule` manage them.

Affected: `@envoyos/runtime/Worker#Work`.
