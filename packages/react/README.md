# React runtime

Use `@envoyos/react` for an app that owns its routes and UI. It shares one Effect Atom registry across route loaders and screens for a single grant. No design kit is required.

## Scope the session

Read `session(baseUrl)` from `@envoyos/react/Runtime` in the authenticated route loader. The URL includes the app prefix. Pass the decoded session to `createRuntime` along with its actor ID, the app ID and the grant revision.

```tsx
import { createRuntime } from "@envoyos/react/Runtime"

const runtime = createRuntime({
  app: "journal",
  principal: session.actor.id,
  grantRevision,
  session,
  capabilities
})

const screen = (
  <runtime.Boundary denied="Access expired">
    <Journal />
  </runtime.Boundary>
)
```

Call `runtime.revoke()` on logout or when the grant changes. It interrupts pending work, clears cached reads and switches to the denied fallback. Make a fresh runtime for the next grant.

If the browser closes a live stream, `useLive` checks the session before reconnecting. Temporary failures back off to 30 seconds. A revoked session or a different actor ends the grant. When calling `subscribe` directly, pass `principal` to check the actor on reconnect.

`useSession()` returns the supplied session or `undefined` in a local app. `useCapability(name)` reads the current availability map. Missing entries return `NotConfigured`. Always authorize requests on the server.

## Read and write

```tsx
import { useMutation, useQuery } from "@envoyos/react/Requests"

const entries = runtime.query("entries", listEntries)("all")
const save = runtime.mutation(saveEntry, [entries])

function useEntries() {
  const { result, refresh } = useQuery(entries)
  const write = useMutation(save)
  return { result, refresh, write }
}
```

The loader can yield `entries.preload` to start the same read. A successful write refreshes the supplied queries immediately. Failed writes leave them alone. Use `write.submit(draft)` for an event handler or `write.submitExit(draft)` when a form must wait for the typed outcome. `useLiveQuery` refreshes on server hints and reconnects.

## Integrate with the host

- `@envoyos/react/Branding` reads the optional installation metadata. Pass the authorized app IDs to `launcher` to get their labels and destinations.
- Provide `PreferenceContext` from `@envoyos/react/Preferences` with `{ values, set }` for non-sensitive display choices. The application owns persistence.
- `@envoyos/react/Access` tracks a selected grant by ID and rechecks expiry at confirmation.

## Offline edits

Use `replica` from `@envoyos/react/Sync` in a trusted browser. Scope it by application, installation, principal and stream. Queue an edit before calling `synchronize`. Keep the original operation ID until acknowledged. Resolve conflicts with the displayed remote revision and the chosen version. Use `useReconnect` to retry on focus and reconnect. The replica stores one IndexedDB record per document and per queued edit, so `queue` and `resolve` write only the edit. `synchronize` pulls every page of a reset before it replaces the local documents, so an interrupted reset keeps the previous copy. Version 2 of the `envoyos.sync` database drops replicas stored by earlier betas, including their unsent edits.

IndexedDB retains an unencrypted local copy, including pending edits. Clear site storage only after syncing. Revoking access cannot remotely erase a copy. A new installed Journal tab needs an online sign-in check. Already open tabs can queue text while offline. File uploads require a connection.

For optional external processing, call `useDisclosure(revision)` from `@envoyos/react/Access` with a revision that changes with the draft. Show the destination before calling `toggle`. Call `consume()` once at submission to select the input class. The server still checks the owner's grant.
