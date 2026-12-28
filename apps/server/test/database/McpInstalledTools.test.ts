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
import { expectFailure } from "@envoyos/testing/Failures"
import { decide, list } from "@envoyos/workflows/Approvals"
import { runs } from "@envoyos/workflows/Schema"
import { eq } from "drizzle-orm"
import { Context, Effect, Fiber, FileSystem, Layer, Schedule, Schema, type Scope, Tracer } from "effect"
import { McpClient, McpProtocol, McpSchema } from "effect/ai"
import { FetchHttpClient, HttpRouter, HttpServer } from "effect/http"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"
import { createServer } from "node:http"

import { seedInstallation } from "../fixtures/Installation.ts"
import { installedWorker } from "../fixtures/InstalledWorker.ts"
import { audience, shortWait, systemReads } from "../fixtures/McpReports.ts"
import { Postgres } from "../setup/Postgres.ts"

// Installs Notes with one `lookup` tool provided to MCP, and runs `use` with the app's worker and `connect`, which
// approves another client for the tool and opens an MCP client for it over HTTP.
const withLookupTool = Effect.fnUntraced(function*<A, E>(
  risk: "read" | "write",
  use: (context: Effect.Success<ReturnType<typeof lookupTool>>) => Effect.Effect<A, E, Database | Scope.Scope>
) {
  const { runtime } = yield* Postgres

  return yield* lookupTool(risk).pipe(
    Effect.flatMap(use),
    Effect.provide(
      HttpRouter.serve(server(audience, [], "https://console.os.localhost"), {
        disableListenLog: true,
        disableLogger: true
      }).pipe(
        Layer.provideMerge(NodeHttpServer.layer(() => createServer(), { port: 0, host: "127.0.0.1" })),
        Layer.provideMerge(
          Credentials.optionalLayer.pipe(Layer.provide([FileSystem.layerNoop({}), FetchHttpClient.layer]))
        ),
        Layer.provideMerge([runtime, systemReads, shortWait])
      )
    ),
    // The tool waits for the run with real sleeps, so this case runs on the live clock.
    TestClock.withLive
  )
})

const lookupTool = Effect.fnUntraced(function*(risk: "read" | "write") {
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
        risk,
        audiences: ["mcp"]
      }]
    }
  })
  const worker = yield* installedWorker(seeded.installation, seeded.token)
  const name = seeded.installation.slug + ".lookup"
  const url = yield* HttpServer.addressFormattedWith((address) => Effect.succeed(address + "/mcp"))

  const connect = Effect.fnUntraced(function*(
    changes: "allow" | "ask" = "ask",
    system: typeof clients.$inferInsert["system"] = []
  ) {
    const bearer = opaqueToken()
    const [{ id }] = yield* seeded.db.insert(clients).values({
      owner: seeded.actor.id,
      name: "Claude",
      scopes: [{
        app: seeded.installation.id,
        native: risk,
        tools: [name],
        resources: false,
        prompts: false,
        revision: 1
      }],
      system,
      changes,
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
    }).returning({ id: clients.id })

    const connection = yield* Layer.build(
      McpClient.layerHttp({
        protocol: McpProtocol.v2025_11_25,
        name: "claude",
        version: "1",
        url,
        headers: { authorization: "Bearer " + bearer }
      }).pipe(Layer.provide(FetchHttpClient.layer))
    )
    const client = Context.get(connection, McpClient.McpClient)
    const listed = yield* client.listTools()

    // Calls a tool by name, listed or not, the way a client that ignores the list would.
    const call = (name: string, input: Schema.JsonObject) =>
      client.callTool({
        tool: listed.find((item) => item.name === name) ??
          new McpSchema.Tool({ name, inputSchema: { type: "object" } }),
        arguments: input
      })

    return { id, call, names: listed.map((item) => item.name) }
  })

  return { connect, name, worker, owner: seeded.actor }
})

// Waits until the worker claims the run a tool call submitted.
const claimed = Effect.fnUntraced(function*(worker: Effect.Success<ReturnType<typeof installedWorker>>) {
  const lease = yield* worker.claim.pipe(
    Effect.repeat({ until: (claimed) => claimed !== null, schedule: Schedule.spaced("50 millis") }),
    Effect.timeout("10 seconds")
  )

  if (!lease || lease === true) return yield* Effect.die("The worker claimed no run")

  return lease
})

// A refusal carries one fixed text, so it never says whether the run or tool exists.
const assertRefused = (result: McpSchema.CallToolResult) => {
  assert.isTrue(result.isError)
  assert.deepStrictEqual(result.content, [{ type: "text", text: "Operation unavailable" }])
}

// Claims the next run and completes it with a note.
const complete = Effect.fnUntraced(function*(worker: Effect.Success<ReturnType<typeof installedWorker>>) {
  const lease = yield* claimed(worker)
  const { id, generation } = lease
  const completed = yield* worker.post({ _tag: "Complete", id, generation, output: { id: "note-1" } })
  assert.strictEqual(completed.status, 200)

  return lease
})

// Calls the write tool as `client`, which must ask, and approves it. Returns the run the client was told to resume.
const approvedCall = Effect.fnUntraced(
  function*({ connect, name, owner }: Effect.Success<ReturnType<typeof lookupTool>>) {
    const client = yield* connect()
    const held = yield* client.call(name, { title: "Plan" })
    const approval = (yield* list(owner.id)).find((item) => JSON.stringify(held.content).includes(item.run))
    if (!approval) return yield* Effect.die("The pending answer names no waiting run")

    assert.isTrue(held.isError)
    assert.include(JSON.stringify(held.content), "workspace.resume")

    yield* decide(approval.id, owner.id, approval.digest, "approve")

    return { client, run: approval.run }
  }
)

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
          system: [],
          changes: "allow",
          discovery: "direct",
          principal: { owner: account, apps: [app], fresh: false, trace: randomUUID() }
        })

        const [tool] = yield* Installed.visibleTo(current)
        const call = yield* Installed.invoke(
          tool,
          { title: "Plan" },
          {
            audit: { settle: () => undefined, hold: () => Effect.void },
            progress: { heard: false, send: () => Effect.void },
            consoleOrigin: "https://console.os.localhost"
          }
        )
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

  it.effect("holds a tool the provider always asks for, even for a client that may change things", () =>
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
          system: [],
          changes: "allow",
          discovery: "direct",
          principal: { owner: actor.id, apps: [installation.id], fresh: false, trace: randomUUID() }
        })

        const [tool] = yield* Installed.visibleTo(current)
        if (!tool) return yield* Effect.die("The tool is not listed")
        // The call waits as long as it may, then leaves the run for the owner's approval.
        const held: Array<string> = []
        const pending = yield* Installed.invoke(
          tool,
          { title: "Plan" },
          {
            audit: { settle: () => undefined, hold: (run) => Effect.sync(() => held.push(run)) },
            progress: { heard: false, send: () => Effect.void },
            consoleOrigin: "https://console.os.localhost"
          }
        ).pipe(
          Effect.provideService(Current, current),
          Effect.provide(shortWait),
          Effect.flip,
          Effect.timeout("10 seconds"),
          TestClock.withLive
        )

        const [run] = yield* db.select().from(runs).where(eq(runs.app, installation.id))
        assert.containsSubset(run, {
          status: "waiting_approval",
          checkpoint: { _tag: "ToolProof", operation: { name: "export", version: 1 }, write: false }
        })
        const approval = (yield* list(actor.id)).find((item) => item.run === run?.id)
        assert.isDefined(approval)
        assert.deepStrictEqual(held, [run.id])
        assert.deepStrictEqual(
          pending,
          new ApprovalPending({
            run: approval!.run,
            approve: "https://console.os.localhost/approvals?id=" + approval!.id
          })
        )
      }).pipe(Effect.provide(Wakeups.layer.pipe(Layer.provideMerge(runtime))))
    }))

  it.effect("lists and calls an installed tool over HTTP while the app's worker runs the job", () =>
    withLookupTool("read", ({ connect, name, worker }) =>
      Effect.gen(function*() {
        const client = yield* connect()
        const call = yield* client.call(name, { title: "Plan" }).pipe(Effect.forkChild)

        assert.containsSubset(yield* complete(worker), { tool: { tool: name, write: false }, input: { title: "Plan" } })

        const result = yield* Fiber.join(call).pipe(Effect.timeout("15 seconds"))
        assert.deepStrictEqual(result.structuredContent, { id: "note-1" })
      })))

  it.effect("runs a change without asking for a client that may change things", () =>
    withLookupTool("write", ({ connect, name, worker, owner }) =>
      Effect.gen(function*() {
        const client = yield* connect("allow")
        const call = yield* client.call(name, { title: "Plan" }).pipe(Effect.forkChild)

        assert.containsSubset(yield* complete(worker), { tool: { tool: name, write: true } })

        const result = yield* Fiber.join(call).pipe(Effect.timeout("15 seconds"))
        assert.deepStrictEqual(result.structuredContent, { id: "note-1" })
        assert.isEmpty(yield* list(owner.id))
      })))

  it.effect("hands the result of an approved change to its own client, once", () =>
    withLookupTool("write", (context) =>
      Effect.gen(function*() {
        const other = yield* context.connect()
        const { client, run } = yield* approvedCall(context)
        yield* complete(context.worker)

        assertRefused(yield* other.call("workspace.resume", { receipt: run }))
        assert.deepStrictEqual((yield* other.call("workspace.approvals", {})).structuredContent, { receipts: [] })
        assert.containsSubset((yield* client.call("workspace.approvals", {})).structuredContent, {
          receipts: [{ id: run, operation: context.name, state: "completed", resume: "receipt" }]
        })

        const resumed = yield* client.call("workspace.resume", { receipt: run })
        assert.containsSubset(resumed.structuredContent, { receipt: { id: run }, data: { id: "note-1" } })

        const again = yield* client.call("workspace.resume", { receipt: run })
        assert.isTrue(again.isError)
        assert.notInclude(JSON.stringify(again), "note-1")
      })))

  it.effect("hands no result to a client revoked after the approval", () =>
    withLookupTool("write", (context) =>
      Effect.gen(function*() {
        const db = yield* Database
        const { client, run } = yield* approvedCall(context)
        yield* complete(context.worker)

        yield* db.update(clients).set({ revoked: true }).where(eq(clients.id, client.id))

        const refused = yield* client.call("workspace.resume", { receipt: run }).pipe(
          expectFailure({ _tag: "McpClientError" })
        )
        assert.containsSubset(refused.reason, { _tag: "HttpError", status: 401 })
      })))

  it.effect("answers only the EnvoyOS tools the client was granted", () =>
    withLookupTool("read", ({ connect }) =>
      Effect.gen(function*() {
        const client = yield* connect("ask", ["system.apps"])

        assert.include(client.names, "system.apps")
        assert.notInclude(client.names, "system.logs")
        assert.deepStrictEqual((yield* client.call("system.apps", {})).structuredContent, { read: "system.apps" })
        assertRefused(yield* client.call("system.logs", {}))
      })))

  it.effect("says that the input is wrong when a granted tool can't read it", () =>
    withLookupTool("read", ({ connect, name }) =>
      Effect.gen(function*() {
        const client = yield* connect()

        const result = yield* client.call(name, {})

        assert.isTrue(result.isError)
        assert.deepStrictEqual(result.content, [{
          type: "text",
          text: "Invalid input. Check the fields against the tool's input schema."
        }])
      })))

  it.effect("returns the reason a tool's job failed with as a tool error", () =>
    withLookupTool("read", ({ connect, name, worker }) =>
      Effect.gen(function*() {
        const client = yield* connect()
        const call = yield* client.call(name, { title: "Plan" }).pipe(Effect.forkChild)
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
      })))
})
