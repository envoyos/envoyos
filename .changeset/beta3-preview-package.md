---
"@envoyos/preview": minor
---

New package. `@envoyos/preview` runs an EnvoyOS app in the browser with no server. It serves the app's real `HttpApi` from inside the page against a simulated world, so features read the same atoms in preview and live. Apps made with `envoyos create app` include a preview in `web/src/preview/` and its checks in `test/Preview.test.ts`.

- `Store` holds the world and a log of actions that replays on reload: `layer`, `defineAction`, `change`, `act` and `read`. A saved action that no longer applies is dropped with a warning.
- `Transport.layer(Api, server)` serves the API as an in-page `fetch` that never calls the network. `Transport.unsimulated` marks an endpoint the preview does not cover.
- `Live.source` simulates the live stream. Set it as `liveSourceAtom` from `@envoyos/react/Live`.
- `Settings` and `Network` set network modes per API area (`normal`, `slow`, `loading`, `error`, `offline`, `denied`), live, passkey and session modes, kept per scenario.
- `Passkeys` is a software WebAuthn authenticator. `Providers.provide` registers a fake provider app for `Apps.call`, reference resolution, `Events.read` and `Search.query`. A call to a provider with no fake fails with `UnregisteredProvider`.
- `Activation` switches scenarios with `switchTo` and `leave`.
- `Panel`, `PanelAtoms`, `PanelSections`, `PanelControls` and `Pages` build the control panel, opened from its corner pill or with Cmd+. or Ctrl+. Its styles are `@envoyos/preview/panel.css`.
- `Testing.checkFixtures`, `checkRoutes` and `checkReplay` encode each fixture through its endpoint, load every page of every scenario, and replay the saved log.
- `previewBundle({ entry, plugins })` from `@envoyos/preview/Vite` builds the preview as a separate bundle the page imports on demand.
