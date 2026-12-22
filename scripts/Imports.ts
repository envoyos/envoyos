/**
 * Workspace dependency rules for browser bundles, server modules and SDK packages.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Console, Effect, FileSystem, Path, Schema } from "effect"
import { Command } from "effect/cli"
import { isBuiltin } from "node:module"
import { posix } from "node:path"
import { parseSync } from "oxc-parser"

/**
 * A workspace package manifest is unreadable, or source files break the import rules. `problems` lists each one.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class ImportCheckFailed
  extends Schema.TaggedError<ImportCheckFailed>("@envoyos/scripts/Imports/ImportCheckFailed")(
    "ImportCheckFailed",
    {
      message: Schema.String,
      problems: Schema.Array(Schema.String)
    }
  )
{}

const browser = /^(fixtures\/apps|apps\/(home|console|uikit|share)|packages\/(?!runtime\/)[^/]+)\//
// Every domain may import these, so they import no other core package and never form a cycle.
const leaf = /^core\/(crypto|database|limits|cache|telemetry)\//
const server =
  /^(core\/|apps\/(cli|host|server|worker)\/|packages\/runtime\/|scripts\/|@envoyos\/|@effect\/(platform-node|sql-pg))/

function checkBoundary(file: string, target: string) {
  if (file.startsWith("core/") && /^(apps|fixtures\/apps)\//.test(target)) {
    return "core cannot import an application"
  }
  const owner = leaf.exec(file)?.[1]
  const imported = /^core\/([^/]+)\//.exec(target)?.[1]
  if (owner && imported && imported !== owner) {
    return "core/" + owner + " is a leaf and cannot import another core package"
  }
  if (/^packages\/(sdk|runtime|testing|react|ui|preview)\/src\//.test(file)) {
    const source = file.split("/")[1]
    // The preview kit's panel renders with the public React bindings and UI kit.
    const allowed = target.startsWith("packages/" + source + "/src/") ||
      (source !== "sdk" && target.startsWith("packages/sdk/src/")) ||
      (source === "preview" && /^packages\/(react|ui)\/src\//.test(target))
    if (!allowed && /^(packages|core|scripts|apps|fixtures|@envoyos)\//.test(target)) {
      return "app contracts cannot depend on private host code"
    }
  }
  const nodeTool = /\/(?:test\/(?:fixtures|unit)\/|vite\.config\.ts$)/.test(file)
  if (
    browser.test(file) &&
    (server.test(target) || (!nodeTool && isBuiltin(target)))
  ) {
    return "browser code cannot import server code"
  }
  if (/(^|\/)research\//.test(target)) return "research is local to the checkout"
}

type Reference = { readonly spec: string; readonly typeOnly: boolean; readonly deferred: boolean }

function resolve(file: string, spec: string, packages: ReadonlyMap<string, string>) {
  const [scope, name, ...parts] = spec.split("/")
  const root = packages.get(scope + "/" + name)
  return spec.startsWith(".")
    ? posix.join(posix.dirname(file), spec)
    : root
    ? posix.join(root, "src", parts.join("/") || "index")
    : spec
}

function locate(sources: ReadonlyMap<string, string>, target: string) {
  const base = target.replace(/\.jsx?$/, "")
  return [target, base + ".ts", base + ".tsx", base + "/index.ts"].find((candidate) => sources.has(candidate))
}

function references(text: string, module: ReturnType<typeof parseSync>["module"]) {
  const found: Array<Reference> = []
  for (const item of module.staticImports) {
    found.push({
      spec: item.moduleRequest.value,
      typeOnly: item.entries.length > 0 && item.entries.every((x) => x.isType),
      deferred: false
    })
  }
  for (const item of module.staticExports) {
    for (const entry of item.entries) {
      if (entry.moduleRequest) found.push({ spec: entry.moduleRequest.value, typeOnly: entry.isType, deferred: false })
    }
  }
  for (const { moduleRequest } of module.dynamicImports) {
    const literal = text.slice(moduleRequest.start, moduleRequest.end)
    if (/^(['"]).*\1$/.test(literal)) found.push({ spec: literal.slice(1, -1), typeOnly: false, deferred: true })
  }
  return found
}

/**
 * Returns parse errors, boundary violations and runtime cycles for a map of workspace-relative source paths.
 *
 * @stability unstable
 * @category validation
 * @since 0.0.1
 */
export function inspectImports(sources: ReadonlyMap<string, string>, packages: ReadonlyMap<string, string>) {
  const problems: Array<string> = []
  const graph = new Map<string, Array<string>>()
  for (const [file, text] of sources) {
    const result = parseSync(file, text)
    for (const error of result.errors) problems.push(file + ": " + error.message)
    const edges: Array<string> = []
    graph.set(file, edges)
    for (const item of result.module.staticImports) {
      const source = item.moduleRequest.value
      if (source === "effect" || source.startsWith("effect/") || source.startsWith("@effect/")) {
        for (const { importName, localName } of item.entries) {
          const name = importName.name ?? source.split("/").at(-1)!
          if (localName.value.length < name.length) {
            problems.push(file + " imports " + name + " as " + localName.value + ": use the full Effect name")
          }
        }
      }
    }
    for (const { spec, typeOnly } of references(text, result.module)) {
      const target = resolve(file, spec, packages)
      const reason = checkBoundary(file, target)
      if (reason) problems.push(file + " imports " + spec + ": " + reason)
      if (typeOnly) continue
      const found = locate(sources, target)
      if (found) edges.push(found)
    }
  }
  const done = new Set<string>()
  const active = new Set<string>()
  function visit(file: string) {
    if (active.has(file)) {
      const path = Array.from(active)
      problems.push("Import cycle: " + [...path.slice(path.indexOf(file)), file].join(" -> "))
      return
    }
    if (done.has(file)) return
    active.add(file)
    for (const child of graph.get(file) ?? []) visit(child)
    active.delete(file)
    done.add(file)
  }
  for (const file of graph.keys()) visit(file)
  return problems
}

/**
 * Returns the external modules an entry point loads before it runs: every specifier outside `sources` reached through
 * static runtime imports and re-exports. Type-only references and dynamic imports are not followed.
 *
 * @stability unstable
 * @category validation
 * @since 0.0.1
 */
export function staticExternals(
  sources: ReadonlyMap<string, string>,
  packages: ReadonlyMap<string, string>,
  entry: string
) {
  const externals = new Set<string>()
  const seen = new Set<string>()
  const pending = [entry]
  while (pending.length > 0) {
    const file = pending.pop()!
    if (seen.has(file)) continue
    seen.add(file)

    const text = sources.get(file) ?? ""
    for (const { spec, typeOnly, deferred } of references(text, parseSync(file, text).module)) {
      if (typeOnly || deferred) continue
      const target = resolve(file, spec, packages)
      const found = locate(sources, target)
      if (found) pending.push(found)
      else externals.add(spec)
    }
  }
  return Array.from(externals).sort()
}

/**
 * Returns every file in `sources` that `entries` load at runtime: the entries themselves and every file reached through
 * static imports, re-exports and string-literal dynamic imports. Type-only references are not followed, because they
 * load no code. Specifiers outside `sources` are skipped.
 *
 * @stability unstable
 * @category validation
 * @since 0.0.1
 */
export function reachedSources(
  sources: ReadonlyMap<string, string>,
  packages: ReadonlyMap<string, string>,
  entries: Iterable<string>
) {
  const seen = new Set<string>()
  const pending = Array.from(entries)
  while (pending.length > 0) {
    const file = pending.pop()!
    if (seen.has(file)) continue
    seen.add(file)

    const text = sources.get(file) ?? ""
    for (const { spec, typeOnly } of references(text, parseSync(file, text).module)) {
      if (typeOnly) continue
      const found = locate(sources, resolve(file, spec, packages))
      if (found) pending.push(found)
    }
  }
  return seen
}

const decodeManifest = Schema.decodeUnknownEffect(Schema.fromJsonString(Schema.Struct({
  name: Schema.optional(Schema.String)
})))

/**
 * Reads every workspace source file and maps each package name to its directory, the inputs of `inspectImports` and
 * `staticExternals`. Paths are relative to the working directory, which must be the repository root.
 *
 * @stability unstable
 * @category validation
 * @since 0.0.1
 */
export const readWorkspace = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const packages = new Map<string, string>()
  const manifests = yield* fs.glob([
    "{apps,core,packages}/*/package.json",
    "{scripts,fixtures/*}/package.json"
  ])
  for (const file of manifests) {
    const manifest = yield* decodeManifest(yield* fs.readFileString(file)).pipe(
      Effect.mapError((error) =>
        new ImportCheckFailed({ message: "Fix " + file + ": " + error.message, problems: [file] })
      )
    )
    if (manifest.name) packages.set(manifest.name, path.dirname(file))
  }
  const files = yield* fs.glob([
    "{apps,core,packages,scripts,fixtures}/**/*.{ts,tsx}",
    "!**/{dist,coverage,research,node_modules,.output}/**"
  ])
  const sources = yield* Effect.forEach(
    files,
    (file) => fs.readFileString(file).pipe(Effect.map((text) => [file, text] as const)),
    { concurrency: 16 }
  )
  return { sources: new Map(sources), packages }
})

/**
 * Fails the workspace check if any source file violates the import rules.
 *
 * @stability unstable
 * @category commands
 * @since 0.0.1
 */
export const circular = Command.make("circular", {}, () => Effect.gen(function*() {
  const { sources, packages } = yield* readWorkspace
  const problems = inspectImports(sources, packages)
  if (problems.length > 0) {
    return yield* new ImportCheckFailed({
      message: "Workspace imports break the rules:\n" + problems.join("\n"),
      problems
    })
  }

  yield* Console.log("Workspace import checks passed")
}))
