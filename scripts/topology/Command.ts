/**
 * `topology` writes every generated Compose stack, and `topology --check` fails when a checked-in stack differs.
 * @stability unstable
 * @since 0.0.1
 */
import { Console, Data, Effect, FileSystem, Path } from "effect"
import { Command, Flag } from "effect/cli"

import { readPins } from "../distribution/Images.ts"
import { render } from "./Render.ts"
import { pinned, stacks } from "./Services.ts"

/**
 * A checked-in stack no longer matches the service definition.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class TopologyStale extends Data.TaggedError("TopologyStale")<{
  readonly files: ReadonlyArray<string>
  readonly diff: string
}> {
  override get message() {
    return "Generated stacks are stale: " + this.files.join(", ") + ". Run pnpm topology.\n" + this.diff
  }
}

/**
 * `infrastructure/images.Dockerfile` lacks an image that a stack uses.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class TopologyPinMissing
  extends Data.TaggedError("TopologyPinMissing")<{ readonly names: ReadonlyArray<string> }>
{
  override get message() {
    return "infrastructure/images.Dockerfile lists no " + this.names.join(", ") + " stage."
  }
}

/**
 * The first lines where two texts differ, as `-` and `+` lines with their line number.
 * @stability unstable
 * @category checking
 * @since 0.0.1
 */
export function lineDiff(file: string, current: string, expected: string, limit = 10) {
  const before = current.split("\n")
  const after = expected.split("\n")
  const lines = ["--- " + file + " (checked in)", "+++ " + file + " (generated)"]

  for (let index = 0; index < Math.max(before.length, after.length) && lines.length < limit + 2; index++) {
    if (before[index] === after[index]) continue

    if (before[index] !== undefined) lines.push(index + 1 + " - " + JSON.stringify(before[index]))
    if (after[index] !== undefined) lines.push(index + 1 + " + " + JSON.stringify(after[index]))
  }

  return lines.join("\n")
}

/**
 * Renders every stack under `root`. With `check` it writes nothing and fails with `TopologyStale` and a diff when any
 * checked-in file differs. Returns the files it wrote.
 * @stability unstable
 * @category commands
 * @since 0.0.1
 */
export const generateStacks = Effect.fnUntraced(function*(root: string, check: boolean) {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const stale: Array<string> = []
  const diffs: Array<string> = []
  const pins = yield* readPins
  const missing = pinned.filter((name) => !pins.has(name))
  if (missing.length > 0) return yield* new TopologyPinMissing({ names: missing })

  for (const stack of stacks) {
    const file = path.join(root, stack.file)
    const text = render(stack, pins)
    const current = (yield* fs.exists(file)) ? yield* fs.readFileString(file) : ""
    if (current === text) continue

    stale.push(stack.file)
    diffs.push(lineDiff(stack.file, current, text))
    if (!check) yield* fs.writeFileString(file, text)
  }

  if (check && stale.length > 0) return yield* new TopologyStale({ files: stale, diff: diffs.join("\n") })

  return stale
})

/**
 * `topology [--check]` over the working directory.
 * @stability unstable
 * @category commands
 * @since 0.0.1
 */
export const topology = Command.make("topology", {
  check: Flag.Boolean("check").pipe(
    Flag.withDescription("Fail with a diff when a generated stack is out of date instead of writing it"),
    Flag.withDefault(false)
  )
}, ({ check }) =>
  Effect.gen(function*() {
    const written = yield* generateStacks(".", check)

    yield* Console.log(written.length === 0 ? "Generated stacks are current" : "Wrote " + written.join(", "))
  })).pipe(Command.withDescription("Generate the Compose stacks from scripts/topology/Services.ts"))
