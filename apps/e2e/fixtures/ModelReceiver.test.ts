import { NodeServices } from "@effect/platform-node"
import { assert, it } from "@effect/vitest"
import { Effect, Option, Path, Stream } from "effect"
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http"
import { ChildProcess, ChildProcessSpawner } from "effect/process"

it.effect("answers a malformed body with 400 and keeps serving", () =>
  Effect.gen(function*() {
    const path = yield* Path.Path
    const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
    const client = yield* HttpClient.HttpClient
    const script = path.resolve("apps/e2e/fixtures/ModelReceiver.mjs")

    const receiver = yield* spawner.spawn(ChildProcess.make("node", [script, "0"]))
    const port = yield* receiver.stdout.pipe(Stream.decodeText, Stream.splitLines, Stream.runHead)
    const post = (body: string) =>
      client.execute(
        HttpClientRequest.post("http://127.0.0.1:" + Option.getOrThrow(port) + "/v1/chat/completions").pipe(
          HttpClientRequest.bodyText(body, "application/json")
        )
      )

    const malformed = yield* post("not json")
    const valid = yield* post(JSON.stringify({ model: "fixture" }))

    assert.strictEqual(malformed.status, 400)
    assert.strictEqual(valid.status, 200)
  }).pipe(Effect.scoped, Effect.provide([NodeServices.layer, FetchHttpClient.layer])))
