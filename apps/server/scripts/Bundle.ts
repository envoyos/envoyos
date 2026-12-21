/**
 * Bundle each server entry point into `bundle/`, so a process loads only the code its entry reaches. Native packages
 * stay external and are copied with their installed dependencies into `bundle/node_modules`, so the bundle directory
 * runs on its own. Run from `apps/server`.
 * @stability unstable
 * @since 0.0.1
 */
import { cpSync, existsSync, readFileSync, realpathSync } from "node:fs"
import { isBuiltin } from "node:module"
import { dirname, join } from "node:path"
import { build } from "vite"

const entries = [
  "main",
  "Operator",
  "Migrate",
  "Healthcheck",
  "RecoveryOperator",
  "ProviderProbe",
  "Bootstrap",
  "RecoverOwner",
  "Search",
  "Storage"
]

// Native addons cannot be bundled. `pg` requires `pg-native` only for its optional native client, which EnvoyOS never
// installs or uses, so it is external and not copied.
const natives = ["sharp"]
const external = new Set([...natives, "pg-native"])

await build({
  configFile: false,
  publicDir: false,
  logLevel: "warn",
  resolve: { mainFields: ["module", "main"], conditions: ["workspace-source", "node", "import"] },
  build: {
    target: "node26",
    outDir: "bundle",
    emptyOutDir: true,
    minify: false,
    sourcemap: false,
    lib: {
      entry: Object.fromEntries(entries.map((name) => [name, "src/" + name + ".ts"])),
      formats: ["es"],
      fileName: (_format, name) => name + ".js"
    },
    rolldownOptions: {
      platform: "node",
      external: (id) => isBuiltin(id) || external.has(id.split("/")[0]!),
      // Shared code and on-demand providers become chunks, so a dynamic import loads only its own provider.
      output: { chunkFileNames: "chunks/[name]-[hash].js" }
    }
  }
})

// Node resolves a package from the nearest `node_modules` up the tree, as pnpm's links expect.
function locate(name: string, from: string) {
  for (let directory = from; directory !== dirname(directory); directory = dirname(directory)) {
    const candidate = join(directory, "node_modules", name)
    if (existsSync(join(candidate, "package.json"))) return realpathSync(candidate)
  }
}

const copied = new Set<string>()
function copy(name: string, from: string, optional: boolean) {
  if (copied.has(name)) return
  const source = locate(name, from)
  if (!source) {
    if (optional) return
    throw new Error("Cannot find " + name + " from " + from)
  }

  copied.add(name)
  cpSync(source, join("bundle/node_modules", name), { recursive: true, dereference: true })

  const manifest = JSON.parse(readFileSync(join(source, "package.json"), "utf8")) as {
    readonly dependencies?: Record<string, string>
    readonly optionalDependencies?: Record<string, string>
  }
  for (const dependency of Object.keys(manifest.dependencies ?? {})) copy(dependency, source, false)
  // Platform builds are optional dependencies. Only the one installed for this platform exists.
  for (const dependency of Object.keys(manifest.optionalDependencies ?? {})) copy(dependency, source, true)
}

for (const name of natives) copy(name, process.cwd(), false)
