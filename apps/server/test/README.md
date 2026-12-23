# Server tests

Run every command at the repository root. Pick the smallest lane that can observe the behavior you changed.

| Command                 | Lane                       | What it checks                                                           |
| ----------------------- | -------------------------- | ------------------------------------------------------------------------ |
| `pnpm test:unit`        | [unit](unit)               | Rules with no I/O, such as origin checks, schedules and proofs           |
| `pnpm test:integration` | [integration](integration) | Composed services: the API contract, provider responses, live updates    |
| `pnpm test:http`        | [e2e](e2e)                 | The server over loopback HTTP: host routing, request limits, CORS        |
| `pnpm test:database`    | [database](database)       | Persistence and authorization against real PostgreSQL and object storage |
| `pnpm test:browser`     | [apps/e2e](../../e2e)      | Whole browser journeys through the edge                                  |

The first three lanes are the `server-unit`, `server-integration` and `server-e2e` projects in [vitest.config.ts](../../../vitest.config.ts). They need no services, and `pnpm test` includes them. The database lane has its own [config](../../../vitest.database.config.ts), which also runs [packages/runtime/test/database](../../../packages/runtime/test/database).

## Run one file or case

```sh
pnpm exec vitest run apps/server/test/e2e/Ingress.test.ts
pnpm exec vitest run --config vitest.database.config.ts apps/server/test/database/CrossAppSecurity.test.ts -t "impostor"
```

A database file runs only under `vitest.database.config.ts`, because the cluster setup is its global setup.

## How the database lane works

- It needs a local Docker socket. [Clusters.ts](setup/Clusters.ts) refuses a remote context or `DOCKER_HOST`, because it prunes containers and volumes that a killed run left behind.
- Each Vitest worker gets its own PostgreSQL cluster, up to four. The setup runs the migrations once per cluster into a template database.
- Each test file gets a fresh `workspace` database cloned from that template. [Postgres.ts](setup/Postgres.ts) provides it as `Postgres.layer`. Use `Postgres.storage` for a file that also needs object storage: it empties the cluster's SeaweedFS bucket first.
- `inRuntime(effect, at)` runs a case in the file's runtime with the test clock set to `at`.
- The owner table holds one row. `freshOwner` in [Owner.ts](fixtures/Owner.ts) replaces the owner for each case. Rows of earlier owners stay, so a pass that runs across owners, such as `tick` or `expire`, still sees them.
- Files on one worker share evaluated modules (`isolate: false`). Keep fixtures free of module-level mutable state.

A setup failure reports `DatabaseSetupError` with the failing step, its exit code and the end of stderr.

## Fixtures and setup

[fixtures](fixtures) holds deterministic inputs and fakes, such as owners, grants, installed sessions and providers. [Model.ts](fixtures/Model.ts) is a loopback model provider whose model names choose failures. It gives the same embedding vectors as the browser suite's `ModelReceiver.mjs`. [setup](setup) acquires and releases resources: the clusters, the per-file database and, in [Http.ts](setup/Http.ts), the server's HTTP app with test services.
