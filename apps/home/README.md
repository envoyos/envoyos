# Home

Home uses one TanStack Router app for the [desktop](src/features/home) at `/` and [account access](src/features/account) at `/auth`. Both routes use the same origin and Vite build.

## Use the desktop

Double-click a shortcut or tap it on a phone. Right-click the wallpaper to add a folder or link. Drag shortcuts onto folders to group them. To create a shortcut in a folder, open that folder and choose **New shortcut**. If you delete the folder while editing, Home saves the shortcut on the desktop. Select a shortcut and press F2 to rename it or Alt and an arrow key to move it.

Press Ctrl+K or Cmd+K to search apps and commands. Press Ctrl+, or Cmd+, to open Personalization. Choose a [wallpaper](WALLPAPERS.md), adjust the dock and select widgets. Uploaded icons stay in this browser. Owners can sync individual wallpapers from the library. Home restores open panels when you reload the tab.

Sign in to sync shortcuts, folders, dock order, widgets and wallpaper choices across devices. Home keeps unsent edits in this browser until the server confirms them. Photos, icons and window sizes stay on this device, separate for each owner. With no session, edits stay on a separate desktop shared by anyone using this browser profile. Signing in opens your saved desktop without merging local changes.

Open Home or Console to set up the workspace at Home’s `/auth?setup`. The first visitor can claim a fresh workspace within 10 minutes. [Protected setup](../../docs/platform/identity.md#enroll-the-owner) requires a private secret. Choose a username and password and save the recovery codes offline. Passkeys are optional for the owner.

Activity shows your inbox, approvals and recent runs. During temporary outages, Home keeps the last desktop and marks stale activity. Choose **Refresh** to try again. Signing out clears personal activity. Installed apps open on their own origins. They can contribute [shortcuts, commands and widgets](../../packages/sdk/README.md#desktop-links-and-widgets) through the application SDK.

## Personalize Home

Open **Wallpaper** to select Alpine glow, Kamakura crossing, Orbital Dawn or Gargantua. The [wallpaper library](WALLPAPERS.md) supports custom files, scenes, playlists, schedules and optional sound. For local previews, use `?preview=wallpapers`, `?preview=alpine`, `?preview=kamakura`, `?preview=orbit` or `?preview=gargantua`.

Select the clock in the desktop bar to open the calendar. Browse months, jump to today or press Escape to close it.

Open **Widgets** to add sticky notes, world clocks, countdowns or groups of links. Add several instances of the same type. Click a personal widget’s title to edit it. Drag cards to reorder them or use the move buttons in settings. You can hide or compact individual cards.

Installed apps can offer text, metrics, trends, lists and shortcut groups. Enable each card in Widgets. Home draws these cards from public, signed release metadata. Follow the card’s link for private or live data. Personal widgets use Home preferences. Preview changes last for the browser session.

## Account screens

Sign-in uses the first bundled wallpaper before authentication. Use **More options** for invitations, account recovery, passkey management and device pairing.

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
