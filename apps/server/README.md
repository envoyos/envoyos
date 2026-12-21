# API server

The server hosts the platform API and authorizes installed application calls. [main.ts](src/main.ts) loads the deployment configuration. [Runtime.ts](src/Runtime.ts) assembles services for the selected role and imports only that role's modules: [Platform.ts](src/Platform.ts) for the API, [roles/Worker.ts](src/roles/Worker.ts) for execution, [roles/Scheduler.ts](src/roles/Scheduler.ts) for scheduled tasks and [roles/Recovery.ts](src/roles/Recovery.ts) for a restore.

| Change                        | Start here                                                                                                                        |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Register a product            | [Signed installation](../../docs/operations/applications.md) and [application boundaries](../../docs/development/applications.md) |
| Check host and request policy | [HTTP ingress](src/platform/http/Ingress.ts)                                                                                      |
| Change a public endpoint      | [API contracts](../../packages/api/README.md) and the matching [module](src/modules)                                              |
| Change a table                | [Database guide](../../docs/platform/database.md) and [migrations](drizzle)                                                       |

The image runs a bundle, not `tsc` output. [Bundle.ts](scripts/Bundle.ts) builds one file per entry point into `bundle/`, with shared code and on-demand providers as chunks and `sharp` copied into `bundle/node_modules`. Run `pnpm --filter @envoyos/server bundle` and start with `node apps/server/bundle/main.js`.

Run `pnpm dev` at the repository root for local HTTPS and dependencies. Choose a [test suite](test/README.md) that exercises the behavior you changed.

## Follow a request

1. Start the [development stack](../../docs/development/README.md). Use the API origin printed by the command and open `/docs` to inspect the running contract.
2. Pick an enabled app and follow one endpoint from its schema to its module. Check the accepted host and session before debugging the database call.
3. For a new write, verify both the success response and what a subsequent read returns. Use a database test for transaction behavior and a loopback test for HTTP policy.

## Diagnose missing routes

Check the deployment status, origin and grants with `envoyos app list` and Console. App endpoints run on the app origin. If work is accepted but never finishes, check which runtime roles are running and inspect the job in Console before retrying it.
