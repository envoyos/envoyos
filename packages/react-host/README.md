# @envoyos/react-host

Private package. It holds the React pieces the platform's own surfaces share: the launch gate, synced display preferences, the launcher, app and installation marks, the access layout, browser telemetry and the preview gate. Home, Console, Share and the UI kit catalog use it.

Independent apps do not use it. They build on [@envoyos/react](../react/README.md) and own their UI. The package imports `@envoyos/api` and `@envoyos/client`, which are private to the platform.

## Modules

Import each file as `@envoyos/react-host/<File>`. The exports map points at the `.tsx` sources, so [HomeChanges.ts](src/HomeChanges.ts) stays internal.

- [Launch.tsx](src/Launch.tsx): `Launch` checks the Home or Console session before the signed-in registry mounts. It renders opening, signed-out, owner-only, reload, rate-limited and unreachable states. `retainOnOutage` keeps the last good result during an outage.
- [Preferences.tsx](src/Preferences.tsx): mount `Preferences` once inside the signed-in registry. It reads and writes display settings through the host client, reapplies changed keys after a revision conflict and keeps pending Home edits per owner across reloads. In preview it keeps choices in the tab.
- [Launcher.tsx](src/Launcher.tsx): a keyboard search dialog over authorized destinations. Its `dialog` ref exposes `LauncherHandle` with `showModal()`, `close()` and `open`. Pass only destinations the session may open.
- [AppLabel.tsx](src/AppLabel.tsx): `AppIdentities`, `appName`, `AppMark` and `AppLabel`. An app's mark comes from its manifest icon, then the installation's branding, then a generic mark.
- [IdentityMark.tsx](src/IdentityMark.tsx): the installation's configured logo.
- [Owner.tsx](src/Owner.tsx): `useOwner` reads the public owner profile without a session, and keeps the bundled identity in preview or during an outage.
- [AccessPanel.tsx](src/AccessPanel.tsx): `AccessPanel` and `AccessFooter`, the single-task layout for sign-in and recipient pages. Import [access.css](src/access.css) with it.
- [BrowserTelemetry.tsx](src/BrowserTelemetry.tsx): loads [@envoyos/telemetry-browser](../telemetry-browser/README.md) after mount and reports until unmounted. Render it only in live mode.
- [Preview.tsx](src/Preview.tsx): `previewState(app, scenarios)` returns the scenario to preview, or `null`. It opens only on `localhost` and `*.localhost`. `?preview=<scenario>` turns preview on for the tab and `?preview=off` turns it off.
- [Uploads.tsx](src/Uploads.tsx): `useUpload` runs a checkpointed file transfer. Nothing imports it today.

## Example

Share reports telemetry for a recipient, who has no session:

```tsx
<BrowserTelemetry origin={location.origin} prefix="" revision={platformVersion} />
```

Home and Console pass the session's `csrf` and keep the default `/system` prefix.

## Test

```sh
pnpm vitest run --project packages packages/react-host
```

The tests cover preference updates and invalidation, and app labels. Check visual changes in the [UI kit catalog](../../apps/uikit/README.md) and in the Home, Console and Share previews.
