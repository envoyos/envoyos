# Tide web app

Run `pnpm preview:tide` at the repository root. Open the [sample workspace](http://localhost:4005/?preview) or [empty account](http://localhost:4005/?preview=newPerson). Use `?preview=off` to clear the tab's preview choice. [client.tsx](src/client.tsx) loads the preview only in development.

[Routes](src/routes) load feature screens. [origins.ts](src/lib/api/origins.ts) resolves the API, account, and Console links. [The client](src/lib/api/client.ts) tracks session changes and sends the contract version. The session endpoint is `/tide/auth/session` on the API host.

Run `pnpm test modules/tide/web/test/unit` for unit checks. `pnpm --filter @envoyos/tide-web build` writes `dist/web` inside this package. The workspace build stages the site in `dist/products/tide` at the repository root.

## Review a change

1. Start in the empty account and check how a new owner discovers the first action.
2. Switch to the sample workspace. Open a record from a list, copy the URL, and reload it. Verify the selection survives the reload and Back returns to the list.
3. Check the same flow at phone width and with the keyboard. Use the [component catalog](../uikit/README.md) to isolate a control that behaves differently across screens.

## Connect to a real account

Use the [Tide setup guide](../README.md) and launch the app from Home. If you keep seeing sample records, clear preview in that tab. For a sign-in loop, check the app origin and session response before changing route guards. A missing model assignment affects AI actions independently of sign-in.
