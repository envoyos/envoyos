# Application lifecycle

Run `pnpm envoyos create app studio --preview` from the workspace root. The preview lists every file and registry edit. Omit `--preview` to write them. The default app owns its styles. Use `--system` to start with the system kit or `--headless` to skip React and Vite entirely.

After creating an app, run `pnpm install` and `pnpm dev`. Open the app on its registered HTTPS host. Run `pnpm envoyos dev studio` to rebuild the frontend. Restart the server after changing registrations. Inspect what a paired terminal can see with `pnpm envoyos apps inspect studio --json`.

## Browser boundary

- Create one runtime per router and grant through `@envoyos/react/Runtime`. Mount its boundary around protected content. Replace it when the principal, app or grant revision changes.
- Define each query once. Preload the same input the screen reads through `useQuery`. Pass resource revisions to `invalidate`. Repeated revisions do not trigger another fetch.
- Call `useLive` inside the boundary with the app's authorized resource. Refresh authoritative reads on a refresh hint. The hook discards the protected tree after a revocation event. If the stream closes without that event, it checks the session for lost access or a changed principal. Keep local drafts on transient failures.
- Use `useChoice` for account selection. Display the target, environment, expiry and scopes. Call `confirm()` immediately before submitting. Never fall back to another account.
- Give each upload a checkpoint slot unique to its principal, application and destination. Pause retains the selected file. Retry resumes the transfer. Cancel requests removal of the unfinished upload.

### React requests

Define operations beside the router. Use the generated HTTP client for the app's API prefix. The runtime supplies Effect's fetch layer. Mount the screen inside `runtime.Boundary`. The hooks reject operations from another grant.

```tsx
import { makeClient } from "@envoyos/client/Client"
import { QueryResult, useMutation, useQuery } from "@envoyos/react/Requests"
import { Effect } from "effect"

const client = makeClient(baseUrl)
const item = runtime.query("items", (id) => client.pipe(Effect.flatMap((api) => api.readItem({ params: { id } }))))
const echo = runtime.mutation((message: string) =>
  client.pipe(Effect.flatMap((api) => api.echo({ payload: { message } })))
)

function Item({ id }: { id: string }) {
  const { result, refresh } = useQuery(item(id))
  const check = useMutation(echo)

  return (
    <QueryResult result={result} pending="Loading" failure={() => <button onClick={refresh}>Retry</button>}>
      {({ message }) => (
        <button disabled={check.result.waiting} onClick={() => check.submit(message)}>{message}</button>
      )}
    </QueryResult>
  )
}
```

Use `useLiveQuery(item(id), { baseUrl, id })` for a live record. Omit the ID for a collection. A reconnect refreshes the whole read. Each mutation instance shares one result. A second submission interrupts the previous request. Interruption cannot undo a write the server already accepted.

Use `usePreference` from `@envoyos/react/Access` only for non-sensitive display settings. Import `useNow` and `useOnline` from `@envoyos/react/Browser` for clocks and connectivity hints.

## Registration and recovery

The generator publishes the registry after writing new files. If it stops, compare the listed files with your changes. Inspect any pending registry before retrying. Existing files are never overwritten. Keep local notes under the module's research directory.

Widget, command, job and integration descriptors declare capabilities. Bind the implementation and permissions separately. Removing a registration removes discovery. It does not delete stored records or revoke provider grants.
