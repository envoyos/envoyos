# @envoyos/agents

Private. Agent definitions and durable agent runs. A run alternates model turns and tool calls under the policy the owner approved. Each step is leased, so a worker can resume a run after a restart from its encrypted checkpoint. Server only. Its tables live in the `agents` schema ([Schema.ts](src/Schema.ts)) and the `library` schema ([library/Schema.ts](src/library/Schema.ts)).

The owner saves a definition through `POST /system/agents`. An app starts a run through `POST /<app>/agents/:id/run` with a `key`, the definition `revision` and a `task`. Schedules and events can also start runs. The routes are in [packages/api/src/Agents.ts](../../packages/api/src/Agents.ts) and [the server agents module](../../apps/server/src/modules/agents/Http.ts).

## Modules

- [Definitions.ts](src/Definitions.ts): `save`, `revoke`, `current` and `children`. A new revision invalidates outstanding grants. A child definition cannot widen permissions, change privacy or delegate again. Disabling an agent cancels its authority, even for writes the owner already approved.
- [Submission.ts](src/Submission.ts): `submit` records a run and its approved children in one idempotent transaction, with fixed per-child budgets.
- [Runner.ts](src/Runner.ts) and [execution/](src/execution): the scheduler stages and the worker workflow. [Queue.ts](src/execution/Queue.ts) leases one step at a time and fences it by generation. [Turn.ts](src/execution/Turn.ts) runs one model turn, which ends in an answer or one tool intent. [Triggers.ts](src/execution/Triggers.ts) admits scheduled and event runs.
- [Tools.ts](src/Tools.ts): one tool registry for agent runs and scoped MCP sessions. `authorize` rechecks every target before a checkpoint is released or a tool is dispatched.
- [Operations.ts](src/Operations.ts): operations other apps provide, used as tools. The agent's app needs the `apps.call` grant and a granted link to that operation version. Each call runs as a provider job, and a write waits for the owner's approval.
- [State.ts](src/State.ts): checkpoint authority and encrypted state. Tool arguments and results stay inside the checkpoint. Events carry only an opaque run ID.
- [Runs.ts](src/Runs.ts): owner and app views, `cancel` (with children and the provider runs they wait on) and `stop`, the emergency stop for every outstanding run.
- [library/Context.ts](src/library/Context.ts) and [library/Memory.ts](src/library/Memory.ts): versioned owner instructions, and memories the owner confirms, with encrypted bodies.
- [Retention.ts](src/Retention.ts) and [Purge.ts](src/Purge.ts): run history retention and app purge.

Model calls go through `@envoyos/ai`. Connected-account tools go through `@envoyos/integrations`.

## Test

These need Docker:

```sh
pnpm test:database apps/server/test/database/Agents.test.ts apps/server/test/database/AgentTools.test.ts
pnpm vitest run apps/server/test/unit/Agent.test.ts
```

The server and `@envoyos/mcp` depend on it.
