# @envoyos/workflows

Core's durable job engine. It accepts runs, admits them under capacity and authority checks, dispatches attempts to local runners, installed-app workers and paired machines, and records every attempt. A run can wait for approval or a signal, and it resumes from its checkpoint after a worker exits. The package also owns schedules, app timers, tool flows and the retention of run history.

Run state lives in the `workflows` PostgreSQL schema ([Schema.ts](src/Schema.ts)). Effect Workflow execution uses a separate engine database (`ENGINE_DATABASE_URL`, or the `engine` role with `ENGINE_PASSWORD_FILE`). [engine/Cluster.ts](src/engine/Cluster.ts) refuses to start when that connection points at the wrong database or role.

## Modules

Submission and authority:

- [Runs.ts](src/Runs.ts): `submit` commits a validated run and returns the original row for an identical replay. `cancel`, `retry`, `page`, `inspect` and `pendingWork` serve operators.
- [Jobs.ts](src/Jobs.ts): Core's versioned job definitions and their admission policy. They are `search.repair`, `report.generate`, `image.checksum` and `demo.echo`.
- [Installed.ts](src/Installed.ts): runs submitted by installed apps. Each run carries the proof it was submitted under: a schedule, an event, an automation, a tool, an app call, an intent, an agent, Telegram or Home.
- [Authority.ts](src/Authority.ts): access checks at submission, dispatch and resumption.

Dispatch and execution:

- [Queue.ts](src/Queue.ts): priority order, capacity reservation and dispatch recovery. [DispatchPolicy.ts](src/DispatchPolicy.ts) sets the first status. A machine job starts in `waiting_capacity` and waits for a paired worker, not in `queued`.
- [Attempts.ts](src/Attempts.ts) and [Journal.ts](src/Journal.ts): local attempts, checkpoints and leased steps. [Engine.ts](src/Engine.ts) runs them on Effect Workflow.
- [Leases.ts](src/Leases.ts): fenced claims for installed-app workers authenticated by an installation credential. [leases/Proofs.ts](src/leases/Proofs.ts) checks the submission proof again on every handoff. [leases/Recovery.ts](src/leases/Recovery.ts) closes attempts whose lease expired or whose installation changed.
- [Machines.ts](src/Machines.ts) and [machines/Access.ts](src/machines/Access.ts): checksum work on [paired machines](../../apps/worker/README.md) and their enrollment and capacity.
- [WorkerPolicies.ts](src/WorkerPolicies.ts): per-installation admission, dispatch windows and emergency stops.
- A run whose external effect is uncertain, or whose abandoned attempts failed 3 recovery passes in a row, moves to `reconciling`. The owner resolves it with `signal` in [Approvals.ts](src/Approvals.ts) for a local run, or with `resolveJournal` in [Reconciliation.ts](src/Reconciliation.ts) for an installed-app step. Only a verified absence allows a resend.
- [Restore.ts](src/Restore.ts): closes old leases before an app's database is swapped and rebuilds only its future work.

Approvals, schedules and tool flows:

- [Approvals.ts](src/Approvals.ts): decisions and signals bound to the exact run input. A changed input needs a new approval.
- [Schedules.ts](src/Schedules.ts) creates, edits and triggers schedules. [scheduling/Tick.ts](src/scheduling/Tick.ts) submits due occurrences. [scheduling/Recurrence.ts](src/scheduling/Recurrence.ts) holds the civil-time rules. [scheduling/Declarations.ts](src/scheduling/Declarations.ts) reconciles an app's signed schedules after install. [scheduling/Timers.ts](src/scheduling/Timers.ts) serves app timers.
- [ToolFlows.ts](src/ToolFlows.ts) and [ToolRunner.ts](src/ToolRunner.ts): owner-controlled sequences of reviewed tool calls, one step per tick.
- [Retention.ts](src/Retention.ts): retention targets for runs, occurrences, tool runs and step content.

## Tests

```sh
pnpm vitest run apps/server/test/unit/Schedules.test.ts apps/server/test/unit/Proofs.test.ts
pnpm test:database apps/server/test/database/Workflows.test.ts apps/server/test/database/WorkflowApprovals.test.ts
```

`WorkflowAuthorization`, `WorkflowManagement`, `Schedules`, `Machines` and the `Installed*` files in the same folder cover the rest. `pnpm test:database` starts PostgreSQL clusters in Docker. The package has no tests of its own.

## Used by

`apps/server`: the [workflows module](../../apps/server/src/modules/workflows), the worker and scheduler roles and the operator commands. [@envoyos/agents](../agents/README.md), [@envoyos/mcp](../mcp/README.md), [@envoyos/notifications](../notifications/README.md), [@envoyos/recovery](../recovery/README.md) and [@envoyos/operations](../operations/README.md) submit runs or read run state.
