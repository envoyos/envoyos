import { assert, layer } from "@effect/vitest"
import { installations } from "@envoyos/applications/Schema"
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { opaqueToken } from "@envoyos/crypto/Random"
import { Database } from "@envoyos/database/Database"
import { Wakeups } from "@envoyos/database/Wakeups"
import { owner } from "@envoyos/identity/passkeys/Schema"
import { Current } from "@envoyos/mcp/Access"
import * as Installed from "@envoyos/mcp/Installed"
import { clients } from "@envoyos/mcp/Schema"
import { InstallationId, OwnerId } from "@envoyos/sdk/Identifiers"
import * as Jobs from "@envoyos/sdk/Jobs"
import { runs } from "@envoyos/workflows/Schema"
import { eq } from "drizzle-orm"
import { Effect, Fiber, Layer, Schema, Tracer } from "effect"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"

import { audience } from "../fixtures/McpReports.ts"
import { Postgres } from "../setup/Postgres.ts"

layer(Postgres.layer, { timeout: "90 seconds" })("MCP installed tools", (it) => {
  it.effect("an installed tool call waits without polling", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const spans: Array<string> = []
      const tracer = Tracer.make({
        span: (options) => {
          spans.push(options.name)

          return new Tracer.NativeSpan(options)
        }
      })

      yield* Effect.gen(function*() {
        const db = yield* Database
        const app = InstallationId.make(randomUUID())

        yield* db.insert(owner).values({ id: OwnerId.make(randomUUID()) }).onConflictDoNothing()

        const [{ id: account }] = yield* db.select({ id: owner.id }).from(owner)
        const lookup = Jobs.make({
          name: "notes.lookup",
          version: 1,
          timeout: 3600000,
          attempts: 1,
          concurrency: 1,
          capabilities: ["mcp.tools"],
          input: Schema.Struct({ title: Schema.String }),
          output: Schema.Struct({ id: Schema.String })
        })
        const grants = ["jobs.run", "mcp.tools"]

        yield* db.insert(installations).values({
          id: app,
          slug: "journal",
          origin: "https://journal.example.org",
          publisher: "test",
          digest: randomUUID(),
          credential: randomUUID(),
          grants,
          healthy: true,
          status: "active",
          revision: 1,
          release: {
            version: "1.0.0",
            manifestDigest: "test",
            image: "test",
            apiMajor: 1,
            schema: { min: 1, max: 1 },
            features: ["postgres"],
            manifest: {
              id: "notes",
              name: "Notes",
              description: "Notes",
              version: "1.0.0",
              format: 1,
              capabilities: { required: grants, optional: [] },
              jobs: [lookup],
              tools: [{ name: "lookup", job: "notes.lookup", description: "Look up a note", risk: "read" }]
            }
          }
        })

        const scopes = [{
          app,
          native: "read" as const,
          tools: ["journal.lookup"],
          resources: false,
          prompts: false,
          revision: 1
        }]
        const digest = sha256Base64Url(opaqueToken())
        const [client] = yield* db.insert(clients).values({
          owner: account,
          name: "Editor",
          scopes,
          discovery: "direct",
          audience,
          clientId: "envoyos-desktop",
          redirect: "http://127.0.0.1:9123/callback",
          ongoing: false,
          challenge: sha256Base64Url(opaqueToken()),
          digest,
          accessExpires: Date.UTC(2100, 0, 1),
          created: 0,
          expires: Date.UTC(2100, 0, 1),
          window: 0
        }).returning()

        const current = Current.of({
          digest,
          id: client.id,
          content: new Set(),
          scopes,
          discovery: "direct",
          principal: { owner: account, apps: [app], fresh: false, trace: randomUUID() }
        })

        const [tool] = yield* Installed.visibleTo(current)
        const call = yield* Installed.invoke(tool, { title: "Plan" }, () => undefined).pipe(
          Effect.provideService(Current, current),
          Effect.withTracer(tracer),
          Effect.forkChild
        )

        // Real I/O runs between the virtual clock steps, so each wait starts before the clock passes it.
        const step = Effect.andThen(TestClock.adjust("100 millis"), TestClock.withLive(Effect.sleep("30 millis")))

        yield* Effect.repeat(step, { times: 19 })

        yield* db.update(runs).set({ status: "completed", output: { id: "note-1" } }).where(eq(runs.app, app))

        yield* Effect.repeat(step, { times: 50, until: () => call.pollUnsafe() !== undefined })

        assert.deepStrictEqual(yield* Fiber.join(call), { id: "note-1" })
        assert.isAtMost(spans.filter((name) => name === "Jobs.inspect").length, 5)
      }).pipe(Effect.provide(Wakeups.layer.pipe(Layer.provideMerge(runtime))))
    }))
})
