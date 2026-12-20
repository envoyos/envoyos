/**
 * Portable, versioned wallpaper descriptions shared by Home and the CLI.
 * @stability unstable
 * @since 0.0.1
 */
import * as Schema from "effect/Schema"

const label = Schema.NonEmptyString.check(Schema.isMaxLength(96), Schema.isPattern(/\S/))
const key = Schema.String.check(Schema.isPattern(/^[a-zA-Z][a-zA-Z0-9_.-]{0,63}$/))
const color = Schema.String.check(Schema.isPattern(/^#[\da-fA-F]{6}$/))
const track = Schema.Struct({
  label,
  entry: Schema.NonEmptyString,
  volume: Schema.Finite.check(Schema.isBetween({ minimum: 0, maximum: 1 })),
  at: Schema.Finite.check(Schema.isBetween({ minimum: 0, maximum: 86400 })),
  repeat: Schema.optionalKey(Schema.Finite.check(Schema.isBetween({ minimum: 0.25, maximum: 86400 }))),
  loop: Schema.Boolean
})

/**
 * A local audio track. Start and repeat times are measured in wallpaper seconds.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Track = typeof track.Type

/**
 * Most audio tracks one wallpaper may declare.
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const maxTracks = 12

/**
 * Archive paths that may hold an audio track.
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const audioPath = /\.(?:mp3|wav|ogg|m4a|aac|opus)$/i

const control = Schema.Union([
  Schema.Struct({
    type: Schema.Literal("slider"),
    label,
    min: Schema.Finite,
    max: Schema.Finite,
    default: Schema.Finite,
    step: Schema.optionalKey(Schema.Finite)
  }),
  Schema.Struct({ type: Schema.Literal("toggle"), label, default: Schema.Boolean }),
  Schema.Struct({ type: Schema.Literal("color"), label, default: color }),
  Schema.Struct({
    type: Schema.Literal("select"),
    label,
    default: label,
    options: Schema.Array(label).check(Schema.isBetweenLength(1, 50))
  }),
  Schema.Struct({
    type: Schema.Literals(["text", "image"]),
    label,
    default: Schema.String.check(Schema.isMaxLength(512))
  })
])

/**
 * Version one of the portable wallpaper manifest.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Manifest = Schema.Struct({
  schemaVersion: Schema.Literal(1),
  id: key,
  name: label,
  author: label,
  version: label,
  type: Schema.Literals(["image", "video", "scene", "web", "dynamic"]),
  entry: Schema.NonEmptyString,
  preview: Schema.optionalKey(Schema.NonEmptyString),
  poster: Schema.optionalKey(Schema.NonEmptyString),
  dark: Schema.optionalKey(Schema.NonEmptyString),
  soundtrack: Schema.optionalKey(Schema.Array(track).check(Schema.isMaxLength(maxTracks))),
  schedule: Schema.optionalKey(
    Schema.Array(Schema.Struct({
      at: Schema.String.check(Schema.isPattern(/^(?:[01]\d|2[0-3]):[0-5]\d$/)),
      entry: Schema.NonEmptyString
    })).check(Schema.isBetweenLength(1, 48))
  ),
  settings: Schema.optionalKey(Schema.Record(Schema.String, control).check(Schema.isMaxProperties(32)))
})

/**
 * Version one of the portable wallpaper manifest.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export type Manifest = typeof Manifest.Type

/**
 * Current values of creator-defined controls.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Values = Readonly<Record<string, string | number | boolean>>

/**
 * Archive paths that may hold an image.
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const imagePath = /\.(?:jpe?g|webp|avif|png)$/i

/**
 * The path pattern each wallpaper entry kind must match.
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const entryFormats = {
  image: imagePath,
  video: /\.(mp4|webm)$/i,
  scene: /\.json$/i,
  dynamic: imagePath,
  web: /\.html?$/i
}

/** @internal */
export function validateManifest(value: unknown, paths: ReadonlySet<string>): Manifest {
  const manifest = Schema.decodeUnknownSync(Manifest)(value)

  function requireFile(path: string, format: RegExp) {
    if (!paths.has(path) || !format.test(path)) throw new Error("Missing or unsupported file: " + path)
  }

  requireFile(manifest.entry, entryFormats[manifest.type])
  if (manifest.preview) requireFile(manifest.preview, imagePath)
  if (manifest.poster) requireFile(manifest.poster, imagePath)
  if (manifest.type === "dynamic") {
    if (!manifest.dark && !manifest.schedule) throw new Error("Add a dark image or a schedule.")
    if (manifest.dark) requireFile(manifest.dark, imagePath)

    const times = new Set<string>()
    for (const frame of manifest.schedule ?? []) {
      if (times.has(frame.at)) throw new Error("Choose a different time for each image.")
      times.add(frame.at)
      requireFile(frame.entry, imagePath)
    }
  } else if (manifest.dark || manifest.schedule) throw new Error("Only dynamic wallpapers can schedule images.")

  for (const sound of manifest.soundtrack ?? []) {
    requireFile(sound.entry, audioPath)
    if (sound.loop && sound.repeat !== undefined) throw new Error("Choose loop or repeat for " + sound.label)
  }

  if (manifest.settings && manifest.type !== "web") throw new Error("Custom controls require a web wallpaper.")

  for (const [name, field] of Object.entries(manifest.settings ?? {})) {
    if (!Schema.is(key)(name) || Object.hasOwn(Object.prototype, name)) throw new Error("Invalid control: " + name)
    if (
      field.type === "slider" &&
      (field.min >= field.max || field.default < field.min || field.default > field.max || (field.step ?? 1) <= 0)
    ) {
      throw new Error("Check the range for " + name)
    }
    if (field.type === "select" && !field.options.includes(field.default)) throw new Error("Unknown option for " + name)
    if (field.type === "image" && field.default) requireFile(field.default, imagePath)
  }

  return manifest
}
