import { assert } from "@effect/vitest"
import { StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import { Effect, Stream } from "effect"
import { FetchHttpClient, HttpBody, HttpClient } from "effect/http"
import { randomUUID } from "node:crypto"

import { Postgres } from "../setup/Postgres.ts"

export const providerContract = Effect.gen(function*() {
  const { runtime } = yield* Postgres

  yield* Effect.gen(function*() {
    const storage = yield* StorageProvider
    const location = storage.primary
    const key = "alpha/staging/" + randomUUID()
    const write = yield* storage.signWrite(location, key, 5)
    const put = (url: string, value: string) => HttpClient.put(url, { body: HttpBody.text(value) })

    assert.strictEqual((yield* put(write, "longer")).status, 403)
    assert.strictEqual((yield* put(write.replace("/alpha/", "/beta/"), "other")).status, 403)
    assert.strictEqual((yield* Effect.flip(storage.head(location, key))).reason, "Missing")

    assert.strictEqual((yield* put(write, "hello")).status, 200)
    assert.strictEqual((yield* HttpClient.get(write)).status, 403)
    assert.strictEqual((yield* HttpClient.get(write.split("?")[0])).status, 403)

    const read = yield* storage.signRead(location, key, "hello.txt")
    const response = yield* HttpClient.get(read)
    assert.strictEqual(yield* response.text, "hello")
    assert.strictEqual(
      response.headers["content-disposition"],
      "attachment; filename=\"hello.txt\"; filename*=UTF-8''hello.txt"
    )

    const range = yield* storage.read(location, key, { start: 1, end: 3 })
    assert.strictEqual(yield* range.pipe(Stream.decodeText(), Stream.mkString), "ell")

    yield* storage.remove(location, key)
    assert.strictEqual((yield* Effect.flip(storage.read(location, key))).reason, "Missing")
  }).pipe(Effect.provide([runtime, FetchHttpClient.layer]))
})
