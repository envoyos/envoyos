# @envoyos/tide-web

Tide runs as a private static TanStack Router app. Serve `dist/web` on the Tide host with a fallback to `index.html`. The browser reads the workspace session at `/tide/session` on the API host and sends the grant's CSRF header on mutations. Manage passkeys, sessions and sign-out on the account host.

Run `pnpm --filter @envoyos/tide-web dev` and open http://localhost:4005/?preview for a synthetic workspace. Use `?preview=newPerson` for an empty account. The panel can change network behavior and inject events. Changes last for this tab until reset. Production builds omit the panel and mock API.

Run `pnpm --filter @envoyos/tide-web test` for model and typed preview API checks, then `pnpm --filter @envoyos/tide-web build` for the static site.
