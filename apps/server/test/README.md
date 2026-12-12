# Server tests

Use the lowest layer that observes the promised behavior. Run all Vitest projects with `pnpm test`.

| Command                 | Directory      | Responsibility                                                                 |
| ----------------------- | -------------- | ------------------------------------------------------------------------------ |
| `pnpm test:unit`        | `unit/`        | Exercise pure rules such as host ownership.                                    |
| `pnpm test:integration` | `integration/` | Compose Effect routes and exercise contract decoding, access and OpenAPI.      |
| `pnpm test:http`        | `e2e/`         | Use a loopback listener to check HTTP boundaries such as CORS and byte limits. |

Keep deterministic inputs in `fixtures/` and resource acquisition and cleanup in `setup/`. The HTTP boundary suite substitutes the downstream responder. Browser journeys exercise the real API, reverse proxy and assets together. Keep those under `apps/e2e/`.
