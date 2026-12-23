# @envoyos/client

The browser transport that Console, Home and Share use to call Core's API. It holds the connection each atom registry sends through, the typed client for every [`@envoyos/api`](../api/README.md) group, a lighter caller for single JSON endpoints, the shared invalidation keys and resumable uploads.

The package is private and never published. Independent apps call their own API with `@envoyos/sdk/Client` and `@envoyos/sdk/Bootstrap` instead. Nothing here may import server code.

## Connect a registry

Set `apiConnectionAtom` once on the registry before any protected query mounts. Until then every request dies with `ApiConnectionError`. A `Live` connection sends to `origin` with cookies and the CSRF proof. A `Preview` connection sends to the page's own `fetch` under `previewOrigin`, so a preview never reaches the network. `onUnauthorized` runs on each 401, and Console passes the grant's revoke there.

```ts
import { dashboard } from "@envoyos/api/Dashboard"
import * as Connection from "@envoyos/client/Connection"
import * as Endpoint from "@envoyos/client/Endpoint"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { Atom } from "effect/reactivity"

const readHome = Endpoint.make(dashboard.endpoints.home, { baseUrl: "" })

export const homeAtom = Connection.runtime.atom(Endpoint.declared(readHome({}))).pipe(
  Atom.withReactivity(queryKeys.home.list)
)
```

This is how Home reads its desktop ([apps/home/src/atoms/home.ts](../../apps/home/src/atoms/home.ts)). [apps/console/src/lib/atomRegistry.ts](../../apps/console/src/lib/atomRegistry.ts) sets the connection.

## Modules

- [Connection.ts](src/Connection.ts): `apiConnectionAtom`, `LiveConnection`, `PreviewConnection`, `layer`, `runtime`, `previewOrigin` and `connectionOrigin`.
- [Atoms.ts](src/Atoms.ts): `EnvoyosApi`, the operator API with every group, and `EnvoyosApiClient`, its query and mutation atoms over the registry's connection.
- [Endpoint.ts](src/Endpoint.ts): `make` and `group` build callers for JSON endpoints without `HttpApiClient`, so a first screen does not load streaming and multipart support. `declared` turns transport and decode errors into defects. `layerFetch` sends through a given `fetch`.
- [QueryKeys.ts](src/QueryKeys.ts): `queryKeys`. Each resource has `list`, `detail(id)`, `changed(id)` and `invalidate`. `reconnect` invalidates every resource after a live stream may have missed events.
- [Client.ts](src/Client.ts): `workspaceClient(baseUrl, csrf)` for an app prefix's settings and search, and the `credentials` and `authenticated(csrf)` transforms.
- [Uploads.ts](src/Uploads.ts): `upload`, `abortUpload`, `pendingUpload`, `forgetUpload` and `UploadError`. Checkpoints live in `localStorage`, and [UploadDigest.ts](src/UploadDigest.ts) hashes the file in a module worker when it can.

Keep filters and cursors in the request input, not the key. Every filtered list of a resource shares its `list` key, so a mutation can remove a record from any view.

## Test

```sh
pnpm vitest run packages/client
```

## Dependents

Console, Home, Share and `@envoyos/react-host`.
