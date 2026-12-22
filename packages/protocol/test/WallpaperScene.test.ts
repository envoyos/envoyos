import { assert, describe, it } from "@effect/vitest"
import { Result } from "effect"

import { decodeScene } from "../src/WallpaperScene.ts"

const layer = {
  kind: "image",
  source: "hills.png",
  x: 10,
  y: 20,
  width: 50,
  height: 40,
  mask: "rectangle",
  opacity: 100,
  speed: 100,
  depth: 0,
  color: "#336699",
  visible: true
}

const scene = (layers: ReadonlyArray<object>) =>
  JSON.stringify({ version: 1, background: "#000000", tint: "#ffffff", strength: 50, lighting: "day", layers })

const paths = new Set(["hills.png"])

const failure = (text: string) => {
  const result = decodeScene(text, paths)

  return Result.isFailure(result) ? [result.failure.reason, result.failure.detail] : "success"
}

describe("decodeScene", () => {
  it("accepts a layer that ends on the frame edge and uses a packaged image", () => {
    const decoded = Result.getOrThrow(decodeScene(scene([{ ...layer, x: 50, width: 50 }]), paths))

    assert.deepStrictEqual(decoded.layers.map((item) => item.x + item.width), [100])
  })

  it.each([
    ["a layer past the right edge", scene([{ ...layer, x: 51, width: 50 }]), ["SceneBounds", undefined]],
    ["a layer past the bottom edge", scene([{ ...layer, y: 61, height: 40 }]), ["SceneBounds", undefined]],
    ["an image the package does not contain", scene([{ ...layer, source: "other.png" }]), [
      "SceneArtwork",
      "other.png"
    ]],
    ["an artwork path that is not an image", scene([{ ...layer, source: "index.html" }]), ["Scene", undefined]],
    ["a scene without layers", scene([]), ["Scene", undefined]],
    ["more than sixteen layers", scene(Array.from({ length: 17 }, () => layer)), ["Scene", undefined]],
    ["a scene over 64 KiB", scene([layer]) + " ".repeat(65536), ["SceneSize", undefined]]
  ])("rejects %s", (_, text, expected) => {
    assert.deepStrictEqual(failure(text), expected)
  })
})
