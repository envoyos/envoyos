# @envoyos/react

React bindings for EnvoyOS browser apps, built on Effect Atom. One runtime holds the queries, mutations and live streams of one signed-in grant, and route loaders and screens share it. The package brings no UI. Pair it with [@envoyos/ui](../ui/README.md) or with your own components.

Apps made with `envoyos create app` already depend on it.

## Install

```sh
pnpm add @envoyos/react @envoyos/sdk effect @effect/atom-react react react-dom
```

The peers are `effect` and `@effect/atom-react` in `>=4.2.1 <4.3.0`, and `react` and `react-dom` at exactly 19.3.1.

## Read and write through one runtime

```tsx
import { QueryResult, useMutation, useQuery } from "@envoyos/react/Requests"
import { createRuntime } from "@envoyos/react/Runtime"
import { Effect, Schema } from "effect"
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http"
import { createRoot } from "react-dom/client"

const Entry = Schema.Struct({ id: Schema.String, text: Schema.String })

const listEntries = (filter: string) =>
  HttpClient.get("/api/entries?filter=" + filter).pipe(
    Effect.flatMap(HttpClientResponse.schemaBodyJson(Schema.Array(Entry)))
  )

const saveEntry = (text: string) =>
  HttpClient.execute(HttpClientRequest.post("/api/entries").pipe(HttpClientRequest.bodyJsonUnsafe({ text })))

const runtime = createRuntime({ app: "journal", principal: "local", grantRevision: "local" })
const entries = runtime.query("entries", listEntries)("all")
const save = runtime.mutation(saveEntry, [entries])

function Journal() {
  const { result } = useQuery(entries)
  const write = useMutation(save)

  return (
    <QueryResult result={result} pending={<p>Loading</p>} failure={() => <p>Couldn't load entries.</p>}>
      {(list) => (
        <>
          <ul>{list.map((entry) => <li key={entry.id}>{entry.text}</li>)}</ul>
          <button type="button" onClick={() => write.submit("Hello")}>Add entry</button>
        </>
      )}
    </QueryResult>
  )
}

createRoot(document.getElementById("root")!).render(
  <runtime.Boundary denied={<p role="alert">Your access changed. Reload the page.</p>}>
    <Journal />
  </runtime.Boundary>
)
```

- `runtime.query(resource, read)` returns a family keyed by a string. A route loader can yield `entries.preload` to start the same read before the screen mounts.
- `runtime.mutation(write, queries)` refreshes the listed queries after a successful write. A failed write leaves them alone. Use `write.submitExit(input)` when a form must wait for the typed outcome.
- `useLiveQuery(query, { baseUrl })` also refreshes the query when the app's `/live` stream announces a change or reconnects.

## Scope the runtime to a grant

In an installed app, read the browser session first. The starter reads `/auth/session` and decodes it with `BrowserSession` from `@envoyos/sdk/Installation`. Then pass it to `createRuntime` with `principal: session.actor.id` and a `grantRevision` that changes when the grant changes. `createRuntime` throws when the session's actor is not the principal.

Call `runtime.revoke()` on sign-out or when the grant changes. It interrupts pending work, disposes the registry and renders the boundary's `denied` fallback. Make a new runtime for the next grant. A live stream that reports revocation calls it for you.

`useSession()` returns the session, or `undefined` in an app running without an account. `useCapability(name)` returns the availability passed in `capabilities`, and `NotConfigured` for a name it lacks. These hooks only shape the display. The server must authorize every request.

## Entry points

- `@envoyos/react/Runtime`: `createRuntime`, `httpRuntime`, `useSession`, `useCapability`, `launchMark`, and the Effect Atom hooks `useAtomValue`, `useAtomSet`, `useAtomMount` and `useAtomRefresh`.
- `@envoyos/react/Requests`: `useQuery`, `useLiveQuery`, `useMutation` and the `QueryResult` component.
- `@envoyos/react/Live`: `subscribe` opens the app's live stream, `useLive` watches it from a component, and `liveSourceAtom` lets a preview replace the stream.
- `@envoyos/react/References`: `make`, `useReference`, `appResolve` and `view` resolve cross-app references into chip states.
- `@envoyos/react/Preferences`: `PreferenceContext` and `usePreference` bind controls to display settings the app stores.
- `@envoyos/react/TablePreferences`: `useTablePreferences(view)` keeps a table's sort order and hidden columns as preferences.
- `@envoyos/react/Sync`: `replica` keeps an offline copy in IndexedDB, and `useReconnect` retries on focus and reconnect.
- `@envoyos/react/Access`: `useChoice` selects a grant by ID, and `useDisclosure` binds consent for external processing to one draft.
- `@envoyos/react/Branding`: `installation`, `launcher`, `origins` and `brandImageAt` read the installation's public metadata.
- `@envoyos/react/Browser`: `useNow(interval)` and `useOnline()`.

## Show references to other apps

```tsx
import { appResolve, make, useReference } from "@envoyos/react/References"
import type { Reference } from "@envoyos/sdk/Resource"
import { ReferenceChip } from "@envoyos/ui/reference-chip"

declare const csrf: string

const references = make(appResolve({ baseUrl: location.origin, csrf }))

export function Backlink({ reference }: { reference: Reference }) {
  return <ReferenceChip {...useReference(references, reference)} />
}
```

Call `make` once per grant, outside render. It batches up to 50 references per request and matches each answer to its chip by the reference it echoes. `appResolve` posts to `/api/envoyos/references/resolve`, which `@envoyos/runtime/References` serves. A failed request shows as `unavailable`, never as `missing`. A chip reads its reference again when the window regains focus.

## Keep an offline copy

`replica({ application, installation, principal, stream })` returns `read`, `queue`, `resolve` and `synchronize`. Queue an edit before you call `synchronize`, and keep its operation ID until the server acknowledges it. A reset replaces the local documents only after its last page arrives, so an interrupted reset keeps the previous copy. Storage failures fail with `ReplicaUnavailable` and leave the draft in place.

The IndexedDB database `envoyos.sync` holds an unencrypted copy, pending edits included. Revoking access cannot erase it remotely. Version 2 of the database drops replicas that earlier betas stored, unsent edits included.

## Stability

Every export is `@stability unstable` during the beta. Breaking changes can land in any beta release.
