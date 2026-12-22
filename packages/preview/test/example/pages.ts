/**
 * Every page worth opening, per scenario. The panel lists them; the route test opens each one.
 */
import type { PageList } from "../../src/Pages.tsx"
import type { World } from "./world.ts"

export const pages: PageList<World> = (world) => [
  {
    title: "Notes",
    pages: [
      { label: "All notes", path: "/notes" },
      ...world.notes.map((note) => ({ label: note.title, path: "/notes/" + note.id, hint: "Opens the note." })),
      { label: "As a guest", path: "/notes", session: "guest", hint: "A guest sees the same list, read-only." }
    ]
  }
]
