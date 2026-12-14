# Home

Home uses one TanStack Router app for the [launcher](src/features/home) at `/` and [account access](src/features/account) at `/auth`. Both routes use the same origin and Vite build.

The signed-in dashboard adds active, healthy web apps to the launcher. It supplies the display name and exact origin. Pin an app to keep it first, or press Ctrl+K or Cmd+K to search.

Run `pnpm preview:home` at the repository root. Open the [sample launcher](http://localhost:4001/?preview) or [sign-in preview](http://localhost:4001/auth?preview). Run `pnpm --filter @envoyos/home build` for the static output in `dist/web`.

The edge forwards `/auth/authorize` and `/identity/*` to the [server](../server/README.md). Keep the [passkey origin](../../docs/platform/identity.md) stable across upgrades.

## Use the desktop

Click a dock icon or double-click a desktop shortcut to open an app. Press Cmd+K or Ctrl+K to search apps, resources and activity. Open Applications to pin an app or replace its icon. The dock shows up to five app shortcuts.

Home windows can overlap. Drag the title bar, double-click to fill the desktop, or use the Window layout menu to tile a window on a wide screen. The minus button minimizes the window. Click its dock icon to restore it. Escape closes the front window. The Window menu can hide all windows or bring one forward.

Right-click the wallpaper or open Appearance to change the background, icon style, dock size and magnification. Silk changes with the light or dark theme. You can also use one of three [stock photographs](WALLPAPERS.md). Use Home or View to hide the widgets. The account screen shares the wallpaper and displays the clock. Separate windows for external apps depend on browser popup settings.

Home and account access use [LiquiKit components](../../packages/glass-ui/README.md) and the system font. Press Cmd+. or Ctrl+. to switch preview scenarios.

Photos and custom icons stay in the browser. Choose a JPEG, PNG or WebP up to 20 MB. Home re-encodes it before saving locally. Choose a bundled wallpaper or Remove icon to clear an uploaded image. Preview uses tab storage. Signed-in favorites, widget visibility and launch behavior follow the owner account.

## Check the launcher and sign-in

1. Check [no installed apps](http://localhost:4001/?preview=empty), [loading](http://localhost:4001/?preview=loading) and [offline](http://localhost:4001/?preview=offline). Retry returns to the sample workspace. Open the [launcher](http://localhost:4001/?preview=launcher). Change themes with the preview panel and check the app grid at phone width.
2. Open [owner setup](http://localhost:4001/auth?preview=setup) in a new tab. Reload it directly to verify the static host serves the same entry at both paths.
3. For real enrollment, start [local HTTPS](../../docs/development/README.md) and open the printed Home address. Preview never creates a passkey.

## Change a route

[The router](src/router.tsx) loads [the launcher route](src/routes/index.tsx) and [the sign-in route](src/routes/auth.tsx). Keep account-specific styles and browser event bindings in the sign-in feature. Release them when the screen unmounts.

On a custom host, serve the Home index for both paths and preserve the query string. Keep the sign-in response private with `Cache-Control: no-store` and `Referrer-Policy: no-referrer`. If the launcher works but a direct visit to `/auth` fails, compare the edge rules with the [portable configuration](../../infrastructure/portable/Caddyfile).
