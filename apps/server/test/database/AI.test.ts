import { NodeHttpClient, NodeHttpServer, NodeServices } from "@effect/platform-node"
import { assert, layer } from "@effect/vitest"
import * as Library from "@envoyos/agents/library/Context"
import * as Memory from "@envoyos/agents/library/Memory"
import * as Budgets from "@envoyos/ai/Budgets"
import { record } from "@envoyos/ai/budgets/Usage"
import * as Connections from "@envoyos/ai/Connections"
import * as Indexing from "@envoyos/ai/context/Indexing"
import { retrieve } from "@envoyos/ai/context/Retrieval"
import * as Compare from "@envoyos/ai/evaluations/Compare"
import { estimate, generate, stream } from "@envoyos/ai/Gateway"
import * as Models from "@envoyos/ai/Models"
import { costs, summary, usage } from "@envoyos/ai/Reports"
import { pruneKnowledgeModels, pruneRequests } from "@envoyos/ai/Retention"
import { languageModel } from "@envoyos/ai/Runtime"
import { openAiClient } from "@envoyos/ai/runtime/OpenAI"
import { requests } from "@envoyos/ai/Schema"
import { intelligence } from "@envoyos/api/Intelligence"
import { ReadCache } from "@envoyos/cache/ReadCache"
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { Database } from "@envoyos/database/Database"
import { families, sessions } from "@envoyos/identity/Schema"
import { appCookie } from "@envoyos/identity/Sessions"
import * as Inbox from "@envoyos/notifications/Inbox"
import type * as Profiles from "@envoyos/protocol/ai/Profiles"
import { EvaluationRequest } from "@envoyos/protocol/Knowledge"
import { upsert } from "@envoyos/search/Indexing"
import type { Provider } from "@envoyos/search/Providers"
import { embeddings, models } from "@envoyos/search/Schema"
import { expectFailure } from "@envoyos/testing/Failures"
import { and, eq, inArray, sql } from "drizzle-orm"
import { Clock, Effect, Layer, Redacted, Schema, Stream } from "effect"
import { LanguageModel } from "effect/ai"
import { HttpClient, HttpClientRequest, HttpClientResponse, HttpRouter, HttpServer } from "effect/http"
import { HttpApi, HttpApiBuilder, HttpApiClient } from "effect/http-api"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"

import { suggestFilters } from "../../src/modules/ai/Filters.ts"
import { intelligenceRoutes } from "../../src/modules/ai/Http.ts"
import { designWidget } from "../../src/modules/ai/WidgetDesign.ts"
import { ownerSession } from "../../src/platform/http/security/Sessions.ts"
import { receiver } from "../fixtures/Model.ts"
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
  pricing: { revision: 1, input: 1000000, output: 1000000 },
  dimension: 384
} as const satisfies typeof Profiles.Profile.Type

const prompt = () => ({ key: randomUUID(), profile: "fast", prompt: "Hello" })

layer(Postgres.layer, { timeout: "90 seconds" })("Model gateway", (it) => {
  it.effect("installs paired profiles atomically without returning a key or overwriting stale revisions", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const { actor, services, token } = yield* receiver
      const secret = { provider: "openai", key: Redacted.make(token) } as const
      const config = { ...profile, provider: secret.provider, privacy: ["internal"] } as const
      const input = { secret, profiles: [{ ...config, name: "draft" }, { ...config, name: "small" }] }

      yield* Effect.gen(function*() {
        yield* Models.install({ ...actor, fresh: false }, input).pipe(
          expectFailure({ _tag: "AIError", reason: "Denied" })
        )
        const result = yield* Models.install(actor, input)
        assert.strictEqual(result[0].connection, result[1].connection)
        assert.notInclude(JSON.stringify(result), token)

        const stale = { secret, profiles: [{ ...config, name: "draft", revision: 1 }, { ...config, name: "small" }] }
        yield* Models.install(actor, stale).pipe(expectFailure({ _tag: "AIError", reason: "Conflict" }))
        assert.deepStrictEqual((yield* Models.list(actor)).map((item) => item.revision), [1, 1])
      }).pipe(Effect.provide([runtime, services]))
    }))

  it.effect("tests one authorized model only with consent, a matching enforced budget and a live grant", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const { actor, services, calls, token } = yield* receiver

      yield* Effect.gen(function*() {
        const provider = "anthropic"
        const { id } = yield* Connections.add(actor, { name: "Tests", provider, key: Redacted.make(randomUUID()) })
        const grant = { app: "alpha", role: "drafting", allowExternal: true }
        const model = yield* Models.configure(actor, {
          ...profile,
          provider: "anthropic",
          name: "remote",
          model: "cloud",
          connection: id,
          privacy: ["internal"],
          modes: ["text"],
          apps: [],
          roles: [grant]
        })
        if (!model.revision) return assert.fail("Expected the saved revision")
        const probe = {
          consent: true,
          app: "alpha",
          profiles: ["drafting"],
          pinnedProfile: model.name,
          maxCost: 5000,
          cases: [{ name: "probe", input: { ...prompt(), revision: model.revision }, expected: [], citations: [] }]
        } as const
        const run = () => Compare.run(actor, probe).pipe(Effect.map((result) => result.report[0]))
        const policy = { period: "day", app: "alpha", role: "drafting", limit: 5000, requests: 1 } as const

        const discover = Connections.test(actor, id, provider)

        yield* discover.pipe(expectFailure({ _tag: "AIError", reason: "Unavailable" }))
        yield* Connections.update(actor, id, { provider, key: Redacted.make(token) })
        assert.deepEqual(yield* discover, ["cloud"])
        assert.isFalse(Schema.is(EvaluationRequest)({ ...probe, consent: false }))
        assert.isFalse((yield* run()).success)
        yield* Budgets.configure(actor, { ...policy, notifyOnly: true })
        assert.isFalse((yield* run()).success)
        assert.deepEqual(calls, [])

        yield* Budgets.configure(actor, policy)
        yield* Connections.update(actor, id, { provider, enabled: false })
        assert.isFalse((yield* run()).success)
        yield* Connections.update(actor, id, { provider, enabled: true })
        assert.isTrue((yield* run()).success)
        assert.isFalse((yield* run()).success)

        yield* Budgets.configure(actor, { ...policy, requests: 2 })
        yield* Models.assign(actor, { ...grant, previous: model.name, profile: null })
        assert.isFalse((yield* run()).success)
        assert.deepEqual(calls, ["cloud"])
      }).pipe(Effect.provide([runtime, services]))
    }))

  it.effect("routes Alpha to OpenAI through the vault and settles Responses API usage", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const { actor, services, token } = yield* receiver
      const principal = { ...actor, apps: ["alpha"] }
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
          profiles: [{
            ...profile,
            roles: [{ app: "alpha", role: "classification", allowExternal: true }],
            name: "alpha-small",
            provider: "openai",
            apps: ["alpha"],
            privacy: ["internal"]
          }]
        })
        const [selected] = yield* Models.list(principal)
        const service = yield* openAiClient({ principal, app: "alpha", role: "classification", selected })

        yield* service.createResponse({ model: "test", input: "hello", max_output_tokens: 80 })

        const [usage] = yield* Budgets.usage(principal)
        assert.strictEqual(usage.cost, 11)
      }).pipe(Effect.provide([runtime, services, Layer.succeed(HttpClient.HttpClient, client)]))
    }))

  it.effect("quotes and settles the same paid tool proposal through the SDK and gateway", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const { actor, services, token } = yield* receiver
      const output = [{ type: "function_call", call_id: "call", name: "lookup", arguments: "{}" }]
      let reply: "complete" | "busy" | "partial" = "complete"
      const delta = {
        type: "response.output_text.delta",
        item_id: "item",
        output_index: 0,
        content_index: 0,
        delta: "First"
      }
      const client = HttpClient.make((request) => Effect.succeed(HttpClientResponse.fromWeb(
        request,
        reply === "busy" ?
          Response.json({ error: { message: "Busy" } }, { status: 429 })
          : reply === "partial" ?
          new Response("data: " + JSON.stringify(delta) + "\n\n", { headers: { "content-type": "text/event-stream" } })
          : Response.json({
            id: "resp_test",
            model: "tools",
            created_at: 1,
            output,
            usage: { input_tokens: 7, output_tokens: 4, total_tokens: 11 }
          })
      )))

      yield* Effect.gen(function*() {
        const { id } = yield* Models.connect(actor, { provider: "openai", key: Redacted.make(token) })
        yield* Models.configure(actor, {
          ...profile,
          connection: id,
          name: "paid",
          model: "tools",
          provider: "openai",
          privacy: ["internal"],
          pricing: { ...profile.pricing, tool: 100 },
          roles: [{ app: "alpha", role: "lookup", allowExternal: true }]
        })

        const input = {
          ...prompt(),
          profile: "lookup",
          tools: [{ name: "lookup", description: "Lookup", input: { type: "object" } }]
        }
        const quote = yield* estimate(actor, "alpha", input, { requireRole: true })
        const direct = yield* generate(actor, "alpha", input, { requireRole: true })
        const [selected] = yield* Models.list(actor)
        // The gateway reaches the fixture provider. Only the SDK client talks to the scripted one.
        const sdk = yield* openAiClient({ principal: actor, app: "alpha", role: "lookup", selected }).pipe(
          Effect.provideService(HttpClient.HttpClient, client)
        )

        const payload = {
          model: "tools",
          input: "Hello",
          tools: [{ type: "function", name: "lookup", parameters: { type: "object" } }],
          max_output_tokens: 100
        } as const
        yield* sdk.createResponse(payload)

        const ledger = yield* Budgets.usage(actor)

        assert.strictEqual(quote.reserved, 10496)
        assert.strictEqual(direct.cost, 111)
        assert.deepStrictEqual(ledger.map(({ cost, reserved, tools }) => [cost, reserved, tools]), [
          [111, 10496, 1],
          [111, 10496, 1]
        ])

        reply = "busy"
        const busy = yield* sdk.createResponse(payload).pipe(expectFailure({ _tag: "AiError" }))
        assert.strictEqual(busy.reason._tag, "RateLimitError")

        reply = "partial"
        const [, events] = yield* sdk.createResponseStream(payload)
        const chunks = yield* events.pipe(Stream.take(1), Stream.runCollect)
        assert.strictEqual(chunks.length, 1)

        const attempts = yield* Budgets.usage(actor)
        const failed = attempts.find((row) => row.reason === "Limited")
        const cancelled = attempts.find((row) => row.reason === "Interrupted")
        assert.strictEqual(attempts.length, 4)
        assert.strictEqual(failed?.cost, 0)
        assert.strictEqual(cancelled?.cost, null)
        assert.strictEqual(cancelled?.reserved, quote.reserved)
      }).pipe(Effect.provide([runtime, services]))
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
        const binding = { app: "alpha", role: "summarize", allowExternal: true }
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
        const revoked = yield* call.pipe(expectFailure({ _tag: "AiError" }))
        assert.strictEqual(revoked.reason._tag, "InvalidRequestError")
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
        yield* generate(actor, "alpha", { ...prompt(), profile: "first" }).pipe(
          expectFailure({ _tag: "AIError", reason: "Denied" })
        )
        const policy = yield* Budgets.configure(actor, { ...grant, period: "day", limit: 10000000, requests: 1 })
        yield* Models.assign(actor, { ...grant, previous: "first", profile: "second" })
        const stale = yield* Effect.flip(Models.assign(actor, { ...grant, previous: "first", profile: null }))
        assert.strictEqual(stale._tag === "AIError" && stale.reason, "Conflict")
        yield* run().pipe(expectFailure({ _tag: "AIError", reason: "Budget" }))
        yield* Budgets.remove(actor, policy.id)
        const cap = { period: "month", model: "second", limit: 1 } as const
        yield* Budgets.configure(actor, cap)
        yield* run().pipe(expectFailure({ _tag: "AIError", reason: "Budget" }))
        yield* Budgets.configure(actor, { ...cap, notifyOnly: true })
        assert.strictEqual((yield* run()).profile, "second")
        const totals = yield* costs(actor)
        assert.strictEqual(totals.length, 2)
        assert.isTrue(totals.every((item) => item.role === grant.role && item.day % 86400000 === 0 && item.cost === 8))
        yield* Models.assign(actor, { ...grant, previous: "second", profile: null })
        yield* run().pipe(expectFailure({ _tag: "AIError", reason: "Denied" }))
        assert.strictEqual(calls.length, 2)
      }).pipe(Effect.provide([runtime, services]))
    }))

  it.effect("serializes app and owner ceilings, releases settled funds and rejects duplicate request keys", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const { actor, services, calls } = yield* receiver

      yield* Effect.gen(function*() {
        yield* Models.configure(actor, profile)
        yield* Models.configure(actor, {
          ...profile,
          revision: 1,
          pricing: { revision: 1, input: 0, output: 0, fixed: 40000 }
        })
        yield* Budgets.configure(actor, { period: "day", limit: 50000, notifyAt: 80 })

        // Four reservations race for a limit that fits one. The owner lock and the daily rollup admit exactly one.
        const inputs = [prompt(), prompt(), prompt(), prompt()]
        const results = yield* Effect.forEach(inputs, (input) => Effect.result(generate(actor, "alpha", input)), {
          concurrency: "unbounded"
        })

        assert.strictEqual(calls.length, 1)
        assert.strictEqual(results.filter((result) => result._tag === "Success").length, 1)

        const winner = inputs[results.findIndex((result) => result._tag === "Success")]
        const [paid] = yield* Budgets.usage(actor)

        assert.strictEqual(paid.cost, 40000)
        assert.strictEqual(paid.reserved, 40000)

        const [budget] = yield* Budgets.list(actor)

        assert.strictEqual(budget.usage.remaining, 10000)
        assert.strictEqual(budget.usage.held, 0)
        assert.strictEqual(budget.usage.warning, true)

        // The Console reads the same ledger over HTTP, so the routes must decode into the contract's shapes.
        const routes = intelligenceRoutes(actor.apps)
        const server = HttpRouter.serve(
          HttpApiBuilder.layer(HttpApi.make("workspace").add(intelligence)).pipe(
            Layer.provide(routes.layer),
            Layer.provide(ownerSession([]))
          ),
          { disableListenLog: true, disableLogger: true }
        ).pipe(
          Layer.provideMerge(NodeHttpServer.layerTest),
          Layer.provide(ReadCache.layer.pipe(Layer.provide(NodeServices.layer)))
        )

        yield* Effect.gen(function*() {
          const db = yield* Database
          const host = new URL(HttpServer.formatAddress((yield* HttpServer.HttpServer).address)).host
          const now = yield* Clock.currentTimeMillis
          const token = randomUUID()
          const [family] = yield* db.insert(families).values({
            subject: actor.owner,
            digest: randomUUID(),
            kind: "owner",
            verified: now,
            expires: now + 600000
          }).returning()
          yield* db.insert(sessions).values({ host, app: "system", digest: sha256Base64Url(token), family: family.id })

          const client = yield* HttpApiClient.fromGroup(intelligence, {
            baseUrl: "http://" + host,
            transformClient: HttpClient.mapRequest(HttpClientRequest.setHeaders({
              cookie: appCookie("system") + "=" + token
            }))
          }).pipe(Effect.provide(NodeHttpClient.layerNodeHttp))

          assert.strictEqual((yield* client.budgets())[0].usage.remaining, 10000)
          assert.strictEqual((yield* client.requests())[0].cost, 40000)
          assert.strictEqual((yield* client.costs({ query: {} }))[0].cost, 40000)
        }).pipe(Effect.provide(server))

        yield* generate(actor, "alpha", winner).pipe(expectFailure({ _tag: "AIError", reason: "Conflict" }))

        yield* Budgets.configure(actor, { period: "day", limit: 80000 })
        yield* Budgets.configure(actor, { period: "week", app: "alpha", limit: 4000 })

        yield* generate(actor, "alpha", prompt()).pipe(expectFailure({ _tag: "AIError", reason: "Budget" }))
        yield* generate(actor, "alpha", prompt()).pipe(expectFailure({ _tag: "AIError", reason: "Budget" }))
        assert.strictEqual(calls.length, 1)

        // The concurrent losers hit the day limit. Both later denials share one weekly alert.
        const blocked = (yield* Inbox.list(actor.owner)).map((item) => item.content.summary)
          .filter((summary) => summary.includes("blocked by the spending limit"))
          .map((summary) => summary.split(". Requests are blocked")[0])

        assert.sameMembers(blocked, ["All applications", "alpha"])
      }).pipe(Effect.provide([runtime, services]))
    }))

  it.effect("falls back past an outage without holding the failed reservation", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const { actor, services, calls } = yield* receiver

      yield* Effect.gen(function*() {
        yield* Models.configure(actor, { ...profile, model: "down", priority: 1 })
        yield* Models.configure(actor, { ...profile, name: "backup", priority: 2 })

        const served = yield* generate(actor, "alpha", prompt())

        assert.containsSubset(served, { profile: "backup", model: "test", charge: "settled" })
        assert.deepEqual(calls, ["down", "test"])

        yield* Models.configure(actor, { ...profile, name: "backup", revision: 1, enabled: false })

        yield* generate(actor, "alpha", prompt()).pipe(
          expectFailure({ _tag: "AIError", reason: "Unavailable", charge: "uncharged" })
        )
        assert.deepEqual(calls, ["down", "test", "down"])

        const outages = (yield* Budgets.usage(actor)).filter((row) => row.model === "down")

        assert.deepEqual(outages.map(({ state, reason, cost }) => ({ state, reason, cost })), [
          { state: "failed", reason: "Unavailable", cost: 0 },
          { state: "failed", reason: "Unavailable", cost: 0 }
        ])
      }).pipe(Effect.provide([runtime, services]))
    }))

  it.effect("identifies the binding role ceiling across daily and monthly windows and rejects expired rates", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const { actor, services, calls } = yield* receiver

      const start = yield* Clock.currentTimeMillis

      yield* Effect.gen(function*() {
        const install = (revision: number, fixed: number, expiresAt = start + 200000000) =>
          Models.configure(actor, {
            ...profile,
            ...revision > 1 && { revision: revision - 1 },
            roles: [{ app: "alpha", role: "classification" }, { app: "alpha", role: "drafting" }],
            pricing: { revision, input: 0, output: 0, fixed, expiresAt }
          })
        const run = (role: string) => generate(actor, "alpha", { ...prompt(), profile: role }, { requireRole: true })

        yield* Budgets.configure(actor, { period: "month", app: "alpha", limit: 10000000 })
        const cap = yield* Budgets.configure(actor, {
          period: "month",
          app: "alpha",
          role: "classification",
          limit: 2000000
        })

        yield* install(1, 1980000)
        yield* run("classification")
        yield* install(2, 6820000)
        yield* run("drafting")
        yield* TestClock.adjust("1 day")
        yield* Budgets.configure(actor, { period: "day", app: "alpha", limit: 1000000 })
        yield* install(3, 900000)
        yield* run("drafting")

        const report = yield* usage(actor, "alpha", "classification", 2)

        assert.strictEqual(report.day.spentMicros, 900000)
        assert.strictEqual(report.month.capMicros, 10000000)
        assert.strictEqual(report.month.spentMicros, 9700000)
        assert.deepEqual(report.history.map((row) => row.costMicros), [1980000])
        const inaccessible = yield* Effect.flip(usage(actor, "another-app", "drafting", 2))
        assert.strictEqual(inaccessible._tag === "AIError" && inaccessible.reason, "Denied")

        yield* install(4, 30000)
        const rejected = yield* run("classification").pipe(expectFailure({ _tag: "AIError", reason: "Budget" }))

        assert.isDefined(rejected.constraint)
        assert.strictEqual(rejected.constraint.id, cap.id)
        assert.strictEqual(rejected.constraint.kind, "spend")

        const blocked = yield* stream(actor, "alpha", { ...prompt(), profile: "classification" }, { requireRole: true })
          .pipe(Stream.runCollect)

        assert.deepStrictEqual(blocked, [{
          type: "failed",
          reason: "Budget",
          charge: "uncharged",
          constraint: rejected.constraint
        }])
        assert.strictEqual((yield* run("drafting")).cost, 30000)

        yield* install(5, 0, start + 86400000)

        yield* run("drafting").pipe(expectFailure({ _tag: "AIError", reason: "Unpriced" }))
        yield* run("fast").pipe(expectFailure({ _tag: "AIError", reason: "Denied" }))
        assert.strictEqual(calls.length, 4)
      }).pipe(Effect.provide([runtime, services]), Effect.ensuring(TestClock.setTime(start)))
    }))

  it.effect("constrains Console suggestions to the requested fields through the system model", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const { actor, services } = yield* receiver
      yield* Effect.gen(function*() {
        yield* Models.configure(
          { ...actor, apps: ["system"] },
          {
            ...profile,
            apps: [],
            roles: [{ app: "system", role: "console-filter" }],
            aliases: [],
            model: "filter",
            maxTokens: 600
          }
        )
        const request = { key: randomUUID(), question: "failed runs", fields: ["status"], dates: [] }
        const result = yield* suggestFilters(actor, request)
        assert.deepStrictEqual(result.rules, [{ field: "status", exclude: false, values: ["failed"] }])
        const invalid = yield* Effect.flip(suggestFilters(actor, { ...request, key: randomUUID(), fields: ["app"] }))
        assert.strictEqual(invalid._tag === "AIError" && invalid.reason, "Malformed")
      }).pipe(Effect.provide([runtime, services]))
    }))

  it.effect("requires an assigned Home model and returns editable widget blocks", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const { actor, services } = yield* receiver

      yield* Effect.gen(function*() {
        const request = { key: randomUUID(), question: "Show unread mail" }
        yield* designWidget(actor, request).pipe(expectFailure({ _tag: "AIError", reason: "Denied" }))

        yield* Models.configure(
          { ...actor, apps: ["system"] },
          {
            ...profile,
            apps: [],
            roles: [{ app: "system", role: "home-widget" }],
            aliases: [],
            model: "widget",
            maxTokens: 600
          }
        )

        const draft = yield* designWidget(actor, { ...request, key: randomUUID() })

        assert.deepStrictEqual(draft, { title: "Today", blocks: [{ kind: "inbox", label: "Unread", value: 0 }] })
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

        yield* generate(actor, "alpha", { ...prompt(), privacy: "private" }).pipe(
          expectFailure({ _tag: "AIError", reason: "Limited" })
        )
        assert.deepEqual(calls, ["busy"])

        yield* generate(actor, "alpha", prompt()).pipe(expectFailure({ _tag: "AIError", reason: "Limited" }))
        assert.deepEqual(calls, ["busy", "busy"])

        const binding = {
          app: "alpha",
          role: "fast",
          previous: null,
          profile: "local",
          fallback: "remote",
          allowExternal: true
        }
        const forbidden = yield* Effect.flip(Models.assign(actor, binding))

        assert.strictEqual(forbidden._tag === "AIError" && forbidden.reason, "Denied")
        const localOnly = yield* Effect.flip(
          Models.assign(actor, { ...binding, allowCrossProvider: true, allowExternal: false })
        )
        assert.strictEqual(localOnly._tag === "AIError" && localOnly.reason, "Denied")
        yield* Models.assign(actor, { ...binding, allowCrossProvider: true })
        const changed = yield* Effect.flip(Models.configure(actor, { ...profile, name: "remote", revision: 1 }))
        assert.strictEqual(changed._tag === "AIError" && changed.reason, "Conflict")

        const remote = yield* generate(actor, "alpha", {
          ...prompt(),
          mode: "vision",
          media: { mime: "image/png", base64: "AA==" }
        })

        assert.strictEqual(remote.text, "Anthropic")
        assert.deepEqual(calls, ["busy", "busy", "busy", "cloud"])

        yield* Models.configure(actor, { ...profile, revision: 2, roles: [{ app: "alpha", role: "fast" }] })

        const schema = {
          type: "object",
          properties: { count: { type: "integer" } },
          required: ["count"],
          additionalProperties: false
        }
        const response = yield* generate(actor, "alpha", {
          ...prompt(),
          mode: "structured",
          schema,
          system: "Read this image",
          media: { mime: "image/png", base64: "AA==" }
        })

        assert.deepEqual(response.object, { count: 7 })
        assert.strictEqual(response.usage?.input, 6)

        const malformed = yield* generate(actor, "alpha", {
          ...prompt(),
          mode: "structured",
          schema: { type: "string" }
        })
          .pipe(expectFailure({ _tag: "AIError", reason: "Malformed" }))

        // A rejected answer is still billed. It settles at the usage the provider reported: 6 input and 2 output tokens.
        assert.strictEqual(malformed.charge, "settled")

        const ledger = yield* Budgets.usage(actor)

        assert.isFalse(JSON.stringify(ledger).includes("Hello"))
        assert.strictEqual(ledger.find((row) => row.model === "cloud")?.cost, 8)
        assert.deepEqual(ledger.filter((row) => row.reason === "Limited").map((row) => row.cost), [0, 0, 0])
        assert.containsSubset(ledger.find((row) => row.reason === "Malformed"), { state: "failed", cost: 8 })
        assert.strictEqual(malformed.receipt, ledger.find((row) => row.reason === "Malformed")?.id)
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

        // No usage arrived before the interruption, so the charge stays for the owner to reconcile.
        assert.strictEqual(cancelled?.state, "cancelled")
        assert.isNull(cancelled?.cost)

        if (!cancelled) return yield* Effect.die("Missing interrupted request")

        const settlement = { id: cancelled.id, cost: 7 }

        yield* Budgets.reconcile(actor, settlement)
        yield* Budgets.reconcile(actor, settlement)

        assert.strictEqual((yield* Budgets.usage(actor)).length, 2)
        yield* Budgets.reconcile(actor, { ...settlement, cost: 8 }).pipe(
          expectFailure({ _tag: "AIError", reason: "Conflict" })
        )

        // Usage that arrived before the interruption settles the charge: 5 input and 1 output tokens.
        yield* Models.configure(actor, { ...profile, revision: 2, model: "metered" })
        yield* stream(actor, "alpha", prompt()).pipe(Stream.take(2), Stream.runCollect)
        assert.containsSubset((yield* Budgets.usage(actor)).find((row) => row.model === "metered"), {
          state: "cancelled",
          cost: 6
        })

        // An answer cut off at the token limit is refused, and still settles at its usage: 4 input and 1 output.
        yield* Models.configure(actor, { ...profile, revision: 3, model: "truncated" })
        const truncated = yield* generate(actor, "alpha", prompt()).pipe(
          expectFailure({ _tag: "AIError", reason: "Malformed" })
        )
        assert.strictEqual(truncated.charge, "settled")
        assert.containsSubset((yield* Budgets.usage(actor)).find((row) => row.model === "truncated"), {
          state: "failed",
          cost: 5
        })
      }).pipe(Effect.provide([runtime, services]))
    }))

  it.effect("passes the provider's explanation of an unknown model to the caller and to the stream", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const { actor, services } = yield* receiver

      yield* Effect.gen(function*() {
        const detail = "model_not_found: The model `missing` does not exist."

        yield* Models.configure(actor, { ...profile, model: "missing" })

        const refused = yield* generate(actor, "alpha", prompt()).pipe(
          expectFailure({ _tag: "AIError", reason: "Invalid" })
        )
        const frames = yield* stream(actor, "alpha", prompt()).pipe(Stream.runCollect)

        assert.deepInclude(refused, { detail, charge: "uncharged" })
        assert.deepInclude(frames.at(-1), { type: "failed", reason: "Invalid", detail })
      }).pipe(Effect.provide([runtime, services]))
    }))

  it.effect("bounds a stream by its silences, so a steady stream outlasts the timeout and a stalled one settles", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const { actor, services } = yield* receiver

      yield* Effect.gen(function*() {
        // Real time: the fixture sends on wall-clock timers.
        yield* Models.configure(actor, { ...profile, model: "steady", timeoutMs: 400 })

        const steady = yield* stream(actor, "alpha", prompt()).pipe(Stream.runCollect)

        assert.deepEqual(steady.map((event) => event.type), ["started", "text", "text", "text", "text", "completed"])

        // The metered stream reports 5 input and 1 output tokens, then goes silent.
        yield* Models.configure(actor, { ...profile, revision: 1, model: "metered", timeoutMs: 400 })

        const stalled = yield* stream(actor, "alpha", prompt()).pipe(Stream.runCollect)

        assert.deepInclude(stalled.at(-1), {
          type: "failed",
          reason: "Unknown",
          charge: "settled",
          detail: "The provider sent nothing for 0.4 seconds."
        })
        assert.containsSubset((yield* Budgets.usage(actor)).find((row) => row.model === "metered"), {
          reason: "Unknown",
          cost: 6
        })
      }).pipe(Effect.provide([runtime, services]), TestClock.withLive)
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
        resolveMany: (_, ids) => Effect.sync(() => {
          resolutions++

          const visible = revoke && resolutions > 1 ? [] : records.filter((row) => ids.includes(row.id))

          return new Map(visible.map((row) => [row.id, row]))
        })
      }

      yield* Effect.gen(function*() {
        yield* Models.configure(actor, profile)

        for (const row of records) yield* upsert(source, row)

        const candidate = { profile: "local", privacy: "private", revision: 1, dimension: 384, batch: 1 } as const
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

        // Retention ranks configurations by activation time, so each activation happens after the last.
        yield* TestClock.adjust("1 millis")
        yield* Indexing.build(actor, "alpha", [source], replacement)

        assert.notStrictEqual((yield* Indexing.active(actor, "alpha")).model, index.model)

        yield* Models.configure(actor, { ...profile, name: "alternate", aliases: [], revision: 1, enabled: false })

        const lexical = yield* retrieve(actor, "alpha", [source], { ...query, strategy: "hybrid", query: "receipt" })

        assert.strictEqual(lexical.citations[0]?.text, "receipt")

        const comparison = yield* Compare.run(actor, {
          consent: true,
          app: "alpha",
          profiles: ["fast"],
          maxCost: 5000,
          cases: [
            { name: "text", input: prompt(), expected: ["Done"], citations: [] }
          ]
        })

        assert.strictEqual(comparison.report[0]?.success, true)

        // Retention keeps the two newest configurations. A rebuild in progress keeps its own.
        const second = (yield* Indexing.active(actor, "alpha")).model
        yield* Models.configure(actor, { ...profile, name: "third", aliases: [] })
        const third = { ...candidate, profile: "third" }
        yield* TestClock.adjust("1 millis")
        yield* Indexing.build(actor, "alpha", [source], third)
        const latest = yield* Indexing.build(actor, "alpha", [source], third)

        records.splice(0, records.length, ...records.map((row) => ({ ...row, revision: 2, text: row.text + " again" })))
        for (const row of records) yield* upsert(source, row)
        assert.isFalse((yield* Indexing.build(actor, "alpha", [source], candidate)).complete)
        assert.strictEqual(yield* pruneKnowledgeModels(Number.MAX_SAFE_INTEGER, 10), 0)

        yield* TestClock.adjust("1 millis")
        assert.isTrue((yield* Indexing.build(actor, "alpha", [source], candidate)).complete)
        assert.strictEqual(yield* pruneKnowledgeModels(Number.MAX_SAFE_INTEGER, 10), 1)

        const db = yield* Database
        // Other cases leave knowledge models of their own, so read back only this case's three.
        const kept = yield* db.select({ key: models.key }).from(models).where(
          inArray(models.key, [index.model, second, latest.model])
        )
        assert.sameMembers(kept.map((row) => row.key), [index.model, latest.model])
        assert.isEmpty(yield* db.select().from(embeddings).where(eq(embeddings.model, second)))
        assert.strictEqual((yield* Indexing.active(actor, "alpha")).model, index.model)
      }).pipe(Effect.provide([runtime, services, cache]))
    }))

  it.effect("embeds each index batch in one call that reserves its input, and rejects a short or long answer", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const { actor, services, embeddings: calls } = yield* receiver
      const cache = ReadCache.layer.pipe(Layer.provide(NodeServices.layer))
      const records = Array.from({ length: 10 }, (_, i) => ({
        id: "note-" + i,
        owner: actor.owner,
        revision: 1,
        title: "Note " + i,
        text: "plain words"
      }))
      const source: Provider = {
        app: "alpha",
        kind: "note",
        route: "/alpha/notes",
        enumerate: () => Effect.succeed(records),
        resolveMany: (_, ids) =>
          Effect.succeed(new Map(records.filter((row) => ids.includes(row.id)).map((row) => [row.id, row])))
      }
      const config = { profile: "local", privacy: "private", revision: 1, dimension: 384, batch: 5 } as const

      yield* Effect.gen(function*() {
        const db = yield* Database

        yield* Models.configure(actor, profile)
        yield* Models.configure(actor, { ...profile, name: "short", model: "embed-short", aliases: [] })
        yield* Models.configure(actor, { ...profile, name: "long", model: "embed-long", aliases: [] })

        for (const row of records) yield* upsert(source, row)

        yield* Indexing.build(actor, "alpha", [source], { ...config, profile: "short" }).pipe(
          expectFailure({ _tag: "AIError", reason: "Malformed" })
        )
        yield* Indexing.build(actor, "alpha", [source], { ...config, profile: "long" }).pipe(
          expectFailure({ _tag: "AIError", reason: "Malformed" })
        )

        assert.deepStrictEqual(
          yield* db.select({ id: embeddings.id }).from(embeddings)
            .where(and(eq(embeddings.kind, "note"), eq(embeddings.dimension, 384))),
          []
        )

        yield* Indexing.build(actor, "alpha", [source], config)
        const index = yield* Indexing.build(actor, "alpha", [source], config)

        assert.isTrue(index.complete)
        assert.deepStrictEqual(calls.map((call) => call.inputs.length), [5, 5, 5, 5])

        // Each input is "Note N plain words": 18 bytes reserved and 4 words charged per input, at 1 microdollar per
        // token. A full-context reservation would hold 4096.
        const rows = yield* db.select({ reserved: requests.reserved, cost: requests.cost }).from(requests)
          .where(and(eq(requests.owner, actor.owner), eq(requests.profile, "local")))

        assert.deepStrictEqual(rows, [{ reserved: 90, cost: 20 }, { reserved: 90, cost: 20 }])

        // Console's "Test model" reports the returned vector size, and a size other than the profile's fails.
        const probe = (profile: string) =>
          Compare.run(actor, {
            consent: true,
            app: "alpha",
            profiles: [profile],
            maxCost: 5000,
            cases: [{
              name: "size",
              input: { ...prompt(), mode: "embedding", privacy: "private" },
              expected: [],
              citations: []
            }]
          }).pipe(Effect.map((result) => result.report[0]))

        assert.deepInclude(yield* probe("local"), { success: true, dimension: 384 })
        assert.deepInclude(yield* probe("long"), { success: false, reason: "Malformed" })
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

      yield* Library.publish(owner, entry).pipe(expectFailure({ _tag: "IntegrationError", reason: "Conflict" }))
      yield* Library.snapshot(owner, "beta", "assistant", ["brief"]).pipe(
        expectFailure({ _tag: "IntegrationError", reason: "Missing" })
      )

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

  it.effect("keeps a monthly balance equal to its requests through reconciliation and pruning", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const { actor, services } = yield* receiver

      const start = yield* Clock.currentTimeMillis

      yield* Effect.gen(function*() {
        const db = yield* Database
        const fixed = (cost: number) => ({ revision: 1, input: 0, output: 0, fixed: cost })

        yield* Models.configure(actor, { ...profile, pricing: fixed(1000) })
        yield* Models.configure(actor, { ...profile, name: "large", model: "other", aliases: [], pricing: fixed(3000) })
        yield* Budgets.configure(actor, { period: "month", limit: 10000000 })
        yield* Budgets.configure(actor, { period: "month", model: "other", limit: 10000000 })

        // Ten settled requests over three days and two models. Each answer uses 6 input and 2 output tokens.
        for (const [local, large] of [[3, 2], [2, 1], [1, 1]]) {
          for (let i = 0; i < local; i++) yield* generate(actor, "alpha", prompt())
          for (let i = 0; i < large; i++) yield* generate(actor, "alpha", { ...prompt(), profile: "large" })
          yield* TestClock.adjust("1 day")
        }

        const now = yield* Clock.currentTimeMillis
        const settled = (yield* Budgets.usage(actor)).find((row) => row.model === "test")

        if (!settled) return yield* Effect.die("Missing settled request")

        // Open requests copy a settled one on the first model, so only the unfiltered policy counts them.
        const open = (key: string, state: "running" | "unresolved", reserved: number) =>
          db.transaction((tx) => Effect.gen(function*() {
            const { id: _, cost: __, input: ___, output: ____, ...request } = settled
            const [row] = yield* tx.insert(requests).values({
              ...request,
              owner: actor.owner,
              environment: "production",
              key,
              state,
              reserved,
              estimated: reserved / 10,
              started: now,
              finished: state === "running" ? null : now
            }).returning()

            yield* record(tx, undefined, row)

            return row
          }))

        yield* open("held", "running", 500)
        const unresolved = yield* open("unresolved", "unresolved", 700)

        const balances = Effect.map(Budgets.list(actor), (rows) =>
          Object.fromEntries(rows.map((row) => {
            const { settled, held, unresolved, requests, tokens } = row.usage

            return [row.config.model ?? "all", { settled, held, unresolved, requests, tokens }]
          })))
        const [ledger] = yield* db.select({
          settled: sql<number>`coalesce(sum(${requests.cost}),0)`.mapWith(Number),
          held: sql<number>`coalesce(sum(${requests.reserved}) filter (where ${requests.cost} is null),0)`.mapWith(
            Number
          ),
          requests: sql<number>`count(*)`.mapWith(Number),
          tokens: sql<number>`sum(coalesce(${requests.input}::bigint+${requests.output},${requests.estimated}))`
            .mapWith(Number)
        }).from(requests).where(eq(requests.owner, actor.owner))

        assert.deepStrictEqual(yield* balances, {
          all: { settled: 18000, held: 1200, unresolved: 1, requests: 12, tokens: 200 },
          other: { settled: 12000, held: 0, unresolved: 0, requests: 4, tokens: 32 }
        })
        assert.deepStrictEqual(ledger, { settled: 18000, held: 1200, requests: 12, tokens: 200 })

        yield* Budgets.reconcile(actor, { id: unresolved.id, cost: 650 })

        const reconciled = yield* balances

        assert.deepStrictEqual(reconciled.all, { settled: 18650, held: 500, unresolved: 0, requests: 12, tokens: 200 })

        // Budgets read the daily rollups, so removing every finished request leaves both balances as they were.
        yield* pruneRequests(now + 1, 500)
        assert.lengthOf(yield* Budgets.usage(actor), 1)
        assert.deepStrictEqual(yield* balances, reconciled)
      }).pipe(Effect.provide([runtime, services]), Effect.ensuring(TestClock.setTime(start)))
    }))

  it.effect("summarizes failures and latency over every request in the window, past the list's page", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const { actor, services } = yield* receiver

      yield* Effect.gen(function*() {
        const db = yield* Database
        const now = yield* Clock.currentTimeMillis
        const request = (index: number) => ({
          owner: actor.owner,
          environment: "production" as const,
          app: "alpha",
          key: "summary-" + index,
          attempt: 1,
          trace: randomUUID(),
          profile: "local",
          revision: 1,
          provider: "ollama" as const,
          model: "test",
          mode: "text" as const,
          state: index < 60 ? "failed" as const : index < 62 ? "unresolved" as const : "completed" as const,
          reserved: 10,
          cost: index < 62 ? null : 10,
          estimated: 1,
          started: now - 1000,
          finished: index < 60 || index >= 62 ? now - 1000 + (index % 100) + 1 : null
        })

        // 600 requests: the request list returns only the newest 500.
        yield* db.insert(requests).values(Array.from({ length: 600 }, (_, index) => request(index)))

        assert.lengthOf(yield* Budgets.usage(actor), 500)
        assert.deepStrictEqual(yield* summary(actor, now - 2000, now), {
          requests: 600,
          failureRate: 0.1,
          p95: 96,
          unresolved: 2
        })
        assert.deepStrictEqual(yield* summary(actor, now, now + 1000), {
          requests: 0,
          failureRate: null,
          p95: null,
          unresolved: 0
        })
      }).pipe(Effect.provide([runtime, services]))
    }))
})
