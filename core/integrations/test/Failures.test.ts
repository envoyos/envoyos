/**
 * How provider and token endpoint failures map to retries, reauthorization and connection health.
 */
import { assert, it } from "@effect/vitest"

import { IntegrationError } from "../src/Authority.ts"
import { classify, connectionPatch, tokenFailure } from "../src/Failures.ts"
import { ProviderError } from "../src/providers/Contract.ts"

const now = 1_000_000

it.each(
  [
    { name: "a success", failure: null, consequence: { _tag: "Succeeded" } },
    { name: "a missing record", failure: new ProviderError({ reason: "Missing" }), consequence: { _tag: "Client" } },
    { name: "another 4xx", failure: new ProviderError({ reason: "Rejected" }), consequence: { _tag: "Client" } },
    { name: "an invalid request", failure: new ProviderError({ reason: "Invalid" }), consequence: { _tag: "Client" } },
    { name: "a 403", failure: new ProviderError({ reason: "Denied" }), consequence: { _tag: "Client" } },
    {
      name: "a 429",
      failure: new ProviderError({ reason: "Limited", retryAfter: 30 }),
      consequence: { _tag: "Limited", retryAfterSeconds: 30 }
    },
    {
      name: "a 429 without Retry-After",
      failure: new ProviderError({ reason: "Limited" }),
      consequence: { _tag: "Limited", retryAfterSeconds: 60 }
    },
    {
      name: "a 5xx or 408",
      failure: new ProviderError({ reason: "Temporary" }),
      consequence: { _tag: "Transient", recheck: false }
    },
    {
      name: "a write with an unknown outcome",
      failure: new ProviderError({ reason: "Unknown" }),
      consequence: { _tag: "Transient", recheck: false }
    },
    {
      name: "a 401",
      failure: new ProviderError({ reason: "Unauthorized" }),
      consequence: { _tag: "Transient", recheck: true }
    },
    {
      name: "an unavailable token endpoint",
      failure: new IntegrationError({ reason: "Unavailable" }),
      consequence: { _tag: "Transient", recheck: false }
    },
    {
      name: "a rate-limited token endpoint",
      failure: new IntegrationError({ reason: "Limited", retryAfter: 120 }),
      consequence: { _tag: "Limited", retryAfterSeconds: 120 }
    },
    { name: "a denied grant", failure: new IntegrationError({ reason: "Denied" }), consequence: { _tag: "Client" } }
  ] as const
)("classifies $name", ({ failure, consequence }) => {
  assert.deepStrictEqual(classify(failure), consequence)
})

it.each(
  [
    { name: "429", status: 429, error: undefined, client: "provider", reason: "Limited" },
    { name: "503", status: 503, error: undefined, client: "provider", reason: "Unavailable" },
    { name: "408", status: 408, error: undefined, client: "registered", reason: "Unavailable" },
    { name: "a network failure", status: 0, error: undefined, client: "provider", reason: "Unavailable" },
    { name: "400 invalid_grant", status: 400, error: "invalid_grant", client: "provider", reason: "Reauthorize" },
    { name: "401 invalid_grant", status: 401, error: "invalid_grant", client: "registered", reason: "Reauthorize" },
    { name: "400 invalid_scope", status: 400, error: "invalid_scope", client: "provider", reason: "Reauthorize" },
    {
      name: "invalid_client for a registered client",
      status: 401,
      error: "invalid_client",
      client: "registered",
      reason: "Reauthorize"
    },
    {
      name: "unauthorized_client for a registered client",
      status: 400,
      error: "unauthorized_client",
      client: "registered",
      reason: "Reauthorize"
    },
    {
      name: "invalid_client for a built-in provider",
      status: 401,
      error: "invalid_client",
      client: "provider",
      reason: "Unavailable"
    },
    {
      name: "unauthorized_client for a built-in provider",
      status: 400,
      error: "unauthorized_client",
      client: "provider",
      reason: "Unavailable"
    },
    { name: "a 400 without a code", status: 400, error: undefined, client: "provider", reason: "Unavailable" },
    { name: "a 403", status: 403, error: "access_denied", client: "registered", reason: "Unavailable" }
  ] as const
)("reads a token endpoint $name as $reason", ({ status, error, client, reason }) => {
  assert.strictEqual(tokenFailure(status, error, client), reason)
})

it.each(
  [
    {
      name: "a success resets the counter",
      failures: 4,
      consequence: { _tag: "Succeeded" },
      patch: { failures: 0, health: "healthy", cooldown: null }
    },
    { name: "a client error leaves the connection alone", failures: 2, consequence: { _tag: "Client" }, patch: {} },
    {
      name: "a rate limit cools down for Retry-After",
      failures: 2,
      consequence: { _tag: "Limited", retryAfterSeconds: 30 },
      patch: { health: "degraded", cooldown: now + 30_000 }
    },
    {
      name: "a rate limit waits at least a second",
      failures: 0,
      consequence: { _tag: "Limited", retryAfterSeconds: 0 },
      patch: { health: "degraded", cooldown: now + 1_000 }
    },
    {
      name: "a rate limit waits at most an hour",
      failures: 0,
      consequence: { _tag: "Limited", retryAfterSeconds: 86_400 },
      patch: { health: "degraded", cooldown: now + 3_600_000 }
    },
    {
      name: "a first transient failure has no cooldown",
      failures: 0,
      consequence: { _tag: "Transient", recheck: false },
      patch: { failures: 1, health: "degraded" }
    },
    {
      name: "a second transient failure has no cooldown",
      failures: 1,
      consequence: { _tag: "Transient", recheck: false },
      patch: { failures: 2, health: "degraded" }
    },
    {
      name: "the third transient failure waits 30 seconds",
      failures: 2,
      consequence: { _tag: "Transient", recheck: false },
      patch: { failures: 3, health: "degraded", cooldown: now + 30_000 }
    },
    {
      name: "the fourth transient failure waits a minute",
      failures: 3,
      consequence: { _tag: "Transient", recheck: false },
      patch: { failures: 4, health: "degraded", cooldown: now + 60_000 }
    },
    {
      name: "the tenth transient failure waits 15 minutes",
      failures: 9,
      consequence: { _tag: "Transient", recheck: false },
      patch: { failures: 10, health: "degraded", cooldown: now + 900_000 }
    },
    {
      name: "a 401 asks the next probe to confirm consent",
      failures: 0,
      consequence: { _tag: "Transient", recheck: true },
      patch: { failures: 1, health: "degraded", checked: null }
    },
    {
      name: "lost consent moves the connection to reauthorize",
      failures: 1,
      consequence: { _tag: "Consent" },
      patch: { state: "reauthorize", health: "consent", revision: 8, refreshUntil: null }
    }
  ] as const
)("patches the connection when $name", ({ failures, consequence, patch }) => {
  assert.deepStrictEqual(connectionPatch({ failures, revision: 7 }, consequence, now, 1), patch)
})

it("stretches the transient backoff by the jitter", () => {
  assert.deepStrictEqual(
    connectionPatch({ failures: 2, revision: 1 }, { _tag: "Transient", recheck: false }, now, 1.25),
    {
      failures: 3,
      health: "degraded",
      cooldown: now + 37_500
    }
  )
})
