import { NodeServices } from "@effect/platform-node"
import { assert, layer } from "@effect/vitest"
import * as Library from "@envoyos/agents/library/Context"
import * as Memory from "@envoyos/agents/library/Memory"
import * as Budgets from "@envoyos/ai/Budgets"
import * as Connections from "@envoyos/ai/Connections"
import * as Indexing from "@envoyos/ai/context/Indexing"
import { retrieve } from "@envoyos/ai/context/Retrieval"
import * as Compare from "@envoyos/ai/evaluations/Compare"
import { generate, stream } from "@envoyos/ai/Gateway"
import * as Models from "@envoyos/ai/Models"
import { costs } from "@envoyos/ai/Reports"
import { languageModel } from "@envoyos/ai/Runtime"
import { openAiClient } from "@envoyos/ai/runtime/OpenAI"
import { ReadCache } from "@envoyos/cache/ReadCache"
import { Database } from "@envoyos/database/Database"
import { Credentials } from "@envoyos/identity/Credentials"
import { owner as identityOwner } from "@envoyos/identity/passkeys/Schema"
import type * as AI from "@envoyos/protocol/AI"
import { upsert } from "@envoyos/search/Documents"
import type { Provider } from "@envoyos/search/Providers"
import { Models as TideModels } from "@envoyos/tide-server/platform/models/Models"
import { ConfigProvider, Effect, FileSystem, Layer, Redacted, Stream } from "effect"
import { LanguageModel } from "effect/ai"
import { HttpClient, HttpClientResponse } from "effect/http"
import { TestClock } from "effect/testing"
import { randomBytes, randomUUID } from "node:crypto"
import { createServer } from "node:http"

import { suggestFilters } from "../../src/modules/ai/Filters.ts"
import { Postgres } from "../setup/Postgres.ts"

const profile = {
  name: "local",
  provider: "ollama",
  model: "test",
  apps: ["alpha"],
  aliases: ["fast"],
  enabled: true,
  modes: ["text", "structured", "vision", "embedding"],
  privacy: ["internal", "private"],
  context: 4096,
  maxTokens: 100,
  streaming: true,
  tools: true,
  pricing: { revision: 1, input: 1000000, output: 1000000 }
} as const satisfies typeof AI.profile.Type

const prompt = () => ({ key: randomUUID(), profile: "fast", prompt: "Hello" })

const receiver = Effect.gen(function*() {
  const actor = { owner: randomUUID(), trace: randomUUID(), apps: ["alpha"], fresh: true }
  const token = randomUUID()
  const calls: Array<string> = []
  const server = createServer((request, response) => {
    const chunks: Array<Buffer> = []

    request.on("data", (chunk: Buffer) => chunks.push(chunk))
    request.on("end", () => {
      const { model, stream, response_format, input } = JSON.parse(Buffer.concat(chunks).toString())
      calls.push(model)

      if (model === "busy") {
        response.writeHead(429)
        response.end()
        return
      }

      if (stream) {
        response.writeHead(200, { "content-type": "text/event-stream" })
        response.write("data: {\"choices\":[{\"delta\":{\"content\":\"First\"}}]}\n\n")

        if (model === "partial") return

        response.end(
          "data: {\"choices\":[{\"delta\":{\"content\":\" second\"}}]}\n\ndata: {\"choices\":[],\"usage\":{\"prompt_tokens\":8,\"completion_tokens\":3}}\n\ndata: [DONE]\n\n"
        )
        return
      }

      response.writeHead(200, { "content-type": "application/json" })

      if (request.url === "/v1/embeddings") {
        const embedding = /car|vehicle/.test(input) ? [1, 0] : [0, 1]

        response.end(JSON.stringify({ data: [{ embedding }], usage: { prompt_tokens: 2, total_tokens: 2 } }))
        return
      }

      if (request.url === "/v1/messages" && request.headers["x-api-key"] === token) {
        response.end(
          JSON.stringify({
            content: [{ type: "text", text: "Anthropic" }],
            usage: { input_tokens: 5, output_tokens: 3 }
          })
        )
        return
      }

      const content = response_format
        ? JSON.stringify(
          model === "filter"
            ? { any: false, rules: [{ field: "status", exclude: false, values: ["failed"] }] }
            : { count: 7 }
        )
        : "Done"

      response.end(
        JSON.stringify({ choices: [{ message: { content } }], usage: { prompt_tokens: 6, completion_tokens: 2 } })
      )
    })
  })

  yield* Effect.acquireRelease(
    Effect.callback<void>((resume) => {
      server.listen(0, "127.0.0.1", () => resume(Effect.void))
    }),
    () => Effect.sync(() => {
      server.closeAllConnections()
      server.close()
    })
  )

  const address = server.address()

  if (!address || typeof address === "string") return yield* Effect.die("Missing AI fixture address")

  const settings = ConfigProvider.layer(ConfigProvider.fromUnknown({
    ENVOYOS_DEV_VAULT_KEY: randomBytes(32).toString("hex"),
    ENVOYOS_FIXTURES: "true",
    ENVOYOS_AI_FIXTURE_ORIGIN: "http://127.0.0.1:" + address.port
  }))
  const services = Credentials.optionalLayer.pipe(Layer.provideMerge(settings), Layer.provide(FileSystem.layerNoop({})))

  return { actor, services, calls, token }
})

layer(Postgres.layer, { timeout: "90 seconds" })("Model gateway", (it) => {
  it.effect("authorizes every Tide model request and settles the shared reservation", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const { actor, services, token } = yield* receiver
      const principal = { ...actor, apps: ["tide"] }
      let calls = 0
      const client = HttpClient.make((request) => {
        calls++
        assert.isTrue(request.headers["x-api-key"] === token)
        return Effect.succeed(HttpClientResponse.fromWeb(
          request,
          Response.json({
            id: "msg_test",
            type: "message",
            model: "test",
            role: "assistant",
            content: [{ type: "text", text: "Done", citations: null }],
            stop_reason: "end_turn",
            stop_sequence: null,
            usage: { input_tokens: 7, output_tokens: 4 }
          })
        ))
      })

      yield* Effect.gen(function*() {
        const db = yield* Database
        yield* db.insert(identityOwner).values({ id: principal.owner })
        const input = { name: "Production", provider: "anthropic", key: Redacted.make(randomUUID()) } as const
        const { id } = yield* Connections.add(principal, input)
        assert.isTrue(yield* Effect.isFailure(Connections.add(principal, input)))
        assert.deepStrictEqual(yield* Connections.list(principal), [{
          id,
          provider: "anthropic",
          name: "Production",
          enabled: true
        }])
        assert.isTrue(
          yield* Effect.isFailure(
            Connections.update({ ...principal, fresh: false }, id, { provider: "anthropic", enabled: false })
          )
        )
        assert.isTrue(
          yield* Effect.isFailure(Connections.update(principal, id, { provider: "google", enabled: false }))
        )
        yield* Connections.update(principal, id, { provider: "anthropic", key: Redacted.make(token) })
        const selected = {
          ...profile,
          name: "tide-small",
          provider: "anthropic",
          apps: ["tide"],
          modes: ["text", "structured"],
          privacy: ["internal"],
          connection: id
        } as const
        const tide = yield* TideModels
        const send = tide.small(LanguageModel.generateText({ prompt: "hi" }))

        assert.isTrue(yield* Effect.isFailure(send))
        assert.strictEqual(calls, 0)

        yield* Models.configure(principal, selected)
        yield* Models.configure(principal, {
          ...selected,
          name: "writer",
          apps: [],
          roles: [{ app: "tide", role: "drafting" }],
          modes: ["text", "structured", "vision"]
        })
        yield* Budgets.configure(principal, { period: "day", limit: 4096 })
        yield* Connections.update(principal, id, { provider: "anthropic", enabled: false })
        assert.isTrue(yield* Effect.isFailure(send))
        assert.strictEqual(calls, 0)
        yield* Connections.update(principal, id, { provider: "anthropic", enabled: true })
        assert.strictEqual((yield* send).text, "Done")
        const [row] = yield* Budgets.usage(principal)
        assert.strictEqual(row.cost, 11)
        assert.isTrue(yield* Effect.isFailure(send))
        assert.strictEqual(calls, 1)
      }).pipe(
        Effect.provide(TideModels.layerNoDeps),
        Effect.provide([runtime, services, Layer.succeed(HttpClient.HttpClient, client)])
      )
    }))

  it.effect("installs paired profiles atomically without returning a key or overwriting stale revisions", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const { actor, services, token } = yield* receiver
      const secret = { provider: "openai", key: Redacted.make(token) } as const
      const config = { ...profile, provider: secret.provider, privacy: ["internal"] } as const
      const input = { secret, profiles: [{ ...config, name: "draft" }, { ...config, name: "small" }] }

      yield* Effect.gen(function*() {
        assert.isTrue(yield* Effect.isFailure(Models.install({ ...actor, fresh: false }, input)))
        const result = yield* Models.install(actor, input)
        assert.strictEqual(result[0].connection, result[1].connection)
        assert.notInclude(JSON.stringify(result), token)

        const stale = { secret, profiles: [{ ...config, name: "draft", revision: 1 }, { ...config, name: "small" }] }
        assert.isTrue(yield* Effect.isFailure(Models.install(actor, stale)))
        assert.deepStrictEqual((yield* Models.list(actor)).map((item) => item.revision), [1, 1])
      }).pipe(Effect.provide([runtime, services]))
    }))

  it.effect("routes Tide to OpenAI through the vault and settles Responses API usage", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const { actor, services, token } = yield* receiver
      const principal = { ...actor, apps: ["tide"] }
      const client = HttpClient.make((request) => {
        assert.isTrue(request.headers.authorization === "Bearer " + token)
        assert.isTrue(request.url.endsWith("/responses"))

        return Effect.succeed(HttpClientResponse.fromWeb(
          request,
          Response.json({
            id: "resp_test",
            model: "test",
            created_at: 1,
            output: [],
            usage: { input_tokens: 7, output_tokens: 4, total_tokens: 11 }
          })
        ))
      })

      yield* Effect.gen(function*() {
        yield* Models.install(principal, {
          secret: { provider: "openai", key: Redacted.make(token) },
          profiles: [{ ...profile, name: "tide-small", provider: "openai", apps: ["tide"], privacy: ["internal"] }]
        })
        const [selected] = yield* Models.list(principal)
        const service = yield* openAiClient({ principal, app: "tide", role: "classification", selected })

        yield* service.createResponse({ model: "test", input: "hello", max_output_tokens: 80 })

        const [usage] = yield* Budgets.usage(principal)
        assert.strictEqual(usage.cost, 11)
      }).pipe(Effect.provide([runtime, services, Layer.succeed(HttpClient.HttpClient, client)]))
    }))

  it.effect("meters a Gemini role and denies the pinned model after its grant is revoked", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const { actor, services, token } = yield* receiver
      let calls = 0
      const client = HttpClient.make((request) => {
        calls++
        assert.isTrue(request.headers.authorization === "Bearer " + token)
        assert.strictEqual(request.url, "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions")
        return Effect.succeed(HttpClientResponse.fromWeb(
          request,
          Response.json({
            id: "chat_test",
            model: "test",
            created: 1,
            choices: [{ index: 0, message: { role: "assistant", content: "Done" }, finish_reason: "stop" }],
            usage: { prompt_tokens: 7, completion_tokens: 4, total_tokens: 11 }
          })
        ))
      })

      yield* Effect.gen(function*() {
        const binding = { app: "alpha", role: "summarize" }
        const { id } = yield* Models.connect(actor, { provider: "google", key: Redacted.make(token) })
        yield* Models.configure(actor, {
          connection: id,
          ...profile,
          name: "shared",
          provider: "google",
          apps: [],
          roles: [binding],
          modes: ["text"],
          privacy: ["internal"]
        })
        const [selected] = yield* Models.list(actor)
        const layer = yield* languageModel({ principal: actor, ...binding, selected }, { maxTokens: 80, effort: "low" })
        assert.isDefined(layer)
        const call = LanguageModel.generateText({ prompt: "Hello" }).pipe(Effect.provide(layer))
        assert.strictEqual((yield* call).text, "Done")
        const [usage] = yield* Budgets.usage(actor)
        assert.strictEqual(usage.cost, 11)

        yield* Models.configure(actor, { ...selected, roles: [] })
        assert.isTrue(yield* Effect.isFailure(call))
        assert.strictEqual(calls, 1)
      }).pipe(Effect.provide([runtime, services, Layer.succeed(HttpClient.HttpClient, client)]))
    }))

  it.effect("moves a role between models and applies overlapping policies across revisions", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const { actor, services, calls } = yield* receiver

      yield* Effect.gen(function*() {
        const grant = { app: "alpha", role: "summarize" }
        for (const name of ["first", "second"]) {
          yield* Models.configure(actor, { ...profile, name, model: name, apps: [], roles: [] })
        }
        const run = () => generate(actor, "alpha", { ...prompt(), profile: grant.role })
        yield* Models.assign(actor, { ...grant, previous: null, profile: "first" })
        assert.strictEqual((yield* run()).profile, "first")
        assert.strictEqual(
          (yield* Effect.flip(generate(actor, "alpha", { ...prompt(), profile: "first" }))).reason,
          "Denied"
        )
        const policy = yield* Budgets.configure(actor, { ...grant, period: "day", limit: 10000000, requests: 1 })
        yield* Models.assign(actor, { ...grant, previous: "first", profile: "second" })
        const stale = yield* Effect.flip(Models.assign(actor, { ...grant, previous: "first", profile: null }))
        assert.strictEqual(stale._tag === "AIError" && stale.reason, "Conflict")
        assert.strictEqual((yield* Effect.flip(run())).reason, "Budget")
        yield* Budgets.remove(actor, policy.id)
        const cap = { period: "month", model: "second", limit: 1 } as const
        yield* Budgets.configure(actor, cap)
        assert.strictEqual((yield* Effect.flip(run())).reason, "Budget")
        yield* Budgets.configure(actor, { ...cap, notifyOnly: true })
        assert.strictEqual((yield* run()).profile, "second")
        const totals = yield* costs(actor)
        assert.strictEqual(totals.length, 2)
        assert.isTrue(totals.every((item) => item.role === grant.role && item.day % 86400000 === 0 && item.cost === 8))
        yield* Models.assign(actor, { ...grant, previous: "second", profile: null })
        assert.strictEqual((yield* Effect.flip(run())).reason, "Denied")
        assert.strictEqual(calls.length, 2)
      }).pipe(Effect.provide([runtime, services]))
    }))

  it.effect("serializes app and owner ceilings, releases settled funds and rejects duplicate request keys", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const { actor, services, calls } = yield* receiver

      yield* Effect.gen(function*() {
        yield* Models.configure(actor, profile)
        yield* Budgets.configure(actor, { period: "day", limit: 4096 })

        const inputs = [prompt(), prompt()]
        const results = yield* Effect.forEach(inputs, (input) => Effect.result(generate(actor, "alpha", input)), {
          concurrency: 2
        })

        assert.strictEqual(calls.length, 1)
        assert.strictEqual(results.filter((result) => result._tag === "Success").length, 1)

        const winner = inputs[results.findIndex((result) => result._tag === "Success")]
        const [paid] = yield* Budgets.usage(actor)

        assert.strictEqual(paid.cost, 8)
        assert.strictEqual(paid.reserved, 4096)
        assert.strictEqual((yield* Effect.flip(generate(actor, "alpha", winner))).reason, "Conflict")

        yield* Budgets.configure(actor, { period: "day", limit: 8192 })
        yield* Budgets.configure(actor, { period: "week", app: "alpha", limit: 4000 })

        assert.strictEqual((yield* Effect.flip(generate(actor, "alpha", prompt()))).reason, "Budget")
        assert.strictEqual(calls.length, 1)
      }).pipe(Effect.provide([runtime, services]))
    }))

  it.effect("constrains Console suggestions to the requested fields through the system model", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const { actor, services } = yield* receiver
      yield* Effect.gen(function*() {
        yield* Models.configure(
          { ...actor, apps: ["system"] },
          { ...profile, apps: ["system"], aliases: ["console-filter"], model: "filter", maxTokens: 600 }
        )
        const request = { key: randomUUID(), question: "failed runs", fields: ["status"], dates: [] }
        const result = yield* suggestFilters(actor, request)
        assert.deepStrictEqual(result.rules, [{ field: "status", exclude: false, values: ["failed"] }])
        const invalid = yield* Effect.flip(suggestFilters(actor, { ...request, key: randomUUID(), fields: ["app"] }))
        assert.strictEqual(invalid._tag === "AIError" && invalid.reason, "Malformed")
      }).pipe(Effect.provide([runtime, services]))
    }))

  it.effect("checks output schemas and keeps private prompts on the local profile across fallback", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const { actor, services, calls, token } = yield* receiver

      yield* Effect.gen(function*() {
        const { id } = yield* Models.connect(actor, { provider: "anthropic", key: Redacted.make(token) })

        yield* Models.configure(actor, { ...profile, model: "busy", priority: 1 })
        yield* Models.configure(actor, {
          ...profile,
          name: "remote",
          model: "cloud",
          provider: "anthropic",
          privacy: ["internal"],
          priority: 2,
          modes: ["text", "vision"],
          connection: id
        })

        const denied = yield* Effect.flip(generate(actor, "alpha", { ...prompt(), privacy: "private" }))

        assert.strictEqual(denied.reason, "Limited")
        assert.deepEqual(calls, ["busy"])

        const remote = yield* generate(actor, "alpha", {
          ...prompt(),
          mode: "vision",
          media: { mime: "image/png", base64: "AA==" }
        })

        assert.strictEqual(remote.text, "Anthropic")
        assert.deepEqual(calls, ["busy", "busy", "cloud"])

        yield* Models.configure(actor, { ...profile, revision: 1 })

        const schema = {
          type: "object",
          properties: { count: { type: "integer" } },
          required: ["count"],
          additionalProperties: false
        }
        const response = yield* generate(actor, "alpha", { ...prompt(), mode: "structured", schema })

        assert.deepEqual(response.object, { count: 7 })

        const malformed = yield* Effect.flip(
          generate(actor, "alpha", { ...prompt(), mode: "structured", schema: { type: "string" } })
        )

        assert.strictEqual(malformed.reason, "Malformed")

        const ledger = yield* Budgets.usage(actor)

        assert.isFalse(JSON.stringify(ledger).includes("Hello"))
        assert.strictEqual(ledger.find((row) => row.model === "cloud")?.cost, 8)
        assert.deepEqual(ledger.filter((row) => row.reason === "Limited").map((row) => row.cost), [0, 0])
        assert.isNull(ledger.find((row) => row.reason === "Malformed")?.cost)
      }).pipe(Effect.provide([runtime, services]))
    }))

  it.effect("preserves partial output and the unresolved charge on cancellation without another dispatch", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const { actor, services, calls } = yield* receiver

      yield* Effect.gen(function*() {
        yield* Models.configure(actor, profile)

        const completed = yield* stream(actor, "alpha", prompt()).pipe(Stream.runCollect)

        assert.deepEqual(completed.map((event) => event.type), ["started", "text", "text", "completed"])

        yield* Models.configure(actor, { ...profile, revision: 1, model: "partial" })
        yield* Models.configure(actor, { ...profile, name: "replacement", priority: 200 })

        const partial = yield* stream(actor, "alpha", prompt()).pipe(Stream.take(2), Stream.runCollect)

        assert.deepEqual(partial[1], { type: "text", text: "First" })
        assert.deepEqual(calls, ["test", "partial"])

        const rows = yield* Budgets.usage(actor)
        const cancelled = rows.find((row) => row.model === "partial")

        assert.strictEqual(cancelled?.state, "cancelled")
        assert.isNull(cancelled?.cost)

        if (!cancelled) return yield* Effect.die("Missing interrupted request")

        const settlement = { id: cancelled.id, cost: 7 }

        yield* Budgets.reconcile(actor, settlement)
        yield* Budgets.reconcile(actor, settlement)

        assert.strictEqual((yield* Budgets.usage(actor)).length, 2)
        assert.isTrue(yield* Effect.isFailure(Budgets.reconcile(actor, { ...settlement, cost: 8 })))
      }).pipe(Effect.provide([runtime, services]))
    }))

  it.effect("rechecks source authorization after ranking and switches only complete model indexes", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const { actor, services } = yield* receiver
      const cache = ReadCache.layer.pipe(Layer.provide(NodeServices.layer))
      const records = ["vehicle", "receipt"].map((text, i) => ({
        id: String(i),
        owner: actor.owner,
        revision: 1,
        title: text,
        text
      }))
      let resolutions = 0
      let revoke = false
      const source: Provider = {
        app: "alpha",
        kind: "item",
        route: "/alpha/items",
        enumerate: () => Effect.succeed(records),
        resolve: (_, id) => Effect.sync(() => {
          resolutions++

          return revoke && resolutions > 1 ? undefined : records.find((row) => row.id === id)
        })
      }

      yield* Effect.gen(function*() {
        yield* Models.configure(actor, profile)

        for (const row of records) yield* upsert(source, row)

        const candidate = { profile: "local", privacy: "private", revision: 1, dimension: 2, batch: 1 } as const
        const query = { strategy: "semantic", query: "car", bytes: 1024, tokens: 1024, limit: 3 } as const

        assert.isFalse((yield* Indexing.build(actor, "alpha", [source], candidate)).complete)
        assert.isUndefined(yield* Indexing.active(actor, "alpha"))

        const index = yield* Indexing.build(actor, "alpha", [source], candidate)
        const result = yield* retrieve(actor, "alpha", [source], query)

        const baseline = yield* retrieve(actor, "alpha", [source], { ...query, strategy: "lexical" })

        assert.deepStrictEqual(baseline.citations, [])
        assert.isTrue(index.complete)
        assert.strictEqual(result.citations[0]?.text, "vehicle")

        resolutions = 0
        revoke = true

        assert.deepStrictEqual((yield* retrieve(actor, "alpha", [source], query)).citations, [])

        revoke = false
        yield* Models.configure(actor, { ...profile, name: "alternate", aliases: [] })

        const replacement = { ...candidate, profile: "alternate" }

        yield* Indexing.build(actor, "alpha", [source], replacement)

        assert.strictEqual((yield* Indexing.active(actor, "alpha")).model, index.model)

        yield* Indexing.build(actor, "alpha", [source], replacement)

        assert.notStrictEqual((yield* Indexing.active(actor, "alpha")).model, index.model)

        yield* Models.configure(actor, { ...profile, name: "alternate", aliases: [], revision: 1, enabled: false })

        const lexical = yield* retrieve(actor, "alpha", [source], { ...query, strategy: "hybrid", query: "receipt" })

        assert.strictEqual(lexical.citations[0]?.text, "receipt")

        const comparison = yield* Compare.run(actor, {
          app: "alpha",
          profiles: ["fast"],
          maxCost: 5000,
          cases: [
            { name: "text", input: prompt(), expected: ["Done"], citations: [] }
          ]
        })

        assert.strictEqual(comparison.report[0]?.success, true)
      }).pipe(Effect.provide([runtime, services, cache]))
    }))

  it.effect("pins compatible skills and withholds inferred, expired or cross-app memory", () => Effect.gen(function*() {
    const { runtime } = yield* Postgres
    const { actor, services } = yield* receiver

    yield* Effect.gen(function*() {
      const owner = { ...actor, apps: ["alpha", "beta"] }
      const entry = {
        kind: "skill",
        name: "brief",
        apps: ["alpha"],
        scope: "application",
        revision: 0,
        description: "Brief",
        content: "Cite evidence",
        enabled: true,
        profiles: ["local"]
      } as const
      const snapshot = (app: string) => Library.snapshot(owner, app, "assistant", [], { memory: true })

      yield* Library.publish(owner, entry)

      assert.isTrue(yield* Effect.isFailure(Library.publish(owner, entry)))
      assert.isTrue(yield* Effect.isFailure(Library.snapshot(owner, "beta", "assistant", ["brief"])))

      const pinned = yield* Library.snapshot(owner, "alpha", "assistant", ["brief"], { profile: "local" })

      assert.strictEqual(pinned.revisions["skill:brief"], 1)

      const item = yield* Memory.save(owner, {
        app: "alpha",
        scope: "personal",
        category: "tone",
        source: "test",
        inferred: true,
        revision: 0,
        confidence: 0.9,
        pinned: false,
        content: "Use short sentences",
        expires: 60000
      })

      assert.strictEqual((yield* snapshot("alpha")).text, "")

      yield* Memory.change(owner, item.id, { action: "confirm", revision: 1 })

      assert.include((yield* snapshot("alpha")).text, "Use short sentences")
      assert.strictEqual((yield* snapshot("beta")).text, "")
      assert.strictEqual((yield* Library.snapshot(owner, "alpha", "assistant", [])).text, "")

      const exported = yield* Memory.read(owner)
      const inventory = yield* Memory.inventory(owner)

      assert.strictEqual(exported[0]?.content, "Use short sentences")
      assert.notProperty(inventory[0], "content")

      const { id: _, ...original } = exported[0]
      const copy = yield* Memory.save(owner, { ...original, revision: 0, content: "Temporary" })

      yield* Memory.change(owner, copy.id, { action: "delete", revision: copy.revision })

      assert.deepStrictEqual(yield* Memory.inventory(owner), inventory)

      yield* TestClock.adjust("61 seconds")
      yield* Memory.purge

      assert.deepStrictEqual(yield* Memory.read(owner), [])
    }).pipe(Effect.provide([runtime, services]))
  }))
})
