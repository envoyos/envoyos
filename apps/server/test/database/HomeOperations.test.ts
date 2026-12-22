/**
 * Operations Home's palette runs: only those an app provides to Home whose input fits one line, only for the owner,
 * and each run carries a `HomeProof`.
 */
import { assert, layer } from "@effect/vitest"
import { GuestId } from "@envoyos/sdk/Identifiers"
import { expectFailure } from "@envoyos/testing/Failures"
import { runs } from "@envoyos/workflows/Schema"
import { eq } from "drizzle-orm"
import { Effect, type Schema } from "effect"
import { randomUUID } from "node:crypto"

import { homeOperations, operationOutcome, submitOperation } from "../../src/modules/system/Operations.ts"
import { seedInstallation } from "../fixtures/Installation.ts"
import { transactAs } from "../fixtures/Request.ts"
import { Postgres } from "../setup/Postgres.ts"

const inRuntime = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  Effect.flatMap(Postgres, ({ runtime }) => Effect.provide(effect, runtime))

// Job contracts are JSON Schema documents, as a signed release carries them.
const job = (name: string, properties: Schema.JsonObject = {}, required: ReadonlyArray<string> = []) => ({
  name,
  version: 1,
  timeout: 10000,
  attempts: 1,
  concurrency: 1,
  input: { type: "object", properties, required: [...required], additionalProperties: false },
  output: { type: "object" }
})

const provided = (name: string, audiences: ReadonlyArray<"home" | "mcp">) => ({
  name,
  version: 1,
  job: "notes." + name,
  title: name,
  description: "Fixture",
  risk: "write" as const,
  audiences: [...audiences]
})

// Refresh takes nothing and Capture one line. Sync is offered only to MCP, and Rename needs two fields.
const notes = seedInstallation({
  slug: "notes",
  name: "Notes",
  grants: ["jobs.run", "mcp.tools"],
  features: ["postgres"],
  manifest: {
    id: "notes",
    capabilities: { required: ["jobs.run", "mcp.tools"], optional: [] },
    jobs: [
      job("notes.refresh"),
      job("notes.capture", { text: { type: "string", title: "Note" } }, ["text"]),
      job("notes.sync"),
      job("notes.rename", { id: { type: "string" }, title: { type: "string" } }, ["id", "title"])
    ],
    provides: [
      provided("refresh", ["home"]),
      provided("capture", ["home"]),
      provided("sync", ["mcp"]),
      provided("rename", ["home"])
    ]
  }
})

const request = (app: string, name: string, input: Readonly<Record<string, string>> = {}) => ({
  app,
  name,
  version: 1,
  key: randomUUID(),
  input
})

layer(Postgres.layer, { timeout: "90 seconds" })("Home operations", (it) => {
  it.effect("lists only the operations provided to Home that take one line at most", () =>
    inRuntime(Effect.gen(function*() {
      const { installation, actor } = yield* notes

      const listed = (yield* transactAs(actor)(homeOperations())).filter((item) => item.app === installation.slug)

      assert.deepStrictEqual(listed.map((item) => [item.name, item.field?.label ?? null]), [
        ["refresh", null],
        ["capture", "Note"]
      ])
    })))

  it.effect("runs an operation for the owner with a HomeProof", () =>
    inRuntime(Effect.gen(function*() {
      const { db, installation, actor } = yield* notes

      const run = yield* transactAs(actor)(submitOperation(request(installation.slug, "capture", { text: "Milk" })))
      const outcome = yield* transactAs(actor)(operationOutcome(run))
      const [row] = yield* db.select().from(runs).where(eq(runs.id, run.id))

      assert.deepStrictEqual(outcome, { run: run.id, status: "running" })
      assert.containsSubset(row, {
        job: "notes.capture",
        input: { text: "Milk" },
        checkpoint: { _tag: "HomeProof", operation: "capture", version: 1 }
      })
    })))

  it.effect("refuses an operation the app provides only to another audience", () =>
    inRuntime(Effect.gen(function*() {
      const { installation, actor } = yield* notes

      yield* transactAs(actor)(submitOperation(request(installation.slug, "sync"))).pipe(
        expectFailure({ _tag: "Missing" })
      )
    })))

  it.effect("refuses an input the palette could not have sent", () =>
    inRuntime(Effect.gen(function*() {
      const { installation, actor } = yield* notes

      yield* transactAs(actor)(submitOperation(request(installation.slug, "refresh", { text: "extra" }))).pipe(
        expectFailure({ _tag: "JobError", reason: "Invalid" })
      )
      yield* transactAs(actor)(submitOperation(request(installation.slug, "rename", { id: "1" }))).pipe(
        expectFailure({ _tag: "JobError", reason: "Invalid" })
      )
    })))

  it.effect("refuses a guest", () =>
    inRuntime(Effect.gen(function*() {
      const { db, installation } = yield* notes
      const guest = { kind: "guest" as const, id: GuestId.make(randomUUID()), fresh: true }

      yield* transactAs(guest)(homeOperations()).pipe(expectFailure({ _tag: "Forbidden" }))
      yield* transactAs(guest)(submitOperation(request(installation.slug, "refresh"))).pipe(
        expectFailure({ _tag: "Forbidden" })
      )

      assert.deepStrictEqual(yield* db.select().from(runs).where(eq(runs.app, installation.id)), [])
    })))
})
