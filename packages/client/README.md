# Browser client

Browser applications use this package to call the platform API, manage cached queries and respond to live changes. Start with the API origin for the active installation and the current session.

Use `workspaceClient(baseUrl, csrf)` for settings and search, and `EnvoyosApiClient` from [Atoms.ts](src/Atoms.ts) for every other operation. `credentials` and `authenticated(csrf)` attach the browser cookie and the CSRF proof. Use `upload` from [Uploads.ts](src/Uploads.ts) for resumable uploads. Fixture apps build their client with `makeClient` from [`@envoyos/fixture-contract/Client`](../../fixtures/contract/src/Client.ts).

## Refresh a run after cancellation

Use the system API for Console runs. Reserve `workspaceClient(baseUrl, csrf)` for settings and search on the application prefix. Attach the corresponding keys to the list, detail and successful mutation.

```ts
import { queryKeys } from "@envoyos/client/QueryKeys"

const listKeys = queryKeys.runs.list
const detailKeys = queryKeys.runs.detail(runId)
const changedKeys = queryKeys.runs.changed(runId)
```

Keep filters and cursors in the request inputs. All filtered run lists share the list key so a cancellation can remove a run from an active-only view.

## Where to make changes

[Client.ts](src/Client.ts) holds the workspace client and the credential transforms for the [HTTP contracts](../api/README.md). [Atoms.ts](src/Atoms.ts) provides reactive access to every operation.

When a mutation changes a resource, use [QueryKeys.ts](src/QueryKeys.ts) to invalidate the affected lists and details. [Live.ts](../react/src/Live.ts) handles live updates. Keep the active grant in the [React runtime](../react/README.md) so switching accounts also changes the query registry.

## Check the result

Open the same run in two windows. Cancel it in one. The list and detail should update in that window as soon as the mutation succeeds. The other window should refresh when it receives the live change.
