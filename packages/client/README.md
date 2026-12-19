# Browser client

Browser applications use this package to call the platform API, manage cached queries and respond to live changes. Start with the API origin for the active installation and the current session.

Use `sessionClient(baseUrl)` to read the actor and CSRF proof. The base URL includes the app or system prefix. Only fixture apps need `makeClient`.

Call `registerPush` during a user gesture. Handle browser failures by matching `PushError.reason`. API failures keep their HTTP tags. Add `?console=<Console origin>` to the worker URL. The app worker then opens that Console’s Inbox when an alert is clicked.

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

[Client.ts](src/Client.ts) constructs typed browser clients for the [HTTP contracts](../api/README.md). [Atoms.ts](src/Atoms.ts) provides reactive access to those operations.

When a mutation changes a resource, use [QueryKeys.ts](src/QueryKeys.ts) to invalidate the affected lists and details. [Live.ts](../react/src/Live.ts) handles live updates. Keep the active grant in the [React runtime](../react/README.md) so switching accounts also changes the query registry.

## Check the result

Open the same run in two windows. Cancel it in one. The list and detail should update in that window as soon as the mutation succeeds. The other window should refresh when it receives the live change.
