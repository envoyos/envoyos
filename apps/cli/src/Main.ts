#!/usr/bin/env node
/**
 * Human and JSON terminal interface. Local development commands run separately.
 * @stability unstable
 * @since 0.0.1
 */
import { NodeRuntime, NodeServices } from "@effect/platform-node"
import { Console, Effect, Schema } from "effect"
import { ChildProcess, ChildProcessSpawner } from "effect/process"
import process from "node:process"
import { fileURLToPath } from "node:url"

import { remote } from "./Remote.ts"

const operations = new Map([
  ["clients", "revoke"],
  ["bindings", "binding-revoke"],
  ["invites", "cancel"],
  ["shares", "share-revoke"]
])
const args = process.argv.slice(2)
const json = args.includes("--json")
const follow = args.includes("--follow")
const words = args.filter((word) => word !== "--json" && word !== "--follow")
const [command, verb, id] = words
const usage =
  "personal-os create | dev | login | logout | doctor | apps list | apps inspect <id> | jobs list | machines | logs [--follow] | backup status | clients, invites, shares, bindings list or revoke <id> [--json]"

const print = (result: unknown) => Console.log(JSON.stringify(result, null, json ? undefined : 2))

const program = Effect.gen(function*() {
  if (!command || command === "--help") return yield* Console.log(usage)
  if (words.join(" ") === "db migrate") {
    return yield* Effect.fail("Denied. Use pnpm db:migrate with a privileged operator profile.")
  }

  if (command === "dev" || command === "create") {
    const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
    const script = fileURLToPath(new URL("../../../scripts/create/Main.ts", import.meta.url))
    const exit = yield* spawner.exitCode(
      ChildProcess.make(process.execPath, ["--conditions=workspace-source", script, ...args], {
        stdout: "inherit",
        stderr: "inherit"
      })
    ).pipe(Effect.mapError(() => "Unable to run workspace command."))

    process.exitCode = exit
    return
  }

  const api = yield* remote

  if (follow && command !== "logs") return yield* Effect.fail(usage)
  if (words.length === 1) {
    if (command === "doctor") return yield* print(yield* api.doctor)
    if (command === "login") return yield* print(yield* api.login)
    if (command === "logout" || command === "machines") return yield* print(yield* api.read(command))
    if (command === "logs") {
      let previous = new Set<string>()
      while (true) {
        const rows = yield* api.read("logs")
        if (!Array.isArray(rows)) return yield* Effect.fail("Invalid log response.")

        const current = new Set<string>()
        for (const row of rows) {
          const key = JSON.stringify(row)
          current.add(key)
          if (!previous.has(key)) yield* print(row)
        }

        previous = current
        if (!follow) return

        yield* Effect.sleep("5 seconds")
      }
    }
  }

  if (
    words.length === 2 &&
    ((verb === "list" && (operations.has(command) || command === "apps" || command === "jobs")) ||
      (command === "backup" && verb === "status"))
  ) {
    return yield* print(yield* api.read(command))
  }

  if (words.length !== 3 || !id) return yield* Effect.fail(usage)

  if (command === "apps" && verb === "inspect") {
    const apps = yield* api.read(command)
    const app = Array.isArray(apps) && apps.find((item) => item.id === id)
    if (!app) return yield* Effect.fail("Unknown application.")

    return yield* print(app)
  }

  const operation = operations.get(command)
  if (!operation || verb !== "revoke" || !Schema.is(Schema.String.check(Schema.isUUID()))(id)) {
    return yield* Effect.fail(usage)
  }

  const rows = yield* api.read(command)
  const target = Array.isArray(rows) && rows.find((row) => row.id === id)
  if (!target) return yield* Effect.fail("Unknown grant.")

  const link = new URL(api.auth)
  link.searchParams.set("revoke", operation)
  link.searchParams.set("id", id)
  if (command === "bindings") link.searchParams.set("revision", String(target.revision))

  yield* Console.error("Review and confirm in your browser: " + link.href)

  return yield* print({ status: "awaiting-confirmation", id })
})

NodeRuntime.runMain(program.pipe(
  Effect.provide(NodeServices.layer),
  Effect.catch((message) => Effect.gen(function*() {
    process.exitCode = message === usage ? 2 : 1
    yield* Console.error(message)
  }))
))
