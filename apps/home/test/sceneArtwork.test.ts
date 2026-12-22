/**
 * Tests that a scene player keeps the artwork it shows and names the image a scene lacks.
 */
import { assert, it } from "@effect/vitest"
import { Effect } from "effect"
import { AtomRegistry } from "effect/reactivity"

import { type Artwork, sceneArtworkAtom } from "../src/features/wallpapers/atoms/sceneArtwork.ts"

// Node has no canvas. Reused artwork is only compared by identity, so any object stands in for one.
const shown = {} as Artwork
const sky = new Blob(["sky"])

it.effect("reuses the artwork a player shows and fails with the path a scene lacks", () =>
  Effect.gen(function*() {
    const registry = AtomRegistry.make()
    const previous = new Map([["sky.webp", { blob: sky, artwork: shown }]])
    const files = new Map([["sky.webp", sky]])

    registry.set(sceneArtworkAtom("reused"), { paths: ["sky.webp"], files, previous })
    const { loaded } = yield* AtomRegistry.getResult(registry, sceneArtworkAtom("reused"), { suspendOnWaiting: true })

    registry.set(sceneArtworkAtom("missing"), { paths: ["sky.webp", "sea.webp"], files, previous })
    const failure = yield* Effect.flip(
      AtomRegistry.getResult(registry, sceneArtworkAtom("missing"), { suspendOnWaiting: true })
    )

    assert.strictEqual(loaded.get("sky.webp")?.artwork, shown)
    assert.strictEqual(failure._tag === "MissingImage" && failure.path, "sea.webp")
  }))
