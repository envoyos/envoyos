import { Console, Effect } from "effect"
import { Command } from "effect/cli"
import { globSync, readFileSync } from "node:fs"
import { isBuiltin } from "node:module"
import { dirname, posix } from "node:path"
import { parseSync } from "oxc-parser"

const browser =
  /^(apps\/(home|console|uikit)|packages\/(client|ui|react|protocol|api)|modules\/[^/]+\/(web|ui|extension|uikit))\//
const server =
  /^(core\/|apps\/server\/|scripts\/|modules\/[^/]+\/server\/|@envoyos\/(database|storage|identity|server|[^/]+-server)(\/|$)|@effect\/(platform-node|sql-pg))/

function checkBoundary(file: string, target: string) {
  if (file.startsWith("core/") && /^(apps|modules)\//.test(target)) return "core cannot import an application"
  if (browser.test(file) && (server.test(target) || isBuiltin(target))) return "browser code cannot import server code"
  const product = file.match(/^modules\/([^/]+)\//)?.[1]
  if (product && target.startsWith("modules/") && !target.startsWith("modules/" + product + "/")) {
    return "use a shared contract instead of another product's internals"
  }
  if (/(^|\/)research\//.test(target)) return "research is local to the checkout"
}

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
        ? posix.join(dirname(file), spec)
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

function scan() {
  const packages = new Map<string, string>()
  for (
    const path of globSync(["{apps,core,packages}/*/package.json", "modules/*/*/package.json", "scripts/package.json"])
  ) {
    const manifest: unknown = JSON.parse(readFileSync(path, "utf8"))
    if (typeof manifest === "object" && manifest && "name" in manifest && typeof manifest.name === "string") {
      packages.set(manifest.name, dirname(path))
    }
  }
  const files = globSync(["{apps,core,packages,modules,scripts}/**/*.{ts,tsx}"], {
    exclude: ["**/{dist,coverage,research,node_modules,.output}/**"]
  })
  return inspectImports(new Map(files.map((path) => [path, readFileSync(path, "utf8")])), packages)
}

export const circular = Command.make("circular", {}, () => Effect.gen(function*() {
  const problems = yield* Effect.try(scan)
  if (problems.length > 0) return yield* Effect.fail(problems.join("\n"))
  yield* Console.log("Workspace import checks passed")
}))
