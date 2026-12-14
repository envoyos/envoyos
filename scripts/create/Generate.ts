/**
 * Validate every target before touching the registry. Publish the descriptor last.
 * @stability unstable
 * @since 0.0.1
 */
import { Application, reserved } from "@envoyos/protocol/Application"
import { Console, Effect, FileSystem, Path, Schema } from "effect"

import { adapter, installed } from "./Server.ts"
import { project } from "./Templates.ts"

const registry = "packages/protocol/src/products.json"
const valid = Schema.is(Application.fields.id)
const kinds = ["app", "job", "widget", "integration", "command"]

/**
 * Generate relative to the workspace root. Exclusive creation protects edited files.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const generate = Effect.fnUntraced(function*(args: ReadonlyArray<string>) {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const words = args.filter((arg) => !arg.startsWith("--"))
  const [kind, id, name] = words
  const headless = args.includes("--headless")
  const server = args.includes("--server")
  const system = args.includes("--system")

  if (
    !kind || !kinds.includes(kind) || !id || !valid(id) || words.length !== (kind === "app" ? 2 : 3) ||
    (name && !valid(name)) ||
    args.some((arg) => arg.startsWith("--") && !["--headless", "--system", "--server", "--preview"].includes(arg)) ||
    (system && headless) || ((headless || system || server) && kind !== "app")
  ) {
    return yield* Effect.fail(
      "Usage: create app <id> [--system | --headless] [--server] or create widget|command|job|integration <app> <name> [--preview]"
    )
  }

  const root = "modules/" + id
  const original = yield* fs.readFileString(registry)
  const records = yield* Schema.decodeUnknownEffect(
    Schema.fromJsonString(Schema.Array(Schema.Record(Schema.String, Schema.Unknown)))
  )(original)
  const current = records.find((record) => record.id === id)
  const files = new Map<string, string>()
  const key = id + "." + name
  const next = { ...current, id }

  if (kind === "app") {
    if (
      current || reserved.includes(id) || ["alpha", "beta", "home", "uikit", "pg-catalog"].includes(id) ||
      id.startsWith("pg-") || id.length > 59
    ) return yield* Effect.fail("Reserved or existing application: " + id)

    for (const group of ["apps", "packages", "core", "modules"]) {
      if (!(yield* fs.exists(group))) continue

      for (const item of yield* fs.readDirectory(group)) {
        const folder = group + "/" + item
        if ((yield* fs.stat(folder)).type !== "Directory") continue
        const candidates = group === "modules" ? ["web", "domain"].map((child) => folder + "/" + child) : [folder]

        for (const candidate of candidates) {
          const file = candidate + "/package.json"
          if (!(yield* fs.exists(file))) continue

          const manifest = yield* Schema.decodeUnknownEffect(
            Schema.fromJsonString(Schema.Struct({ name: Schema.String }))
          )(yield* fs.readFileString(file))
          if ([id, id + "-web", id + "-domain"].includes(manifest.name.replace(/^@envoyos\//, ""))) {
            return yield* Effect.fail("Package collision: " + manifest.name)
          }
        }
      }
    }

    if (yield* fs.exists(root)) {
      if ((yield* fs.readDirectory(root)).some((item) => item !== "research")) {
        return yield* Effect.fail("Module directory is occupied.")
      }
    }

    Object.assign(next, { name: id, commands: [], capabilities: headless ? [] : ["web"] })

    if (server) {
      Object.assign(next, { server: true })
      files.set("../../apps/server/src/modules/" + id + "/Runtime.ts", adapter(id))
    }

    for (const [file, source] of project(id, headless ? "headless" : system ? "system" : "independent")) {
      files.set(file, source)
    }
  } else {
    if (!current) return yield* Effect.fail("Create the application first.")

    const group = kind === "command" ? "actions" : kind + "s"
    const entries = current[group] ?? []
    if (!Array.isArray(entries) || entries.some((entry) => entry === key || entry.id === key)) {
      return yield* Effect.fail("Already registered: " + key)
    }

    const action = { id: key, title: name, permission: id + ".read", destination: "/" + name }
    const extension = kind === "widget"
      ? { ...action, version: 1, refreshSeconds: 300 }
      : kind === "command"
      ? action
      : { id: key, version: 1, ...(kind === "job" ? { schedule: null } : { scopes: [] }) }

    Object.assign(next, { [group]: [...entries, kind === "widget" || kind === "command" ? extension : key] })
    if (kind === "command") Object.assign(next, { commands: [...(current.commands as Array<string>), key] })

    files.set(kind + "s/" + name + ".json", JSON.stringify(extension, null, 2) + "\n")
  }

  const updated = [...records.filter((record) => record !== current), next].sort((left, right) =>
    String(left.id).localeCompare(String(right.id))
  )
  yield* Schema.decodeUnknownEffect(Schema.Array(Application))(
    updated.map((record) => ({ ...record, host: record.id + ".localhost", proxy: false }))
  )

  const imports = "apps/server/src/modules/Installed.ts"
  if (server) {
    if ((yield* fs.readFileString(imports)) !== installed(records)) {
      return yield* Effect.fail("Server registrations changed. Check " + imports)
    }
    yield* Console.log("~ " + imports)
  }

  for (const file of files.keys()) {
    const target = path.join(root, file)
    if (yield* fs.exists(target)) return yield* Effect.fail("Refusing to overwrite " + target)

    yield* Console.log("+ " + target)
  }
  yield* Console.log("~ " + registry)
  if (args.includes("--preview")) return

  const created: Array<string> = []
  const pending = registry + ".pending"

  yield* Effect.acquireUseRelease(
    fs.writeFileString(pending, JSON.stringify(updated, null, 2) + "\n", { flag: "wx" }),
    () =>
      Effect.gen(function*() {
        if ((yield* fs.readFileString(registry)) !== original) {
          return yield* Effect.fail("Registry changed. Retry generation.")
        }

        for (const folder of ["plan", "progress", "scratchpad"]) {
          yield* fs.makeDirectory(root + "/research/" + folder, { recursive: true })
        }

        for (const [file, source] of files) {
          const target = path.join(root, file)

          yield* fs.makeDirectory(path.dirname(target), { recursive: true })
          yield* fs.writeFileString(target, source, { flag: "wx" })
          created.push(target)
        }

        if (server) {
          if ((yield* fs.readFileString(imports)) !== installed(records)) {
            return yield* Effect.fail("Server registrations changed. Check " + imports)
          }
          yield* fs.writeFileString(imports + ".pending", installed(updated), { flag: "wx" })
          yield* fs.rename(imports + ".pending", imports)
        }
        yield* fs.rename(pending, registry)
      }).pipe(Effect.onError(() => Console.error("Incomplete generation. Created files: " + created.join(", ")))),
    () => fs.remove(pending, { force: true }).pipe(Effect.orDie)
  )
})
