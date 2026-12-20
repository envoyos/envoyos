# Define and run an agent

Sign in as the owner. Start with a [model profile](ai.md) that supports structured output. Provision the [credential vault](../platform/identity.md) before granting tools. Each run uses a versioned policy, a spending limit and a list of allowed tools. A pending review survives a server restart.

The workflow cluster receives only the run ID and step generation. Workers load encrypted task state from the application database and recheck permissions before each step.

## Create an agent in Console

Open **Intelligence** > **Agents** > **New agent**. Select the app and choose a template or **Create custom agent**. Enter a unique name for your own reference. Review the instructions before sharing any tools.

Choose a role assigned in **Model access**. The model must support structured output and the selected privacy level. Check each tool and destination you want the agent to use. Set the spending cap in USD, then choose **Create agent**. The initial settings allow $0.05 per run, five turns and two minutes. New agents run on request and retain encrypted state for one day after the deadline.

Use the row menu to edit or revoke an agent. Each edit replaces the current revision. A template update never changes a saved policy.

## Offer a template

Add `agents` to the signed SDK manifest. Request `agents.run` and `intelligence.use`. Request `connections.execute` if you suggest tools.

```json
{
  "agents": [{
    "name": "inbox-digest",
    "description": "Summarize unread mail",
    "instructions": "Group unread messages by sender and flag deadlines.",
    "operations": ["google.gmail.messages.list"]
  }]
}
```

The owner can see eligible apps and templates at `GET /system/agents/setup`. Installation alone creates no agent. Each operation needs a separate binding approval.

## Define a policy

Use the system session and its CSRF proof. POST a body like this to `/system/agents` after registering the application and configuring its model.

```json
{
  "app": "alpha",
  "definition": {
    "name": "daily-report",
    "instructions": "Summarize the task. Cite sources and flag missing evidence.",
    "profile": "local",
    "privacy": "private",
    "memory": false,
    "skills": [],
    "grants": [],
    "maxTurns": 5,
    "maxTools": 2,
    "maxCost": 50000,
    "maxTokens": 512,
    "timeout": 600000,
    "retention": 86400000
  }
}
```

Save the returned ID and revision. To edit the policy, include `previous` with its current `id` and `revision`. Replacing or revoking a policy invalidates outstanding authority. To revoke it, POST its revision to `/system/agents/:id/revoke`.

- `maxCost` uses millionths of a US dollar. The example caps model spending at $0.05. App and owner budgets still apply. External tool services may bill separately.
- `timeout` and `retention` use milliseconds. The deadline covers all turns and waits. The scheduler erases encrypted run state after the deadline plus retention. It retains status, step references and usage metadata.
- The runtime pins the selected model revision after the first turn. It captures skill and instruction revisions at submission. Each turn can request one tool. Leave one turn for the answer.
- Memory is off by default. Only private inference can opt in. Runs receive approved, unexpired memories in scope. A deleted, expired or changed memory invalidates the original run's authority. Restricted input requires interactive authorization, so unattended agents cannot process it.
- Tool results and retrieved references are untrusted input. A model can propose an operation only within its allowed list. An empty list means no tools.

## Run and inspect

Read `GET /<app>/agents` with the application session. POST a unique `key`, the current `revision` and a `task` to `/<app>/agents/:id/run`. A duplicate request returns its original ID. A different request using the same key fails. An optional `grants` list can narrow the policy for one run.

If every model is rate limited or unavailable, the turn returns to `queued` and retries after 30 seconds, then 60 and 120, under a new ledger key. Those attempts cost nothing. A fourth failure, or any failure that may have been charged, fails the run. A worker that stops after a model call cannot replay the turn, because the gateway keeps no responses. The run then fails with `Conflict`. Check the ledger for its charge before you resubmit.

Use `GET /<app>/agents/runs/:id` for status and the completed answer. Subscribe to live hints for the `agent` resource and refetch on changes. Releasing the answer rechecks the original policy, memory and binding permissions, including every contributing child. Expired answers become unavailable.

The system session can read `/system/agents`, `/system/agents/runs` and `/system/agents/runs/:id`. Only system listings include policy instructions. In the operator shell, use `pnpm agents list`, `pnpm agents runs` and `pnpm agents inspect <id>`. Inspection may display private output.

## Grant and review a tool

Choose an active [binding](../connections/integrations.md) from the same application. Each grant specifies its ID in `binding`, its exact `revision`, the discovered `target` and one permitted `operation`. Bindings, model proposals and MCP sessions share the same execution registry.

A worker encrypts the proposed arguments before dispatch. A sensitive operation pauses at `waiting_approval`. Use its receipt ID to review the exact arguments in `GET /system/executions/:id/review`. Submit the reviewed digest and your decision to `POST /system/executions/:id/decision`. The worker resumes an approved request itself. If the remote outcome is unknown, verify it before recording `confirmed` or `absent` in the execution ledger.

Cancel with `POST /<app>/agents/runs/:id/cancel`, the equivalent system route or `pnpm agents cancel <id>`. Cancellation fences future steps and late results. It cannot take back a request already sent. Use `pnpm agents stop` to cancel every outstanding run and pause admission for the owner across environments. `pnpm agents resume` reopens admission. The HTTP equivalent is `POST /system/agents/stop` with `paused` set to true or false.

## Delegate and automate

Add `children` to the policy for a fixed sequence of up to eight approved child definitions. Each entry needs `agent`, `revision` and `task`. Set `parallelism` between one and four. One executes children sequentially. Larger values allow independent work in parallel. The parent receives answers in declaration order. Children cannot delegate further, enable memory the parent lacks, change privacy or acquire more tools. Their maximum costs come out of the parent's budget before any call starts. A failed child stops the tree.

For automatic runs, include `automaticTask` and a `schedule` or `event`. Schedules accept the [workflow](../execution/workflows.md) recurrence rules. A missed interval produces one catch-up run. Events use a registered name in the storage, fixture, application, webhook, workflow report or sync families. Each run receives the event's resource reference, never the entire event payload. The trigger runs with the original app permissions and no interactive verification.

Each matching publication queues a reference for the active policy revision. The scheduler submits the run and removes the reference in one transaction. Events can commit out of order. Paused agents keep pending references until the source events are pruned. Editing or revoking the policy stops the old revision from starting new runs.

If a tool binding expires, changes or is revoked, the next trigger records one failed run in **Agent runs** and pauses automatic work for that revision. Check its reason, review the tool grants and save a new revision to resume. The new revision does not inherit pending events. Resubmit any missed work manually. Temporary connection failures leave the event pending and retry it with backoff, from 30 seconds up to one hour. A failing event does not hold back later ones. After five failed attempts the event is dropped and the revision pauses with a failed run, as above.

## Installed applications

Grant `agents.run` and `intelligence.use` to the installation. Use the installation ID when assigning roles. Tool calls also require `connections.execute` and a current binding. Review the definition revision, input class, limits and tools before submitting. The SDK exposes the run status, answer, cost and step history without exposing the owner's instructions.

Use the application pause control to stop work for one application. The owner stop switch covers every application. Inspect the run timeline and any pending approvals before resuming.
