# Server tests

Run commands at the repository root. Pick the smallest suite that can observe the behavior you changed.

| Command                 | What it checks                                                                                              |
| ----------------------- | ----------------------------------------------------------------------------------------------------------- |
| `pnpm test:unit`        | [Rules](unit) such as host ownership and schedule calculations                                              |
| `pnpm test:integration` | [Composed services](integration), including route decoding, provider responses, and OpenAPI                 |
| `pnpm test:http`        | [Loopback HTTP](e2e), including request limits and cross-origin policy                                      |
| `pnpm test:database`    | [Persistence](database) against one PostgreSQL cluster per worker in Docker, with a fresh database per file |
| `pnpm test:browser`     | [Browser journeys](../../e2e/README.md) through the real edge                                               |

`pnpm test` includes the first three suites. Run database and browser checks separately. Keep deterministic inputs in [fixtures](fixtures) and resource acquisition and cleanup in [setup](setup).

## Run one case

```sh
pnpm exec vitest run apps/server/test/e2e/Ingress.test.ts
```

Use this suite for changes to host routing. If it passes but the browser receives an unexpected response, check the [edge routing tests](../../e2e/specs/Routing.spec.ts). They exercise the proxy as well as the application.

Run database files with `pnpm exec vitest run --config vitest.database.config.ts <file>`; the [cluster setup](setup/Clusters.ts) only runs under that config. A setup failure reports `DatabaseSetupError` with the failing step, exit code and the end of stderr.
