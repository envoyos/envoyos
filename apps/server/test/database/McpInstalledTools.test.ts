import { NodeHttpServer } from "@effect/platform-node"
import { assert, layer } from "@effect/vitest"
import { installations } from "@envoyos/applications/Schema"
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { opaqueToken } from "@envoyos/crypto/Random"
import { Database } from "@envoyos/database/Database"
import { Wakeups } from "@envoyos/database/Wakeups"
import { Credentials } from "@envoyos/identity/Credentials"
import { owner } from "@envoyos/identity/passkeys/Schema"
import { Current } from "@envoyos/mcp/Access"
import * as Installed from "@envoyos/mcp/Installed"
import { ApprovalPending } from "@envoyos/mcp/Invocation"
import { clients } from "@envoyos/mcp/Schema"
import { server } from "@envoyos/mcp/Server"
import { InstallationId, OwnerId } from "@envoyos/sdk/Identifiers"
import * as Jobs from "@envoyos/sdk/Jobs"
import { list } from "@envoyos/workflows/Approvals"
import { runs } from "@envoyos/workflows/Schema"
import { eq } from "drizzle-orm"
import { Effect, Fiber, FileSystem, Layer, Schedule, Schema, Tracer } from "effect"
import { McpClient, McpProtocol, type McpSchema } from "effect/ai"
import { FetchHttpClient, HttpRouter, HttpServer } from "effect/http"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"
import { createServer } from "node:http"

import { seedInstallation } from "../fixtures/Installation.ts"
import { installedWorker } from "../fixtures/InstalledWorker.ts"
import { audience } from "../fixtures/McpReports.ts"
import { Postgres } from "../setup/Postgres.ts"

// Installs Notes with a `lookup` tool provided to MCP, approves a read client for it, and runs `use` with an MCP
// client over HTTP, the listed tool and the app's worker.
const withLookupTool = Effect.fnUntraced(function*<A, E>(
  use: (context: {
    readonly client: McpClient.McpClient
    readonly tool: McpSchema.Tool
    readonly worker: Effect.Success<ReturnType<typeof installedWorker>>
  }) => Effect.Effect<A, E, Database>
) {
  const { runtime } = yield* Postgres

  return yield* Effect.gen(function*() {
    const grants = ["jobs.run", "mcp.tools"]
    const lookup = Jobs.make({
      name: "notes.lookup",
      version: 1,
      timeout: 60000,
      attempts: 1,
      concurrency: 1,
      capabilities: ["mcp.tools"],
      input: Schema.Struct({ title: Schema.String }),
      output: Schema.Struct({ id: Schema.String })
    })
    const seeded = yield* seedInstallation({
      slug: "notes",
      grants,
      features: ["postgres"],
      manifest: {
        capabilities: { required: grants, optional: [] },
        jobs: [lookup],
        provides: [{
          name: "lookup",
          version: 1,
          job: lookup.name,
          title: "Look up",
          description: "Look up a note",
          risk: "read",
          audiences: ["mcp"]
        }]
      }
    })
    const worker = yield* installedWorker(seeded.installation, seeded.token)
    const name = seeded.installation.slug + ".lookup"
    const bearer = opaqueToken()

    yield* seeded.db.insert(clients).values({
      owner: seeded.actor.id,
      name: "Claude",
      scopes: [{
        app: seeded.installation.id,
        native: "read",
        tools: [name],
        resources: false,
        prompts: false,
        revision: 1
      }],
      discovery: "direct",
      audience,
      clientId: "envoyos-desktop",
      redirect: "http://127.0.0.1:9123/callback",
      ongoing: false,
      challenge: sha256Base64Url(opaqueToken()),
      digest: sha256Base64Url(bearer),
      accessExpires: Date.UTC(2100, 0, 1),
      created: 0,
      expires: Date.UTC(2100, 0, 1),
      window: 0
    })

    const url = yield* HttpServer.addressFormattedWith((address) => Effect.succeed(address + "/mcp"))

    return yield* Effect.gen(function*() {
      const client = yield* McpClient.McpClient
      const tool = (yield* client.listTools()).find((item) => item.name === name)

      if (!tool) return yield* Effect.die("Missing tool " + name)

      return yield* use({ client, tool, worker })
    }).pipe(Effect.provide(
      McpClient.layerHttp({
        protocol: McpProtocol.v2025_11_25,
        name: "claude",
        version: "1",
        url,
        headers: { authorization: "Bearer " + bearer }
      }).pipe(Layer.provide(FetchHttpClient.layer))
    ))
  }).pipe(
    Effect.provide(
      HttpRouter.serve(server(audience, [], "https://console.os.localhost"), {
        disableListenLog: true,
        disableLogger: true
      }).pipe(
        Layer.provideMerge(NodeHttpServer.layer(() => createServer(), { port: 0, host: "127.0.0.1" })),
        Layer.provideMerge(
          Credentials.optionalLayer.pipe(Layer.provide([FileSystem.layerNoop({}), FetchHttpClient.layer]))
        ),
        Layer.provideMerge(runtime)
      )
    ),
    // The tool waits for the run with real sleeps, so this case runs on the live clock.
    TestClock.withLive
  )
})

// Waits until the worker claims the run the tool call submitted.
const claimed = Effect.fnUntraced(function*(worker: Effect.Success<ReturnType<typeof installedWorker>>) {
  const lease = yield* worker.claim.pipe(
    Effect.repeat({ until: (claimed) => claimed !== null, schedule: Schedule.spaced("50 millis") }),
    Effect.timeout("10 seconds")
  )

  if (!lease || lease === true) return yield* Effect.die("The worker claimed no run")

  return lease
})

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
            format: 1,
            issued: 0,
            image: "test",
            apiMajor: 1,
            schema: { min: 1, max: 1 },
            features: ["postgres"],
            manifest: {
              id: "notes",
              profile: "background",
              name: "Notes",
              description: "Notes",
              version: "1.0.0",
              format: 1,
              capabilities: { required: grants, optional: [] },
              jobs: [lookup],
              provides: [{
                name: "lookup",
                version: 1,
                job: "notes.lookup",
                title: "Look up",
                description: "Look up a note",
                risk: "read",
                audiences: ["mcp"]
              }]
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
        const call = yield* Installed.invoke(tool, { title: "Plan" }, () => undefined, "https://console.os.localhost")
          .pipe(
            Effect.provideService(Current, current),
            Effect.withTracer(tracer),
            Effect.forkChild
          )

        // Real I/O runs between the virtual clock steps, so each wait starts before the clock passes it.
        const step = Effect.andThen(TestClock.adjust("100 millis"), TestClock.withLive(Effect.sleep("30 millis")))

        yield* Effect.repeat(step, { times: 19 })

        yield* db.update(runs).set({ status: "completed", output: { id: "note-1" } }).where(eq(runs.app, app))

        yield* Effect.repeat(step, { times: 50, until: () => call.pollUnsafe() !== undefined })
        if (call.pollUnsafe() === undefined) return assert.fail("The tool call did not finish after the run completed")

        assert.deepStrictEqual(yield* Fiber.join(call), { id: "note-1" })
        // At least one, so a renamed span cannot pass the bound with a count of zero.
        const inspections = spans.filter((name) => name === "Jobs.inspect").length
        assert.isAtLeast(inspections, 1)
        assert.isAtMost(inspections, 5)
      }).pipe(Effect.provide(Wakeups.layer.pipe(Layer.provideMerge(runtime))))
    }))

  it.effect("lists only the newest non-deprecated version of each operation provided to MCP", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres

      yield* Effect.gen(function*() {
        const grants = ["jobs.run", "mcp.tools"]
        const job = (name: string) =>
          Jobs.make({
            name,
            version: 1,
            timeout: 60000,
            attempts: 1,
            concurrency: 1,
            input: Schema.Struct({ title: Schema.String }),
            output: Schema.Struct({ id: Schema.String })
          })
        const operation = {
          title: "Look up",
          description: "Look up a note",
          risk: "read" as const,
          audiences: ["mcp" as const]
        }
        const { db, installation } = yield* seedInstallation({
          slug: "notes",
          grants,
          features: ["postgres"],
          manifest: {
            capabilities: { required: grants, optional: [] },
            jobs: [job("notes.lookup_v1"), job("notes.lookup_v2"), job("notes.lookup_v3"), job("notes.share")],
            provides: [
              { ...operation, name: "lookup", version: 1, job: "notes.lookup_v1" },
              { ...operation, name: "lookup", version: 2, job: "notes.lookup_v2" },
              {
                ...operation,
                name: "lookup",
                version: 3,
                job: "notes.lookup_v3",
                deprecated: { message: "Withdrawn" }
              },
              { ...operation, name: "share", version: 1, job: "notes.share", audiences: ["apps"] }
            ]
          }
        })

        const tools = (yield* db.transaction(Installed.catalogue)).filter((entry) =>
          entry.app === installation.id && entry.kind === "Tool"
        )

        assert.deepStrictEqual(
          tools.map((entry) => [entry.name, entry.kind === "Tool" ? entry.job.name : undefined]),
          [[installation.slug + ".lookup", "notes.lookup_v2"]]
        )
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("holds a read tool for the owner when the provider always asks", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres

      yield* Effect.gen(function*() {
        const grants = ["jobs.run", "mcp.tools"]
        const lookup = Jobs.make({
          name: "notes.export",
          version: 1,
          timeout: 60000,
          attempts: 1,
          concurrency: 1,
          capabilities: ["mcp.tools"],
          input: Schema.Struct({ title: Schema.String }),
          output: Schema.Struct({ id: Schema.String })
        })
        const { db, installation, actor } = yield* seedInstallation({
          slug: "notes",
          grants,
          features: ["postgres"],
          manifest: {
            capabilities: { required: grants, optional: [] },
            jobs: [lookup],
            provides: [{
              name: "export",
              version: 1,
              job: lookup.name,
              title: "Export",
              description: "Export the notes",
              risk: "read",
              approval: "always",
              audiences: ["mcp"]
            }]
          }
        })
        const scopes = [{
          app: installation.id,
          native: "read" as const,
          tools: [installation.slug + ".export"],
          resources: false,
          prompts: false,
          revision: installation.revision
        }]
        const digest = sha256Base64Url(opaqueToken())
        const [client] = yield* db.insert(clients).values({
          owner: actor.id,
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
          principal: { owner: actor.id, apps: [installation.id], fresh: false, trace: randomUUID() }
        })

        const [tool] = yield* Installed.visibleTo(current)
        if (!tool) return yield* Effect.die("The tool is not listed")
        // The call answers as soon as the run waits for the owner, and leaves the run for the owner's approval.
        const states: Array<string> = []
        const pending = yield* Installed.invoke(
          tool,
          { title: "Plan" },
          (state) => states.push(state),
          "https://console.os.localhost"
        ).pipe(Effect.provideService(Current, current), Effect.flip, Effect.timeout("10 seconds"), TestClock.withLive)

        const [run] = yield* db.select().from(runs).where(eq(runs.app, installation.id))
        assert.containsSubset(run, {
          status: "waiting_approval",
          checkpoint: { _tag: "ToolProof", operation: { name: "export", version: 1 }, write: false }
        })
        const approval = (yield* list(actor.id)).find((item) => item.run === run?.id)
        assert.isDefined(approval)
        assert.deepStrictEqual(states, ["pending"])
        assert.deepStrictEqual(
          pending,
          new ApprovalPending({ approve: "https://console.os.localhost/approvals?id=" + approval!.id })
        )
      }).pipe(Effect.provide(Wakeups.layer.pipe(Layer.provideMerge(runtime))))
    }))

  it.effect("lists and calls an installed tool over HTTP while the app's worker runs the job", () =>
    withLookupTool(({ client, tool, worker }) =>
      Effect.gen(function*() {
        const call = yield* client.callTool({
          tool,
          arguments: { title: "Plan" },
          schema: Schema.Struct({ id: Schema.String })
        }).pipe(Effect.forkChild)

        const lease = yield* claimed(worker)

        assert.containsSubset(lease, { tool: { tool: tool.name, write: false }, input: { title: "Plan" } })

        const completed = yield* worker.post({
          _tag: "Complete",
          id: lease.id,
          generation: lease.generation,
          output: { id: "note-1" }
        })

        assert.strictEqual(completed.status, 200)
        assert.deepEqual((yield* Fiber.join(call).pipe(Effect.timeout("15 seconds"))).id, "note-1")
      })
    ))

  it.effect("returns the reason a tool's job failed with as a tool error", () =>
    withLookupTool(({ client, tool, worker }) =>
      Effect.gen(function*() {
        const call = yield* client.callTool({ tool, arguments: { title: "Plan" } }).pipe(Effect.forkChild)
        const lease = yield* claimed(worker)

        const failed = yield* worker.post({
          _tag: "Fail",
          id: lease.id,
          generation: lease.generation,
          retry: false,
          message: "No note is titled Plan."
        })
        const result = yield* Fiber.join(call).pipe(Effect.timeout("15 seconds"))

        assert.strictEqual(failed.status, 200)
        assert.isTrue(result.isError)
        assert.deepStrictEqual(result.content, [{ type: "text", text: "No note is titled Plan." }])
      })
    ))
})
