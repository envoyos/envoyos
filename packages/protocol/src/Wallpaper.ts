/**
 * Portable, versioned wallpaper descriptions shared by Home and the CLI.
 * @stability unstable
 * @since 0.0.1
 */
import * as Result from "effect/Result"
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

type Control = typeof control.Type

const accepted = (field: Control, saved: unknown): string | number | boolean | undefined => {
  switch (field.type) {
    case "slider": {
      const value = typeof saved === "string" && saved.trim() !== "" ? Number(saved) : saved
      return typeof value === "number" && Number.isFinite(value) && value >= field.min && value <= field.max
        ? value
        : undefined
    }
    case "toggle":
      if (typeof saved === "boolean") return saved
      return saved === "true" || saved === "false" ? saved === "true" : undefined
    case "select":
      return typeof saved === "string" && field.options.includes(saved) ? saved : undefined
    case "color":
      return typeof saved === "string" && Schema.is(color)(saved) ? saved : undefined
    case "text":
      return typeof saved === "string" ? saved.slice(0, 512) : undefined
    case "image":
      return undefined
  }
}

/**
 * The values a package receives for its declared controls. A saved value replaces the default only when it fits its
 * control: a slider within `min` and `max`, a declared option, a `#rrggbb` color, text up to 512 characters. Strings
 * are accepted for sliders and toggles, so widgets that store every value as text and wallpapers that store JSON get
 * the same rules. Image controls always use the manifest's path, and undeclared keys are dropped.
 *
 * ```ts
 * import { controls } from "@envoyos/protocol/Wallpaper"
 *
 * controls({ speed: { type: "slider", label: "Speed", min: 0, max: 2, default: 1 } }, { speed: 9 })
 * // { speed: 1 }
 * ```
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function controls(settings: Manifest["settings"], saved: Readonly<Record<string, unknown>>): Values {
  const values: Record<string, string | number | boolean> = {}

  for (const [name, field] of Object.entries(settings ?? {})) {
    values[name] = (Object.hasOwn(saved, name) ? accepted(field, saved[name]) : undefined) ?? field.default
  }

  return values
}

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

const packageMessages = {
  Manifest: () => "Check the name, author, version and fields in wallpaper.json.",
  MissingFile: (detail) => "Missing or unsupported file: " + detail,
  DarkImage: () => "Add a dark image or a schedule.",
  DuplicateTime: () => "Choose a different time for each image.",
  Schedule: () => "Only dynamic wallpapers can schedule images.",
  LoopOrRepeat: (detail) => "Choose loop or repeat for " + detail,
  ControlsNeedWeb: () => "Custom controls require a web wallpaper.",
  ControlName: (detail) => "Invalid control: " + detail,
  ControlRange: (detail) => "Check the range for " + detail,
  ControlOption: (detail) => "Unknown option for " + detail,
  FileControl: () => "Use a bundled image instead of a file control.",
  Path: () => "Use relative file paths without special characters.",
  Entry: () => "Include wallpaper.json or index.html.",
  ManifestSize: () => "Keep wallpaper.json under 64 KiB.",
  WidgetManifest: () => "Check the name, author, version and controls in widget.json.",
  WidgetManifestSize: () => "Keep widget.json under 16 KiB.",
  WidgetEntry: () => "Include widget.json or index.html.",
  ManifestRoom: () => "Leave room for wallpaper.json.",
  Entries: (detail) => "Include at most " + detail + " entries.",
  ArchiveSize: (detail) => "Keep the archive under " + detail + " MiB.",
  ExtractedSize: () => "Keep extracted files under 64 MiB.",
  Expansion: () => "The archive expands beyond the package limit.",
  Archive: () => "Choose a valid ZIP archive.",
  SymbolicLink: () => "Remove symbolic links from the archive.",
  DuplicatePath: (detail) => "Duplicate package path: " + detail,
  IncompleteFile: (detail) => "Incomplete file: " + detail,
  Scene: () => "Check the layers in the scene description.",
  SceneSize: () => "Keep scene descriptions under 64 KiB.",
  SceneBounds: () => "Keep every layer inside the scene.",
  SceneArtwork: (detail) => "Missing scene artwork: " + detail
} satisfies Record<string, (detail: string) => string>

/**
 * A wallpaper or widget package is rejected. `reason` names the failed rule and `detail` carries the path, control
 * name or limit it concerns, never file content. `message` is a short sentence for the person importing it.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class PackageError extends Schema.TaggedError<PackageError>("@envoyos/protocol/Wallpaper/PackageError")(
  "PackageError",
  {
    reason: Schema.Literals(Object.keys(packageMessages) as Array<keyof typeof packageMessages>),
    detail: Schema.optionalKey(Schema.String)
  }
) {
  override get message() {
    return packageMessages[this.reason](this.detail ?? "")
  }
}

/** @internal */
export function validateManifest(value: unknown, paths: ReadonlySet<string>): Result.Result<Manifest, PackageError> {
  return Result.gen(function*() {
    const manifest = yield* Schema.decodeUnknownResult(Manifest)(value).pipe(
      Result.mapError(() => new PackageError({ reason: "Manifest" }))
    )
    const reject = (reason: PackageError["reason"], detail?: string) =>
      Result.fail(new PackageError(detail === undefined ? { reason } : { reason, detail }))
    const requireFile = (path: string, format: RegExp) =>
      paths.has(path) && format.test(path) ? Result.void : reject("MissingFile", path)

    yield* requireFile(manifest.entry, entryFormats[manifest.type])
    if (manifest.preview) yield* requireFile(manifest.preview, imagePath)
    if (manifest.poster) yield* requireFile(manifest.poster, imagePath)

    if (manifest.type === "dynamic") {
      if (!manifest.dark && !manifest.schedule) return yield* reject("DarkImage")
      if (manifest.dark) yield* requireFile(manifest.dark, imagePath)

      const times = new Set<string>()

      for (const frame of manifest.schedule ?? []) {
        if (times.has(frame.at)) return yield* reject("DuplicateTime")
        times.add(frame.at)
        yield* requireFile(frame.entry, imagePath)
      }
    } else if (manifest.dark || manifest.schedule) return yield* reject("Schedule")

    for (const sound of manifest.soundtrack ?? []) {
      yield* requireFile(sound.entry, audioPath)
      if (sound.loop && sound.repeat !== undefined) return yield* reject("LoopOrRepeat", sound.label)
    }

    if (manifest.settings && manifest.type !== "web") return yield* reject("ControlsNeedWeb")

    for (const [name, field] of Object.entries(manifest.settings ?? {})) {
      if (!Schema.is(key)(name) || Object.hasOwn(Object.prototype, name)) return yield* reject("ControlName", name)
      if (
        field.type === "slider" &&
        (field.min >= field.max || field.default < field.min || field.default > field.max || (field.step ?? 1) <= 0)
      ) {
        return yield* reject("ControlRange", name)
      }
      if (field.type === "select" && !field.options.includes(field.default)) {
        return yield* reject("ControlOption", name)
      }
      if (field.type === "image" && field.default) yield* requireFile(field.default, imagePath)
    }

    return manifest
  })
}
