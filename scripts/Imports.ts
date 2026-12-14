/**
 * Workspace dependency rules for browser bundles, server modules and product packages.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Console, Effect, FileSystem, Path, Schema } from "effect"
import { Command } from "effect/cli"
import { isBuiltin } from "node:module"
import { posix } from "node:path"
import { parseSync } from "oxc-parser"

const browser =
  /^(fixtures\/apps|apps\/(home|console|uikit|share)|packages\/(client|ui|react|protocol|api|sdk)|modules\/[^/]+\/(web|ui|extension|uikit))\//
const server =
  /^(core\/|apps\/(server|worker)\/|scripts\/|modules\/[^/]+\/server\/|@envoyos\/(core|crypto|runtime|database|storage|sharing|identity|server|worker|workflows|events|ai|agents|mcp|recovery|telemetry|notifications|integrations|cache|search|settings|[^/]+-server)(\/|$)|@effect\/(platform-node|sql-pg))/

function checkBoundary(file: string, target: string) {
  if (file.startsWith("core/") && /^(apps|modules|fixtures\/apps)\//.test(target)) {
    return "core cannot import an application"
  }
  if (/^packages\/(sdk|runtime|testing)\/src\//.test(file)) {
    const source = file.split("/")[1]
    const allowed = target.startsWith("packages/" + source + "/src/") ||
      (source !== "sdk" && target.startsWith("packages/sdk/src/"))
    if (!allowed && /^(packages|core|scripts|apps|modules|fixtures|@envoyos)\//.test(target)) {
      return "app contracts cannot depend on private host code"
    }
  }
  const nodeTool = /\/(?:test\/(?:fixtures|unit)\/|vite\.config\.ts$)/.test(file)
  if (
    browser.test(file) &&
    (target.startsWith("packages/runtime/") || server.test(target) || (!nodeTool && isBuiltin(target)))
  ) {
    return "browser code cannot import server code"
  }
  const product = file.match(/^modules\/([^/]+)\//)?.[1]
  if (product && target.startsWith("modules/") && !target.startsWith("modules/" + product + "/")) {
    return "use a shared contract instead of another product's internals"
  }
  if (/(^|\/)research\//.test(target)) return "research is local to the checkout"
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
    function link(spec: string, typeOnly: boolean) {
      const [scope, name, ...parts] = spec.split("/")
      const root = packages.get(scope + "/" + name)
      const target = spec.startsWith(".")
        ? posix.join(posix.dirname(file), spec)
        : root
        ? posix.join(root, "src", parts.join("/") || "index")
        : spec
      const reason = checkBoundary(file, target)
      if (reason) problems.push(file + " imports " + spec + ": " + reason)
      if (typeOnly) return
      const base = target.replace(/\.jsx?$/, "")
      const found = [target, base + ".ts", base + ".tsx", base + "/index.ts"].find((candidate) =>
        sources.has(candidate)
      )
      if (found) edges.push(found)
    }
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
      link(item.moduleRequest.value, item.entries.length > 0 && item.entries.every((x) => x.isType))
    }
    for (const item of result.module.staticExports) {
      for (const entry of item.entries) if (entry.moduleRequest) link(entry.moduleRequest.value, entry.isType)
    }
    for (const { moduleRequest } of result.module.dynamicImports) {
      const literal = text.slice(moduleRequest.start, moduleRequest.end)
      if (/^(['"]).*\1$/.test(literal)) link(literal.slice(1, -1), false)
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

const decodeManifest = Schema.decodeUnknownEffect(Schema.fromJsonString(Schema.Struct({
  name: Schema.optional(Schema.String)
})))

const scan = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const packages = new Map<string, string>()
  const manifests = yield* fs.glob([
    "{apps,core,packages}/*/package.json",
    "modules/*/*/package.json",
    "{scripts,fixtures/apps}/package.json"
  ])
  for (const file of manifests) {
    const manifest = yield* decodeManifest(yield* fs.readFileString(file)).pipe(
      Effect.mapError((error) => file + ": " + error.message)
    )
    if (manifest.name) packages.set(manifest.name, path.dirname(file))
  }
  const files = yield* fs.glob([
    "{apps,core,packages,modules,scripts,fixtures/apps}/**/*.{ts,tsx}",
    "!**/{dist,coverage,research,node_modules,.output}/**"
  ])
  const sources = yield* Effect.forEach(
    files,
    (file) => fs.readFileString(file).pipe(Effect.map((text) => [file, text] as const)),
    { concurrency: 16 }
  )
  return inspectImports(new Map(sources), packages)
})

/**
 * Fails the workspace check if any source file violates the import rules.
 *
 * @stability unstable
 * @category commands
 * @since 0.0.1
 */
export const circular = Command.make("circular", {}, () => Effect.gen(function*() {
  const problems = yield* scan
  if (problems.length > 0) return yield* Effect.fail(problems.join("\n"))
  yield* Console.log("Workspace import checks passed")
}))
