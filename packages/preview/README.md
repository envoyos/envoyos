# @envoyos/preview

Run an EnvoyOS app in the browser with no server. The preview serves the app's real `HttpApi` from inside the page, against a simulated world. Every change is an action in a log that replays on reload. It also simulates live updates, passkeys, network failures and other apps, and adds a panel to switch scenarios and sessions.

Use it in development and in tests. Apps made with `envoyos create app` already include one: see their `web/src/preview/` folder.

## Install

```sh
pnpm add @envoyos/preview effect @effect/atom-react react react-dom
```

The peers are `effect` and `@effect/atom-react` in `>=4.2.1 <4.3.0`, `react` and `react-dom` `^19.3.1`, and, only for `@envoyos/preview/Vite`, `vite` `^8.4.2`.

## Serve an API from the page

```ts
import * as Store from "@envoyos/preview/Store"
import * as Transport from "@envoyos/preview/Transport"
import { Effect, Layer, Schema } from "effect"
import { HttpApi, HttpApiBuilder, HttpApiEndpoint, HttpApiGroup } from "effect/http-api"
import { KeyValueStore } from "effect/persistence"

const Note = Schema.Struct({ id: Schema.String, title: Schema.String })

const Api = HttpApi.make("notes").add(
  HttpApiGroup.make("notes")
    .add(HttpApiEndpoint.get("list", "/api/notes", { success: Schema.Array(Note) }))
    .add(
      HttpApiEndpoint.post("create", "/api/notes", { payload: Schema.Struct({ title: Schema.String }), success: Note })
    )
)

interface World {
  readonly notes: ReadonlyArray<typeof Note.Type>
}

// A pure transition. It returns the new world and the live hint it announces.
const createNote = Store.defineAction("notes.create", (world: World, title: string) => {
  const note = { id: "note-" + (world.notes.length + 1), title }

  return Store.change({ notes: [...world.notes, note] }, { resource: "note", id: note.id, name: "note.created" })
})

const notes = HttpApiBuilder.group(Api, "notes", (handlers) =>
  handlers.handleAll({
    list: () => Effect.map(Store.read<World>(), (world) => world.notes),
    create: ({ payload }) =>
      Store.act(createNote, payload.title).pipe(Effect.map((world) => world.notes[world.notes.length - 1]!))
  }))

const server = HttpApiBuilder.layer(Api).pipe(Layer.provide(notes))

export const preview = Transport.layer(Api, server).pipe(
  Layer.provideMerge(Store.layer({
    app: "notes",
    scenario: "typical",
    world: () => ({ notes: [{ id: "note-1", title: "Groceries" }] }),
    actions: [createNote],
    session: "owner"
  })),
  Layer.provideMerge(KeyValueStore.layerStorage(() => sessionStorage))
)

// The app sends its API requests to this fetch instead of the network.
export const fetchFromPreview = Effect.gen(function*() {
  const { fetch } = yield* Transport.Transport

  return fetch
})
```

Give the fetch to your API client. It never calls `globalThis.fetch`. The transport records each handler defect and each `Transport.unsimulated` hit, and `checkRoutes` fails on them.

`world` receives the tab's `now`, which stays fixed for the tab, so dates in fixtures stay stable across reloads. A saved action that no longer applies is dropped with a warning.

## Gate the preview

Load the preview only behind a gate, with a dynamic import, so its code stays out of the app's entry chunk. The starter's gate in `web/src/lib/preview.ts` opens on loopback hosts only. `?preview=<scenario>` turns it on for the tab and `?preview=off` turns it off.

To ship the preview as a separate bundle, add `previewBundle({ entry, plugins })` from `@envoyos/preview/Vite` to the Vite config. A `production` build leaves the preview out, and the page's import of the entry then fails with an error that names the missing mode. Build with `vite build --mode preview` to include it.

## Entry points

- `@envoyos/preview/Store`: the world, the action log and its replay. `layer`, `defineAction`, `change`, `act`, `read`, `settings`, `configure`, `changes`, `layerClock`.
- `@envoyos/preview/Transport`: `layer` serves an `HttpApi` as an in-page `fetch`. `unsimulated` marks an endpoint the preview does not cover.
- `@envoyos/preview/Live`: the simulated live stream. Set `source` as the app's `liveSourceAtom` from `@envoyos/react/Live`.
- `@envoyos/preview/Network`: API areas, one per group, and the failure each network mode answers with.
- `@envoyos/preview/Settings`: network, live, passkey and session modes, persisted per scenario.
- `@envoyos/preview/Passkeys`: a software WebAuthn authenticator. `layer` and `verify`.
- `@envoyos/preview/Providers`: fake provider apps for `Apps.call`, reference resolution, `Events.read` and `Search.query`. With `links`, a call also needs the caller's link, as in Core.
- `@envoyos/preview/Activation`: the current scenario, `switchTo` and `leave`.
- `@envoyos/preview/PanelAtoms`: `connect` and the atoms the panel reads. Passkeys are optional.
- `@envoyos/preview/Panel`: the panel, opened from its corner pill or with Cmd+. or Ctrl+.
- `@envoyos/preview/PanelSections`: the shared scenario, session, passkey, live and network sections.
- `@envoyos/preview/PanelControls`: `Group`, `Row`, `Choice`, `RecordPicker` and `Act`, for an app's own sections.
- `@envoyos/preview/Pages`: the panel's page list and the `PageList` type.
- `@envoyos/preview/Testing`: `checkFixtures`, `checkRoutes` and `checkReplay`.
- `@envoyos/preview/Vite`: the `previewBundle` plugin.
- `@envoyos/preview/panel.css`: the panel's styles.

## Test the preview

Run the three checks from `@envoyos/preview/Testing` in the app's tests. `checkFixtures` encodes each fixture through its endpoint's success schema. `checkRoutes` loads every page of every scenario and fails on a defect or an `Unsimulated` hit. `checkReplay` replays each action from the saved log and expects the same world. A generated app runs all three in `test/Preview.test.ts`.

Preview fixtures cannot prove authorization or storage. Check those against a running server.

## Stability

Every export is `@stability unstable` during the beta. Breaking changes can land in any beta release.
