/**
 * Tests the email and model provider bindings against a local stub server.
 */
import { NodeHttpServer } from "@effect/platform-node"
import { assert, layer } from "@effect/vitest"
import { IntegrationsConfig } from "@envoyos/integrations/IntegrationsConfig"
import { discover, execute, identify, registered, validate } from "@envoyos/integrations/providers/Operations"
import { ConfigProvider, Deferred, Effect, Fiber, Layer, Redacted } from "effect"
import { FetchHttpClient, HttpRouter, HttpServer, HttpServerResponse } from "effect/http"
import { TestClock } from "effect/testing"
import { createServer } from "node:http"

const domainId = "491a46fe-ef04-4d06-b5c3-c5c7b9b67c7a"

const mail = { origin: "https://api.resend.com", token: Redacted.make("mail-only") }

const claude = { origin: "https://api.anthropic.com", token: Redacted.make("model-only") }

// A held reply lets a test move the clock while the provider is still answering.
let hold: { readonly received: Deferred.Deferred<void>; readonly release: Deferred.Deferred<void> } | undefined

const receiver = HttpRouter.serve(
  HttpRouter.add(
    "*",
    "/*",
    Effect.fnUntraced(function*(request) {
      const { pathname, searchParams } = new URL(request.url, "http://localhost")
      const reply = HttpServerResponse.jsonUnsafe

      if (request.headers.authorization === "Bearer mail-only" && !request.headers["x-api-key"]) {
        if (pathname === "/domains") {
          if (searchParams.get("after") === domainId) return reply({ has_more: false, data: [] })

          return reply({
            has_more: true,
            data: [{ id: domainId, name: "mail.example.com", status: "verified" }]
          })
        }

        if (pathname === "/emails" && request.method === "POST") {
          return reply({ id: "a61379b1-ba83-4de9-b8ba-db5181b362aa", received: yield* request.json.pipe(Effect.orDie) })
        }
      }

      if (
        request.headers["x-api-key"] === "model-only" &&
        request.headers["anthropic-version"] === "2023-06-01" &&
        !request.headers.authorization
      ) {
        if (pathname === "/v1/models") {
          return reply({ has_more: false, data: [{ id: "model-id", display_name: "Test model" }] })
        }

        if (pathname === "/v1/messages" && request.method === "POST") {
          if (hold) {
            yield* Deferred.succeed(hold.received, undefined)
            yield* Deferred.await(hold.release)
          }

          return reply({
            id: "message-id",
            usage: { input_tokens: 8, output_tokens: 5 },
            content: [{ type: "text", text: "Answer" }],
            received: yield* request.json.pipe(Effect.orDie)
          })
        }
      }

      return HttpServerResponse.empty({ status: 403 })
    })
  ),
  { disableListenLog: true, disableLogger: true }
).pipe(
  Layer.provideMerge(NodeHttpServer.layer(() => createServer(), { port: 0, host: "127.0.0.1" }))
)

const environment = HttpServer.addressFormattedWith((origin) =>
  Effect.succeed(
    Layer.fresh(IntegrationsConfig.layer).pipe(
      Layer.provideMerge(ConfigProvider.layer(ConfigProvider.fromUnknown({
        FIXTURES: "true",
        PROVIDER_FIXTURE_ORIGIN: origin
      }))),
      Layer.orDie
    )
  )
)

layer(receiver)("Email and model bindings", (it) => {
  it.effect("sends from the discovered domain and refuses caller-supplied sender domains", () =>
    Effect.gen(function*() {
      const services = yield* environment
      const operation = registered.get("resend.emails.send")!

      const account = yield* identify("resend", mail).pipe(Effect.provide(services))
      const first = yield* discover("resend", mail, "domain").pipe(Effect.provide(services))
      const last = yield* discover("resend", mail, "domain", first.next!).pipe(Effect.provide(services))

      assert.notInclude(JSON.stringify(account), "mail-only")
      assert.isNull(last.next)

      const target = first.targets[0].id
      const input = { sender: "news", to: "test@example.com", subject: "Hello", text: "A test" }

      const invalid = yield* Effect.flip(validate(operation, { ...input, sender: "news@other.example" }))
      const result = yield* execute(operation, { ...mail, target, input }).pipe(Effect.provide(services))

      assert.strictEqual(invalid.reason, "Invalid")
      assert.deepEqual(result.data, {
        id: "a61379b1-ba83-4de9-b8ba-db5181b362aa",
        received: {
          from: "news@mail.example.com",
          to: ["test@example.com"],
          subject: "Hello",
          text: "A test"
        }
      })
    }).pipe(Effect.provide(FetchHttpClient.layer)))

  it.effect("pins paid requests to the model and cap shown for approval", () =>
    Effect.gen(function*() {
      const services = yield* environment
      const operation = registered.get("anthropic.messages.create")!
      const page = yield* discover("anthropic", claude, "model").pipe(Effect.provide(services))

      const target = page.targets[0].id
      const input = { messages: [{ role: "user", content: "Question" }], maxTokens: 20 }

      const invalid = yield* Effect.flip(validate(operation, { ...input, model: "other" }))
      const result = yield* execute(operation, { ...claude, target, input }).pipe(Effect.provide(services))

      assert.notStrictEqual(operation.risk, "read")
      assert.strictEqual(invalid.reason, "Invalid")
      assert.deepEqual(result.data, {
        id: "message-id",
        content: [{ type: "text", text: "Answer" }],
        usage: { input_tokens: 8, output_tokens: 5 },
        received: { model: "model-id", max_tokens: 20, messages: input.messages }
      })
    }).pipe(Effect.provide(FetchHttpClient.layer)))

  it.effect("waits for a long Claude reply instead of timing out the paid request", () =>
    Effect.gen(function*() {
      const services = yield* environment
      const operation = registered.get("anthropic.messages.create")!
      const input = { messages: [{ role: "user", content: "Write a long answer" }], maxTokens: 8192 }
      const held = { received: yield* Deferred.make<void>(), release: yield* Deferred.make<void>() }

      hold = held

      const reply = yield* Effect.forkChild(
        execute(operation, { ...claude, target: "model-id", input }).pipe(Effect.provide(services))
      )

      yield* Deferred.await(held.received)
      yield* TestClock.adjust("90 seconds")
      yield* Deferred.succeed(held.release, undefined)

      const result = yield* Fiber.join(reply)

      assert.include(result.data, { id: "message-id" })
    }).pipe(
      // The stub is module state, so a failed case must not leave the next request held.
      Effect.ensuring(Effect.sync(() => {
        hold = undefined
      })),
      Effect.provide(FetchHttpClient.layer)
    ))
})
