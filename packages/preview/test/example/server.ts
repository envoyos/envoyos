/**
 * The `notes` group served from the store. Reads select from the world; writes run the same pure actions the panel
 * dispatches. `export` is not simulated yet, so it dies with `unsimulated` and the route test reports it.
 */
import { Missing } from "@envoyos/sdk/Errors"
import { Effect, Layer } from "effect"
import { HttpApiBuilder } from "effect/http-api"

import * as Store from "../../src/Store.ts"
import { unsimulated } from "../../src/Transport.ts"
import { archiveNote, createNote } from "./actions.ts"
import { ExampleApi } from "./api.ts"
import { fixtures } from "./fixtures.ts"
import type { World } from "./world.ts"

const world = Store.read<World>()

const notes = HttpApiBuilder.group(ExampleApi, "notes", (handlers) =>
  handlers.handleAll({
    list: () => Effect.map(world, fixtures.notes.list),
    export: () => unsimulated("notes", "export"),
    read: Effect.fnUntraced(function*({ params }) {
      const note = (yield* world).notes.find((candidate) => candidate.id === params.id)
      if (!note) return yield* new Missing({})

      return note
    }),
    create: Effect.fnUntraced(function*({ payload }) {
      const { notes } = yield* world
      const id = "note-" + (notes.length + 1)
      const next = yield* Store.act(createNote, id, payload.title)

      return next.notes.find((note) => note.id === id)!
    }),
    archive: Effect.fnUntraced(function*({ params }) {
      const next = yield* Store.act(archiveNote, params.id)

      return next.notes.find((note) => note.id === params.id)!
    })
  }))

export const server = HttpApiBuilder.layer(ExampleApi).pipe(Layer.provide(notes))
