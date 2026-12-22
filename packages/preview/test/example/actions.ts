/**
 * Pure transitions. Write handlers and the panel use the same ones, so both replay after a reload.
 */
import { Missing } from "@envoyos/sdk/Errors"
import { Result } from "effect"

import * as Store from "../../src/Store.ts"
import type { World } from "./world.ts"

export const createNote = Store.defineAction("notes.create", (world: World, id: string, title: string) =>
  Store.change(
    { ...world, notes: [...world.notes, { id, title, archived: false, updatedAt: world.now }] },
    { resource: "item", id, name: "note.created" }
  ))

export const archiveNote = Store.defineAction(
  "notes.archive",
  (world: World, id: string) =>
    world.notes.some((note) => note.id === id)
      ? Store.change(
        { ...world, notes: world.notes.map((note) => note.id === id ? { ...note, archived: true } : note) },
        { resource: "item", id, name: "note.archived" }
      )
      : Result.fail(new Missing({}))
)

export const actions = [createNote, archiveNote]
