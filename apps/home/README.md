# Home

`@envoyos/home` is the owner's daily desktop and the sign-in surface, on one origin at the installation's root domain. The package is private. The edge serves its static build.

| Path                | What it shows                                                                                    |
| ------------------- | ------------------------------------------------------------------------------------------------ |
| `/`                 | The desktop: wallpaper, widgets, dock, shortcuts, windows, the command palette and quick capture |
| `/activity`         | The activity timeline                                                                            |
| `/intent/:intentId` | The picker for an app's share, open or capture request                                           |
| `/auth`             | Sign-in, first-owner setup, restore, recovery, invitations, owner access and device pairing      |

A signed-out visit to `/` opens a desktop kept only in this browser. Signing in opens the owner's synced desktop and does not merge the local one.

## Use the desktop

- Right-click the wallpaper for New folder, New shortcut, Sort by name, Add widgets, Edit widgets and Change wallpaper.
- Ctrl+K or Cmd+K opens the palette when signed in. It searches every app, opens apps and their shortcuts, runs what apps provide to Home and offers Quick capture, which sends a line of text to the capture app chosen in Personalization, under Desktop.
- Ctrl+, or Cmd+, opens Personalization: Wallpaper, Desktop, Widgets and Notifications. Notifications turns on web push for this device and sends a test alert.
- Ctrl+Shift+U or Cmd+Shift+U opens the widget gallery.

When signed in, shortcuts, folders, the dock, widgets and wallpaper choices sync through the server. Home keeps unsent edits in the browser until the server confirms them. Photos, uploaded icons and window sizes stay on the device.

Guides for the desktop's content: [wallpapers](WALLPAPERS.md), [scenes](SCENES.md), [web wallpapers](WEB-WALLPAPERS.md), [widgets](WIDGETS.md) and [web widgets](WEB-WIDGETS.md). [examples/daylight](examples/daylight) is a web widget to import as a ZIP.

## Sign-in

`/auth?setup` claims a fresh installation. It needs the private link from the server log, or one that `envoyos bootstrap` issues, unless `envoyos setup --reopen` (or `pnpm dev setup` in a checkout) lets the first visitor claim it for the next 10 minutes. The owner chooses a username and password and saves the recovery codes. The setup then offers files and backups, AI, Telegram, Axiom and the first apps, one page each. Every page has "Maybe later", and one save at the end restarts the server once. Console, Settings, Services has the same forms. Passkeys are optional. More options leads to invitations, account recovery, passkeys and Pair a device, where the owner approves the code a CLI login or worker prints.

The edge serves `/auth` from its own `auth.html` with `Cache-Control: no-store` and `Referrer-Policy: no-referrer`, and forwards `/auth/authorize` and `/identity/*` to the [server](../server/README.md). The rules are in the [portable Caddyfile](../../infrastructure/portable/Caddyfile).

[sw.ts](src/sw.ts) is a push-only service worker at `/sw.js`. It shows the alerts Core sends and opens an alert's link only on the Home or Console origin, and Home's root for any other link. It caches nothing.

## Run it

```sh
pnpm preview:home
```

This builds the wallpapers, then runs Vite on [localhost:4001](http://localhost:4001/?preview). The scenarios are `owner`, `household`, `heavy` and `fresh`, for example [?preview=household](http://localhost:4001/?preview=household) or [/auth?preview=fresh](http://localhost:4001/auth?preview=fresh). Press Ctrl+. or Cmd+. for the preview panel. Its Account section lists the sample username, password, recovery code and invitation codes to type into the real forms. Preview never calls a live service or creates a real passkey.

The standalone preview has no installation settings, so the Console and UI kit launchers point at hosts nothing serves. Open those apps with their own preview commands. For real enrollment, start `pnpm dev` and open the printed Home address.

`pnpm --filter @envoyos/home build` writes `dist/web`, with `sw.js` and the `frames/` documents for wallpapers and widgets. `pnpm build` runs the full web build, which also writes `auth.html` and checks both landings against their budgets. Release builds leave the preview out unless `WEB_PREVIEW=1`.

## Change the code

The app follows the layout in [AGENTS.md](../../AGENTS.md#browser-applications). [router.tsx](src/router.tsx) builds the file routes in [routes](src/routes): [\_\_root.tsx](src/routes/__root.tsx), the signed-in layout [\_app.tsx](src/routes/_app.tsx) with its pages under [\_app](src/routes/_app), and [auth.tsx](src/routes/auth.tsx). Vite regenerates `src/routeTree.gen.ts`. Commit it with the route change.

Each route mounts a screen from [features](src/features): `home` (the desktop), `account` (sign-in), `activity`, `intents`, `palette`, `capture`, `notifications`, `wallpapers` and `widgets`. The preview lives in [src/preview](src/preview). Change it in the same commit as the screen it simulates.

## Test

```sh
pnpm exec vitest run apps/home/test
pnpm test:browser Home.spec.ts HomeSignIn.spec.ts WallpaperFrame.spec.ts
```

The unit tests run in the root `apps` Vitest project. The browser specs need a running `pnpm dev` stack, as the [browser test guide](../e2e/README.md) describes.
