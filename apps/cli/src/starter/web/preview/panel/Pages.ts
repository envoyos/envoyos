/**
 * The generated `web/src/preview/panel/pages.ts`: every page worth opening, for the panel and the route test.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * The generated `preview/panel/pages.ts`.
 * @internal
 */
export const pages = `import type { PageList } from "@envoyos/preview/Pages"

import { sharedList } from "../cast.ts"
import { notesIn } from "../world/notes.ts"
import type { World } from "../world/world.ts"

export const pages: PageList<World> = (world) => [
  {
    title: "Private notes",
    pages: [
      { label: "All notes", path: "/", session: "owner", hint: "Empty in Fresh install." },
      ...notesIn(world, "_private").map((note) => ({
        label: note.title,
        path: "/notes/" + note.id,
        session: "owner",
        hint: "Share opens this note's links."
      }))
    ]
  },
  {
    title: "Shared list",
    pages: [
      { label: "The " + sharedList + " list", path: "/?workspace=" + sharedList, session: "owner" },
      { label: "As a guest", path: "/", session: "guest", hint: "A guest sees only the list they were granted." },
      { label: "As a reader", path: "/", session: "viewer", hint: "The editor is hidden for read-only access." }
    ]
  }
]
`
