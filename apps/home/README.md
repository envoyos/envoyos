# Home

Home uses one TanStack Router app for the [desktop](src/features/home) at `/` and [account access](src/features/account) at `/auth`. Both routes use the same origin and Vite build.

## Use the desktop

Double-click a shortcut or tap it on a phone. Right-click the wallpaper to add a folder or link. Drag shortcuts onto folders to group them. Select a shortcut and press F2 to rename it or Alt and an arrow key to move it.

Press Ctrl+K or Cmd+K to search apps and commands. Press Ctrl+, or Cmd+, to open Personalization. Choose a [wallpaper](WALLPAPERS.md), adjust the dock and select widgets. Uploaded icons and wallpapers stay in this browser. Home restores open panels when you reload the tab.

Activity shows your inbox, approvals and recent runs. Installed apps open on their own origins. They can contribute shortcuts, commands and text widgets through the application SDK.

## Run locally

Run `pnpm preview:home` at the repository root. Open the [sample desktop](http://localhost:4001/?preview) or [sign-in preview](http://localhost:4001/auth?preview). Run `pnpm --filter @envoyos/home build` for the static output in `dist/web`.

The edge forwards `/auth/authorize` and `/identity/*` to the [server](../server/README.md). Keep the [passkey origin](../../docs/platform/identity.md) stable across upgrades.

## Check the launcher and sign-in

1. Check [no installed apps](http://localhost:4001/?preview=empty), [loading](http://localhost:4001/?preview=loading) and [offline](http://localhost:4001/?preview=offline). Retry opens the sample [Activity window](http://localhost:4001/?preview=activity). Open the [launcher](http://localhost:4001/?preview=launcher). Change themes with the preview panel and check the app grid at phone width.
2. Open [owner setup](http://localhost:4001/auth?preview=setup) in a new tab. Reload it directly to verify the static host serves the same entry at both paths.
3. For real enrollment, start [local HTTPS](../../docs/development/README.md) and open the printed Home address. Preview never creates a passkey.

## Change a route

[The router](src/router.tsx) loads [the launcher route](src/routes/index.tsx) and [the sign-in route](src/routes/auth.tsx). Keep account-specific styles and browser event bindings in the sign-in feature. Release them when the screen unmounts.

On a custom host, serve the Home index for both paths and preserve the query string. Keep the sign-in response private with `Cache-Control: no-store` and `Referrer-Policy: no-referrer`. If the launcher works but a direct visit to `/auth` fails, compare the edge rules with the [portable configuration](../../infrastructure/portable/Caddyfile).
