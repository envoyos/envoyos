# Fixture contract

`@envoyos/fixture-contract` is the HTTP contract of the Alpha and Beta routing fixtures in [fixtures/apps](../apps). It lives outside `@envoyos/api` and `@envoyos/protocol`, so production contracts carry no test routes.

- [Contract.ts](src/Contract.ts): `exampleGroup(id)`, the group each fixture mounts at `/<id>`. `GET` and `POST /example` are public. `/items`, `/items/:id` and `/demo` need the fixture's session cookie. The item routes also accept a paired device's scoped bearer token.
- [Applications.ts](src/Applications.ts): `fixtureApplications(domain)`, the two static apps. Alpha is at `alpha.<domain>` and calls the API host. Beta is at `beta.<domain>` and proxies through `/api`.
- [Client.ts](src/Client.ts): `makeClient(baseUrl)`, the typed browser client the fixture sites use.

The server mounts the group and registers the two apps only with `FIXTURES=true`. `pnpm dev` sets it. Callers are [the fixture module](../../apps/server/src/modules/fixtures/http.ts), the server's [config](../../apps/server/src/config/ServerConfig.ts) and [ingress](../../apps/server/src/platform/http/Ingress.ts), the development edge in [Edge.ts](../../scripts/dev/Edge.ts) and the fixture sites.

Keep the package browser-safe. It depends only on Effect and the SDK, API and protocol contracts.
