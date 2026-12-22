/**
 * The generated `test/Preview.test.ts`: the preview's three checks, so the made-up world keeps up with the API.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * The generated `test/Preview.test.ts`.
 * @internal
 */
export const previewTest = `import type { Page } from "@envoyos/preview/Pages"
import * as Testing from "@envoyos/preview/Testing"
import * as Transport from "@envoyos/preview/Transport"
import { Effect } from "effect"
import { AtomRegistry } from "effect/reactivity"
import { it } from "vitest"

import { Api } from "../shared/Api.ts"
import { noteAtom, notesPageAtom, workspaceAtom } from "../web/src/features/notes/atoms/notes.ts"
import { apiConnectionAtom, previewOrigin } from "../web/src/lib/api.ts"
import { createNote, removeNote, setCompact, setReminders, updateNote } from "../web/src/preview/actions/notes.ts"
import { commentOnShare, publishShare, revokeShare } from "../web/src/preview/actions/sharing.ts"
import { castOf, recordId, type Scenario, scenarios } from "../web/src/preview/cast.ts"
import { fixtures } from "../web/src/preview/handlers/server.ts"
import { actions, preview, store } from "../web/src/preview/install.ts"
import { pages } from "../web/src/preview/panel/pages.ts"
import { makeWorld, type World } from "../web/src/preview/world/world.ts"

const now = Date.UTC(2026, 0, 5, 9)
const scenarioIds = Object.keys(scenarios) as Array<Scenario>

// A visit starts the reads the page's route loader starts, through the app's own atoms over the preview's fetch.
const visit = Effect.fnUntraced(function*(page: Page) {
  const { fetch } = yield* Transport.Transport
  const url = new URL(page.path, previewOrigin)
  const note = /^\\/notes\\/([^/]+)$/.exec(url.pathname)?.[1]
  const registry = AtomRegistry.make()
  registry.set(apiConnectionAtom, { workspace: url.searchParams.get("workspace"), fetch })

  yield* Effect.all([
    AtomRegistry.getResult(registry, workspaceAtom),
    note ? AtomRegistry.getResult(registry, noteAtom(note)) : AtomRegistry.getResult(registry, notesPageAtom(""))
  ]).pipe(Effect.ensuring(Effect.sync(() => registry.dispose())))
})

it("serves every fixture through its endpoint's schema", () =>
  Effect.runPromise(
    Effect.forEach(scenarioIds, (scenario) => Testing.checkFixtures(Api, fixtures, makeWorld(castOf(scenario), now)))
  ))

it("opens every page of every scenario", () =>
  Effect.runPromise(Testing.checkRoutes<Scenario, World, never, never>({
    scenarios: scenarioIds,
    layer: (scenario) => preview(scenario, { now }),
    pages,
    visit
  })))

it("replays every action to the same world", () =>
  Effect.runPromise(Testing.checkReplay({
    layer: store("typical", { now }),
    actions,
    entries: [
      createNote("_private", "Birthday", ""),
      updateNote(recordId(1), "Groceries", "Oats only."),
      setCompact("owner", "_private", true),
      setReminders("Denied"),
      publishShare(recordId(1), false, now + 60_000, ["preview"]),
      commentOnShare(recordId(6), "Thanks."),

      revokeShare(recordId(6)),
      removeNote(recordId(2))
    ]
  })))
`
