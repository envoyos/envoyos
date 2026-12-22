/**
 * Third-party image pins. `infrastructure/images.Dockerfile` lists each image once so Dependabot can update it; every
 * other pin must match it, and host and topology code read the pins instead of copying them.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect, FileSystem } from "effect"

const source = "infrastructure/images.Dockerfile"

/** Files that may pin an image, as long as the pin equals `images.Dockerfile`. */
const pinned = ["infrastructure", "scripts/perf", "scripts/test", "apps/host/test/fixtures"]

/** Code that must take its images from the signed release or `images.Dockerfile`. */
const unpinned = ["apps/host/src", "scripts/topology"]

const reference = /([a-z0-9][a-z0-9._/-]*(?::[\w.-]+)?)@(sha256:[a-f0-9]{64})/g

/**
 * One pinned image: its repository, optional tag and digest, and the full reference.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Pin {
  readonly repository: string
  readonly tag: string | undefined
  readonly digest: string
  readonly ref: string
}

function pinOf(ref: string, digest: string): Pin {
  const name = ref.slice(0, ref.indexOf("@"))
  const colon = name.lastIndexOf(":")
  const tagged = colon > name.lastIndexOf("/")

  return {
    repository: tagged ? name.slice(0, colon) : name,
    tag: tagged ? name.slice(colon + 1) : undefined,
    digest,
    ref
  }
}

/**
 * Reads `FROM <ref>@sha256:… AS <name>` lines into pins by stage name.
 * @stability unstable
 * @category parsing
 * @since 0.0.1
 */
export function parsePins(text: string): ReadonlyMap<string, Pin> {
  const pins = new Map<string, Pin>()

  for (const [, ref, digest, name] of text.matchAll(/^FROM (\S+@(sha256:[a-f0-9]{64})) AS ([a-z0-9-]+)$/gm)) {
    pins.set(name, pinOf(ref, digest))
  }

  return pins
}

/**
 * Reads the pins from `infrastructure/images.Dockerfile`.
 * @stability unstable
 * @category reading
 * @since 0.0.1
 */
export const readPins = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  return parsePins(yield* fs.readFileString(source))
})

/**
 * Lists each pin in `pinned` files that differs from `pins`, and each pin at all in `unpinned` files.
 * @stability unstable
 * @category checking
 * @since 0.0.1
 */
export function pinProblems(
  pins: ReadonlyMap<string, Pin>,
  pinned: ReadonlyMap<string, string>,
  unpinned: ReadonlyMap<string, string>
): Array<string> {
  const known = [...pins.values()]
  const problems: Array<string> = []

  for (const [file, text] of pinned) {
    for (const [ref, , digest] of text.matchAll(reference)) {
      const found = pinOf(ref, digest)
      // A repository may be pinned once per tag, such as node's Debian and Alpine variants.
      const variants = known.filter((item) => item.repository === found.repository)
      const pin = variants.find((item) => item.tag === found.tag) ?? variants[0]
      if (!pin) {
        problems.push(file + " pins " + ref + ", which " + source + " does not list.")
      } else if (pin.digest !== found.digest || (found.tag !== undefined && pin.tag !== found.tag)) {
        problems.push(file + " pins " + ref + ". Use " + pin.ref + " from " + source + ".")
      }
    }
  }
  for (const [file, text] of unpinned) {
    for (const [ref] of text.matchAll(reference)) {
      problems.push(file + " pins " + ref + ". Read it from the signed release or " + source + ".")
    }
  }

  return problems
}

const readTree = Effect.fnUntraced(function*(directories: ReadonlyArray<string>) {
  const fs = yield* FileSystem.FileSystem
  const files = new Map<string, string>()

  for (const directory of directories) {
    if (!(yield* fs.exists(directory))) continue
    for (const name of yield* fs.readDirectory(directory, { recursive: true })) {
      const file = directory + "/" + name
      if (file === source || (yield* fs.stat(file)).type !== "File") continue
      files.set(file, yield* fs.readFileString(file))
    }
  }

  return files
})

/**
 * Checks the repository's pins against `infrastructure/images.Dockerfile`.
 * @stability unstable
 * @category checking
 * @since 0.0.1
 */
export const checkPins = Effect.gen(function*() {
  return pinProblems(yield* readPins, yield* readTree(pinned), yield* readTree(unpinned))
})
