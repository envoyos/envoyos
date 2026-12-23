# @envoyos/api

The `HttpApi` contracts of Core's HTTP API: every group, endpoint, payload, error and authentication middleware. The server implements each group, and the browser apps build their clients from the same definitions, so a route's shape has one owner.

The package is private and never published. It depends on [`@envoyos/protocol`](../protocol/README.md) for the payload schemas and on `@envoyos/sdk/Errors` for the error classes. Independent apps do not use it.

## Modules

Import a module by its file name: `@envoyos/api/<Name>` maps to `src/<Name>.ts`. There is no root import, so a page loads only the groups it calls.

- [Api.ts](src/Api.ts): the owner `system` group and `sessionGroup(app)`.
- [Contract.ts](src/Contract.ts): `ingressErrors` and `operationErrors`, which every endpoint declares, `cursorPage` and `pageCursor` for paged lists, and `Uuid`.
- [Security.ts](src/Security.ts): the middleware contracts (`OwnerSession`, `MemberSession`, `FreshSignIn`, `ShareGrant`, `WorkerBearer`, `DeviceBearer`, `SignedRelay`, `IdentityGate` and `Public`), the services they provide, and the `Surface` and `HomeOrigin` annotations. [apps/server/src/platform/http/Security.ts](../../apps/server/src/platform/http/Security.ts) implements them.
- [Bootstrap.ts](src/Bootstrap.ts) and [Overview.ts](src/Overview.ts): the startup reads of Home and Console, kept apart so a first download carries only those schemas.
- One module per domain, such as [Storage.ts](src/Storage.ts), [Workflows.ts](src/Workflows.ts), [Integrations.ts](src/Integrations.ts), [Identity.ts](src/Identity.ts), [AccessManagement.ts](src/AccessManagement.ts) and [Notifications.ts](src/Notifications.ts).

Some groups are mounted once per app, under the app's prefix and session cookie. Their constructors take the app id: `storageGroup` and `libraryGroup` in Storage, `liveGroup` in Live, `workspaceGroup` in Settings, `submissions` and `applicationRuns` in Workflows, `pushGroup` in Notifications, `browserGroup` in BrowserTelemetry, `applicationAI` in Intelligence, and `forApplication` in Agents and Integrations.

```ts
import { storageGroup } from "@envoyos/api/Storage"
import { HttpApi } from "effect/http-api"

const NotesApi = HttpApi.make("notes").add(storageGroup("notes"))
```

## Add an endpoint

1. Add it to the group that owns the resource. Declare its method, path, params, payload, success and `error` with `operationErrors` or a neighbor's list.
2. Give the group a middleware from `Security.ts`, so the endpoint states who may call it.
3. Annotate a session group with `Surface` to name its cookie: an app id, `system`, `share` or `family` (Home). Session middleware adds no OpenAPI security scheme, so name the cookie in the group's `OpenApi.Description` too.
4. Annotate an endpoint Home calls on the API host with `HomeOrigin`. The server builds Home's CORS allowlist from that annotation.
5. Implement it in the matching module under [apps/server/src/modules](../../apps/server/src/modules), in the same change.

## Test

```sh
pnpm vitest run apps/server/test/integration/Api.test.ts
```

[Api.test.ts](../../apps/server/test/integration/Api.test.ts) checks the OpenAPI document and the access rules of every route. To read the reference, run `pnpm dev` and open `/docs` or `/openapi.json` on the API origin. Both exist only with `OS_DEVELOPER_TOOLS=true` or `FIXTURES=true`, and answer 404 otherwise.

## Dependents

[`@envoyos/client`](../client/README.md), `@envoyos/react-host`, `apps/server`, Console, Home, Share, `apps/cli`, `apps/worker` and `fixtures/contract`.
