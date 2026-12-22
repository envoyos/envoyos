/**
 * The world: one slice per domain, built from the cast and the tab's fixed `now`.
 */
import type { Note } from "./api.ts"
import type { Cast } from "./cast.ts"

export interface World {
  readonly now: number
  readonly notes: ReadonlyArray<typeof Note.Type>
}

export const makeWorld = (cast: Cast, now: number): World => ({
  now,
  notes: cast.notes.map((note, index) => ({ ...note, archived: false, updatedAt: now - (index + 1) * 60_000 }))
})
