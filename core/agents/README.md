# Agents

An agent run combines model calls and tool calls under an approved policy. A worker can resume a saved run after a restart without keeping the conversation in memory.

## Run an agent with a tool

1. Configure a profile that supports structured output. Give the agent access to the required tools and unlock the credential vault for tools that use connected accounts.
2. Submit the example in [agent policies](../../docs/intelligence/agents.md) to `POST /system/agents` with an owner session and CSRF header.
3. Using the app session, send a unique `key`, the returned `revision` and a `task` to `POST /<app>/agents/:id/run`. Reuse the key only when retrying the same request.
4. Follow the run in Console under Agent runs. If it pauses for approval, review the tool arguments before allowing it to continue.

## Where to make changes

A submission records the run and its approved children in one transaction. [Runner.ts](src/Runner.ts) advances one model or tool step per lease. [State.ts](src/State.ts) checks authority before resuming encrypted checkpoints.

Change shared agent and MCP tool permissions in [Tools.ts](src/Tools.ts). Use [Runs.ts](src/Runs.ts) for cancellation and emergency stops.

## Check the result

If a run stops after approval, check the current grant and model assignment. Approval records a decision about a specific call. A later revocation still prevents that call.

See [agent policies](../../docs/intelligence/agents.md) and the [behavior checks](../../apps/server/test/database/Agents.test.ts).
