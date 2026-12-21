/**
 * Portable artwork, animation and color controls for Home's scene renderer.
 * @stability unstable
 * @since 0.0.1
 */
import * as Result from "effect/Result"
import * as Schema from "effect/Schema"

import { imagePath, PackageError } from "./Wallpaper.ts"

const percent = Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 100 }))
const size = Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 100 }))
const color = Schema.String.check(Schema.isPattern(/^#[0-9a-f]{6}$/i))
const artwork = Schema.NonEmptyString.check(Schema.isMaxLength(256), Schema.isPattern(imagePath))

const placement = {
  x: percent,
  y: percent,
  width: size,
  height: size,
  mask: Schema.Literals(["rectangle", "ellipse"]),
  opacity: percent,
  speed: Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 200 })),
  depth: percent,
  color,
  visible: Schema.Boolean
}

const layer = Schema.Union([
  Schema.Struct({ ...placement, kind: Schema.Literal("image"), source: artwork }),
  Schema.Struct({
    ...placement,
    kind: Schema.Literals(["hills", "rain", "snow", "fog", "fireflies", "water", "clouds", "light"])
  })
])

/**
 * Layers paint from back to front. Each mask uses whole percentages of the scene bounds.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Scene = Schema.Struct({
  version: Schema.Literal(1),
  background: color,
  tint: color,
  strength: percent,
  lighting: Schema.Literals(["day", "night", "clock", "theme", "cycle"]),
  layers: Schema.Array(layer).check(Schema.isMinLength(1), Schema.isMaxLength(16))
})

/**
 * An editable scene with one to sixteen ordered layers.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Scene = typeof Scene.Type

const parse = Schema.decodeUnknownResult(Schema.fromJsonString(Scene))

/**
 * Decode an untrusted scene and reject masks outside the frame or missing local assets. Fails with `PackageError`
 * when the archive cannot supply a valid scene.
 * @stability unstable
 * @category decoding
 * @since 0.0.1
 */
export function decodeScene(text: string, paths: ReadonlySet<string>): Result.Result<Scene, PackageError> {
  return Result.gen(function*() {
    if (text.length > 65536) return yield* Result.fail(new PackageError({ reason: "SceneSize" }))

    const scene = yield* parse(text).pipe(Result.mapError(() => new PackageError({ reason: "Scene" })))

    for (const layer of scene.layers) {
      if (layer.x + layer.width > 100 || layer.y + layer.height > 100) {
        return yield* Result.fail(new PackageError({ reason: "SceneBounds" }))
      }
      if (layer.kind === "image" && !paths.has(layer.source)) {
        return yield* Result.fail(new PackageError({ reason: "SceneArtwork", detail: layer.source }))
      }
    }

    return scene
  })
}
