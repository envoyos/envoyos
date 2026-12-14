# Create and register an app

For a standalone PostgreSQL app, follow the [Journal guide](standalone.md).

Run `pnpm envoyos create app studio --workspace --preview` at the workspace root. Review the files and registry changes. Remove `--preview` to create the app.

The default frontend owns its styles. Pass `--system` for the system kit or `--headless` for a package without React or Vite. To register server behavior, add `--server` and [implement the adapter](README.md#application-development).

After creating an app, run `pnpm install` and `pnpm dev`. Open the app on its registered HTTPS host. Run `pnpm envoyos dev studio` to rebuild the frontend. Restart the server after changing registrations. Inspect what a paired terminal can see with `pnpm envoyos apps inspect studio --json`.

## App permissions

The generated server adapter runs inside the host. Install only trusted code there. Its empty layers register no endpoints. The app owns its routes, jobs and search projections. Declare model roles separately from the profiles an owner assigns in Console.

The private workspace packages include an experimental access check. Decode operations with `@envoyos/sdk/Access`. Call `authorize` from `@envoyos/runtime/Access` with grants loaded by the host. Installation, app, actor, capability and resource must all match. A grant expires at its deadline. For example, permission to read one notebook grants no write access or access to another notebook.

The check does not authenticate callers or load grants. Generated routes do not enforce it automatically. Never trust grants supplied by a browser. Use `@envoyos/testing/Access` for fixtures only.

## Web layout

Each web app owns `vite.config.ts`, `src/client.tsx` and the `dev` and `build` scripts. Both web templates use React and Tailwind. Keep preview scenarios in `src/preview`, feature screens under `src/features/<domain>/screens` and shared atoms in `src/atoms`. Add the TanStack Router plugin before the React plugin for file-based routes. Console shows the route tree and shared registry setup.

Run `pnpm preview:share`, `pnpm preview:home`, `pnpm preview:console` or `pnpm preview:uikit`. Open the printed URL with `?preview` for sample data. The UI kit opens directly. Home includes [account access](http://localhost:4001/auth?preview). TanStack Router handles both `/` and `/auth` in the same Home build. Share has its own static site. Keep the edge running for recovery. Caddy forwards sign-in and share operations to the API. Each system app builds to `dist/web`. The workspace stages registered product bundles in `dist/products/<id>`.

## Browser boundary

- Create one runtime per router and grant through `@envoyos/react/Runtime`. Mount its boundary around protected content. Replace it when the principal, app or grant revision changes.
- Define each query once. Preload the same input the screen reads through `useQuery`. Pass resource revisions to `invalidate`. Repeated revisions do not trigger another fetch.
- Call `useLive` inside the boundary with the app's authorized resource. Refresh authoritative reads on a refresh hint. The hook discards the protected tree after a revocation event. If the stream closes without that event, it checks the session for lost access or a changed principal. Keep local drafts on transient failures.
- Use `useChoice` for account selection. Display the target, environment, expiry and scopes. Call `confirm()` immediately before submitting. Never fall back to another account.
- Give each upload a checkpoint slot unique to its principal, application and destination. Pause retains the selected file. Retry resumes the transfer. Cancel requests removal of the unfinished upload.

### React requests

For system endpoints, use `EnvoyosApiClient` from `@envoyos/client/Atoms`. Set `apiConnectionAtom` on the current registry before mounting protected screens. Keep the credential out of query keys. Define an atom per endpoint and pass the affected keys on each mutation. Give each confirmation its own pending state. Keep passkey challenges and share fragments out of the cache.

```ts
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { Atom } from "effect/reactivity"

const historyAtom = Atom.family((id: string) =>
  EnvoyosApiClient.query("schedules", "history", {
    params: { id },
    reactivityKeys: queryKeys.schedules.detail(id)
  })
)

const pauseAtom = EnvoyosApiClient.mutation("schedules", "pause")
```

Use `queryKeys.schedules.changed(id)` when submitting a pause. The list and selected schedule refresh together. A product with a separate API contract defines its own AtomHttpApi service. Keep one registry per grant.

Use `usePreference` from `@envoyos/react/Access` only for non-sensitive display settings. Import `useNow` and `useOnline` from `@envoyos/react/Browser` for clocks and connectivity hints.

## Registration and recovery

The generator publishes the registry after writing new files. If it stops, compare the listed files with your changes. Inspect any pending registry before retrying. Existing files are never overwritten. Keep local notes under the module's research directory.

Widget, command, job and integration descriptors declare capabilities. Bind the implementation and permissions separately. Removing a registration removes discovery. It does not delete stored records or revoke provider grants.
