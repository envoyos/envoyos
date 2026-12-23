/**
 * How endpoint calls map declared and undeclared error responses.
 */
import { assert, it } from "@effect/vitest"
import { system } from "@envoyos/api/Api"
import { identityShare } from "@envoyos/api/IdentityShare"
import { Effect } from "effect"
import { FetchHttpClient } from "effect/http"

import * as Endpoint from "../src/Endpoint.ts"

const fragment = "6f0d3c1a-2b4e-4c5d-8e9f-0a1b2c3d4e5f." + "f".repeat(43)
const redeem = Endpoint.make(identityShare.endpoints["share-redeem"], { baseUrl: "https://share.example" })

const answer = (status: number, body: unknown) =>
  Effect.provideService(FetchHttpClient.Fetch, () => Promise.resolve(Response.json(body, { status })))

it.effect("fails with an error that the endpoint's middleware declares", () =>
  Effect.gen(function*() {
    const error = yield* Effect.flip(redeem({ payload: { fragment } }).pipe(answer(403, { _tag: "Forbidden" })))

    assert.strictEqual(error._tag, "Forbidden")
  }).pipe(Effect.provide(FetchHttpClient.layer)))

it.effect("reports a status the contract does not declare as an HTTP client error", () =>
  Effect.gen(function*() {
    const error = yield* Effect.flip(redeem({ payload: { fragment } }).pipe(answer(418, {})))

    assert.strictEqual(error._tag, "HttpClientError")
  }).pipe(Effect.provide(FetchHttpClient.layer)))

it.effect("refuses a dot segment as a path parameter with an HTTP client error", () =>
  Effect.gen(function*() {
    const application = Endpoint.make(system.endpoints.application, { baseUrl: "https://api.example" })

    for (const id of [".", ".."]) {
      const error = yield* Effect.flip(application({ params: { id } }).pipe(answer(200, {})))

      assert.strictEqual(error._tag, "HttpClientError")
      assert.strictEqual(error._tag === "HttpClientError" && error.reason._tag, "InvalidUrlError")
    }
  }).pipe(Effect.provide(FetchHttpClient.layer)))
