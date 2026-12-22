/**
 * What each read endpoint serves, built from the world. The server answers with these functions, and the fixture
 * test encodes each one through its endpoint's success schema in every scenario.
 */
import type * as Testing from "../../src/Testing.ts"
import type { notes } from "./api.ts"
import type { World } from "./world.ts"

export const fixtures = {
  notes: {
    list: (world: World) => world.notes.filter((note) => !note.archived)
  }
} satisfies Testing.Fixtures<typeof notes, World>
