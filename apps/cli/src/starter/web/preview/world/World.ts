/**
 * The generated `web/src/preview/world/world.ts`: the preview's world, one slice per domain, built from the cast.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * The generated `preview/world/world.ts`.
 * @internal
 */
export const world = `import type { Cast } from "../cast.ts"
import { makeNotes, type NotesSlice } from "./notes.ts"
import { makeSharing, type SharingSlice } from "./sharing.ts"

// Plain data, so a reload that replays the saved actions rebuilds an equal world. Time comes from \`now\`, fixed for
// the tab, never from the clock.
export interface World extends NotesSlice, SharingSlice {
  readonly now: number
  // The last serial a record took. A new note or link takes the next one.
  readonly serial: number
}

export const makeWorld = (cast: Cast, now: number): World => ({
  now,
  serial: Math.max(0, ...cast.notes.map((note) => note.serial), ...cast.shares.map((share) => share.serial)),
  ...makeNotes(cast),
  ...makeSharing(cast, now)
})
`
