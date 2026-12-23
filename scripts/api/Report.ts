/**
 * Reports the public declarations of every published package and fails when a `stable` one breaks. Each public
 * entry of a package whose `package.json` has `"private": false` gets `packages/<pkg>/api/<entry>.d.ts.md`, written
 * from the `.d.ts` files that `pnpm typecheck` builds.
 * @stability unstable
 * @since 0.0.1
 */
import { Console, Effect, FileSystem, Schema } from "effect"
import { Command, Flag } from "effect/cli"

import { type Break, breaks, type Declaration, declarations, parseReport, renderReport } from "./Declarations.ts"

class ApiReportFailed extends Schema.TaggedError<ApiReportFailed>("@envoyos/scripts/api/ApiReportFailed")(
  "ApiReportFailed",
  {
    message: Schema.String,
    problems: Schema.Array(Schema.String)
  }
) {}

interface Report {
  readonly pkg: string
  readonly entry: string
  readonly file: string
  readonly items: ReadonlyArray<Declaration>
}

const PackageJson = Schema.fromJsonString(Schema.Struct({
  name: Schema.String,
  private: Schema.optional(Schema.Boolean),
  exports: Schema.optional(Schema.Record(Schema.String, Schema.Unknown))
}))

// The manifest's JSON Schema is part of the contract an app ships, so it follows the stability of `Manifest`.
const schemaSnapshot = {
  source: "packages/sdk/manifest.schema.json",
  pkg: "@envoyos/sdk",
  entry: "@envoyos/sdk/manifest.schema.json",
  file: "packages/sdk/api/manifest.schema.json.md",
  follows: { file: "packages/sdk/api/Manifest.d.ts.md", kind: "const", name: "Manifest" }
} as const

const typesOf = (target: unknown) =>
  typeof target === "object" && target !== null && "types" in target && typeof target.types === "string" &&
    target.types.endsWith(".d.ts")
    ? target.types
    : undefined

const generate = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  const reports: Array<Report> = []
  const missing: Array<string> = []

  for (const manifest of (yield* fs.glob("packages/*/package.json")).sort()) {
    const dir = manifest.slice(0, -"/package.json".length)
    const pkg = yield* Schema.decodeUnknownEffect(PackageJson)(yield* fs.readFileString(manifest))
    if (pkg.private !== false) continue

    for (const [key, target] of Object.entries(pkg.exports ?? {})) {
      const types = typesOf(target)
      if (types === undefined) continue
      const declarationFile = dir + "/" + types.replace(/^\.\//, "")
      if (!(yield* fs.exists(declarationFile))) {
        missing.push(declarationFile)
        continue
      }
      const name = key === "." ? "index" : key.replace(/^\.\//, "")
      reports.push({
        pkg: pkg.name,
        entry: pkg.name + key.slice(1),
        file: dir + "/api/" + name + ".d.ts.md",
        items: declarations(yield* fs.readFileString(declarationFile))
      })
    }
  }

  if (missing.length > 0) {
    return yield* new ApiReportFailed({
      message: "Missing built declarations. Run pnpm typecheck first:\n" + missing.join("\n"),
      problems: missing
    })
  }

  if (yield* fs.exists(schemaSnapshot.source)) {
    const followed = reports.find((report) => report.file === schemaSnapshot.follows.file)?.items.find((item) =>
      item.kind === schemaSnapshot.follows.kind && item.name === schemaSnapshot.follows.name
    )
    const text = JSON.stringify(JSON.parse(yield* fs.readFileString(schemaSnapshot.source)), null, 2)
    reports.push({
      pkg: schemaSnapshot.pkg,
      entry: schemaSnapshot.entry,
      file: schemaSnapshot.file,
      items: [{ name: "Manifest", kind: "schema", stability: followed?.stability ?? "unstable", text }]
    })
  }

  return reports
})

const committed = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  const files = (yield* fs.glob("packages/*/api/**/*.md")).sort()
  return yield* Effect.forEach(
    files,
    (file) => fs.readFileString(file).pipe(Effect.map((text) => [file, text] as const))
  )
})

// A note is a changeset that names the package in its front matter and each broken declaration id in its body, so
// the release that ships the break also explains it.
const acknowledged = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  const files = (yield* fs.glob(".changeset/*.md")).filter((file) => !file.endsWith("README.md"))
  const notes = yield* Effect.forEach(files, (file) => fs.readFileString(file))
  return (pkg: string, id: string) =>
    notes.some((note) => {
      const [, front = "", body = ""] = note.split(/^---$/m)
      return front.includes("\"" + pkg + "\"") && new RegExp(id.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&") + "(?![\\w$])")
        .test(body)
    })
})

const describe = ({ id, kind, change }: Break) => id + " (" + kind + ") " + change

/**
 * Compares the reports with the built declarations. Without flags it only reads: it fails when a `stable`
 * declaration changed, was removed or lost its tag, or when a report is out of date. `--update` writes the
 * reports when nothing stable broke. `--accept` also writes stable breaks, once a changeset for the package names
 * each broken declaration id, such as `@envoyos/sdk/Manifest#Manifest`.
 * @stability unstable
 * @category commands
 * @since 0.0.1
 */
export const api = Command.make("api", {
  update: Flag.Boolean("update").pipe(
    Flag.withDescription("Write the reports when no stable declaration broke"),
    Flag.withDefault(false)
  ),
  accept: Flag.Boolean("accept").pipe(
    Flag.withDescription("Write the reports including stable breaks that a changeset names"),
    Flag.withDefault(false)
  )
}, ({ update, accept }) =>
  Effect.gen(function*() {
    const fs = yield* FileSystem.FileSystem
    const reports = yield* generate
    const previous = new Map(yield* committed)
    const rendered = new Map(reports.map((report) => [report.file, renderReport(report.entry, report.items)]))

    const found = reports.flatMap((report) => {
      const text = previous.get(report.file)
      return text === undefined
        ? []
        : breaks(report.entry, parseReport(text), report.items).map((item) => ({ report, item }))
    })
    // A report whose entry is gone breaks each stable declaration it held.
    for (const [file, text] of previous) {
      if (rendered.has(file)) continue
      const entry = text.match(/^# (\S+)/)?.[1] ?? file
      const pkg = entry.match(/^@[^/]+\/[^/]+/)?.[0] ?? entry
      for (const item of breaks(entry, parseReport(text), [])) {
        found.push({ report: { pkg, entry, file, items: [] }, item })
      }
    }

    if (found.length > 0) {
      const covered = accept ? yield* acknowledged : () => false
      const open = found.filter(({ report, item }) => !covered(report.pkg, item.id)).map(({ item }) => describe(item))
      if (open.length > 0) {
        const hint = accept
          ? "Add a changeset for the package that names each id above, then run pnpm api --accept again."
          : "Keep the old declaration, or deprecate it first. To ship the break, add a changeset that names each id" +
            " and run pnpm api --accept."
        return yield* new ApiReportFailed({
          message: "Stable declarations broke:\n" + open.join("\n") + "\n" + hint,
          problems: open
        })
      }
    }

    const stale = [...rendered].filter(([file, text]) => previous.get(file) !== text).map(([file]) => file)
    const removed = [...previous.keys()].filter((file) => !rendered.has(file))

    if (!update && !accept) {
      const changed = [...stale, ...removed].sort()
      if (changed.length === 0) return yield* Console.log("API reports are current")

      // CI runs this read-only form, so a stale report must fail there or unstable changes merge unrecorded.
      return yield* new ApiReportFailed({
        message: "No stable declaration broke. Out of date, run pnpm api --update:\n" + changed.join("\n"),
        problems: changed
      })
    }

    for (const file of stale) {
      yield* fs.makeDirectory(file.slice(0, file.lastIndexOf("/")), { recursive: true })
      yield* fs.writeFileString(file, rendered.get(file) ?? "")
    }
    for (const file of removed) yield* fs.remove(file)

    const written = [...stale, ...removed].length
    yield* Console.log(written === 0 ? "API reports are current" : "Updated " + written + " API reports")
  }))
