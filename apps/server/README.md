# API server

`@envoyos/server` is Core's server process. It serves the platform API on `api.<domain>`, authorizes calls from installed apps, runs background work and handles restores. The package is private. It ships as the `server` image.

## Roles

[main.ts](src/main.ts) reads the settings and storage. [Runtime.ts](src/Runtime.ts) checks the database schema, then starts the role in `ROLE`. Each role loads only its own modules, so a worker never loads the HTTP API.

| `ROLE`      | Runs                                                                                            |
| ----------- | ----------------------------------------------------------------------------------------------- |
| `all`       | The API and the execution side, in one process. This is the default.                            |
| `api`       | The HTTP API: [Platform.ts](src/Platform.ts) and [roles/Api.ts](src/roles/Api.ts).              |
| `worker`    | The workflow engine, the run executor and agents: [roles/Worker.ts](src/roles/Worker.ts).       |
| `scheduler` | Durable background jobs as one cluster singleton: [roles/Scheduler.ts](src/roles/Scheduler.ts). |
| `recovery`  | Only the HTTP surface a restore needs: [roles/Recovery.ts](src/roles/Recovery.ts).              |

## Where code lives

- [modules](src/modules): one folder per domain, such as `identity`, `storage`, `events`, `workflows`, `ai` and `integrations`. Each holds the HTTP handlers and server-side wiring. The domain rules live in the matching `core/*` package, and the endpoint contracts in [@envoyos/api](../../packages/api).
- [platform/http](src/platform/http): request admission. [Ingress.ts](src/platform/http/Ingress.ts) checks the host and origin, and [Security.ts](src/platform/http/Security.ts) holds the session middleware.
- [config](src/config): settings read through `Config`, one file per area.
- [operator](src/operator): the trusted commands behind `envoyos operator` and `pnpm operator`.
- [modules/fixtures](src/modules/fixtures): the routing fixture routes. They load only with `FIXTURES=true`.
- [drizzle](drizzle): Core's migrations. The schemas live in `core/*/src/**/Schema.ts`, as [drizzle.config.ts](../../drizzle.config.ts) lists. [drizzle-fixtures](drizzle-fixtures) holds the fixture tables. [drizzle-handwritten](drizzle-handwritten) holds the SQL each baseline appends to what Drizzle generates.

The other files in `src` are one-shot entry points: [Migrate.ts](src/Migrate.ts), [Bootstrap.ts](src/Bootstrap.ts), [Healthcheck.ts](src/Healthcheck.ts), [Operator.ts](src/Operator.ts), [ProviderProbe.ts](src/ProviderProbe.ts), [RecoverOwner.ts](src/RecoverOwner.ts), [Search.ts](src/Search.ts) and [Storage.ts](src/Storage.ts).

## Run it

`pnpm dev` at the repository root starts the database, storage and edge, then runs this server from source with `--watch`. Open `https://api.os.localhost:<port>/docs` for the API reference. The server serves it, with `/openapi.json`, only when developer tools are on or `FIXTURES=true`, because it lists operator and recovery routes. See [scripts](../../scripts/README.md#local-stack) for the flags.

The image runs a bundle, not `tsc` output. [Bundle.ts](scripts/Bundle.ts) builds one file per entry point into `bundle/` and copies `sharp` into `bundle/node_modules`:

```sh
pnpm --filter @envoyos/server bundle
pnpm start
```

`pnpm start` runs `apps/server/bundle/main.js`. It needs the same settings the image gets.

## Test

See [test/README.md](test/README.md). Unit, integration and HTTP tests need no services. Database tests need Docker.
