import { assert, layer } from "@effect/vitest"
import { disconnect as disconnectConnection } from "@envoyos/integrations/connections/Disconnect"
import { discoverTargets } from "@envoyos/integrations/connections/Discovery"
import { connectOAuth } from "@envoyos/integrations/connections/OAuth"
import * as Invoke from "@envoyos/integrations/executions/Invoke"
import * as OAuth from "@envoyos/integrations/providers/OAuth"
import { expectFailure } from "@envoyos/testing/Failures"
import { Effect } from "effect"
import { TestClock } from "effect/testing"

import { callback, invocation, withProviders } from "../fixtures/ConnectedAccounts.ts"
import { authorizeCalendar, calendars } from "../fixtures/GoogleCalendar.ts"
import { Postgres } from "../setup/Postgres.ts"

layer(Postgres.layer, { timeout: "90 seconds" })("OAuth connections", (it) => {
  it.effect("lists GitHub as configured and Vercel as missing its client ID", () =>
    withProviders(() =>
      Effect.gen(function*() {
        const clients = yield* OAuth.inventory("https://api.os.localhost")

        assert.isEmpty(clients.find((item) => item.provider === "github")?.missing)
        assert.include(clients.find((item) => item.provider === "vercel")?.missing ?? [], "VERCEL_CLIENT_ID")
      })
    ))

  it.effect("connects a GitHub App and discovers its repositories", () =>
    withProviders(({ owner, challenges }) =>
      Effect.gen(function*() {
        const consent = new URL(
          (yield* OAuth.start(owner, callback, { label: "GitHub App", provider: "github", operations: [] })).url
        )
        challenges.set("github", consent.searchParams.get("code_challenge") ?? "")
        const github = yield* connectOAuth(owner, callback, consent.searchParams.get("state") ?? "", "github", "github")

        const repositories = yield* discoverTargets(owner, github.id, "repository")

        assert.strictEqual(repositories.targets[0]?.id, "123")
        yield* disconnectConnection(owner, github.id)
      })
    ))

  it.effect("refuses an OAuth callback after its consent expires", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const expired = yield* authorizeCalendar(receiver, "expired")

        yield* TestClock.adjust("5 minutes")

        yield* connectOAuth(receiver.owner, callback, expired, "expired").pipe(
          expectFailure({ _tag: "IntegrationError", reason: "Denied" })
        )
      })
    ))

  it.effect("accepts an OAuth state only at its own redirect and only once", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const state = yield* authorizeCalendar(receiver, "work")
        const connect = (redirect: string) => connectOAuth(receiver.owner, redirect, state, "work")

        yield* connect(callback.replace("google", "github")).pipe(
          expectFailure({ _tag: "IntegrationError", reason: "Denied" })
        )
        yield* connect(callback)
        yield* connect(callback).pipe(expectFailure({ _tag: "IntegrationError", reason: "Denied" }))
      })
    ))

  it.effect("refuses a reconnect that signs in as a different account", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const work = yield* connectOAuth(receiver.owner, callback, yield* authorizeCalendar(receiver, "work"), "work")

        const replace = yield* authorizeCalendar(receiver, "personal", work.id)

        yield* connectOAuth(receiver.owner, callback, replace, "personal").pipe(
          expectFailure({ _tag: "IntegrationError", reason: "IdentityChanged" })
        )
      })
    ))

  it.effect("keeps two accounts with the same label as separate connections", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { work, personal } = yield* calendars(receiver)

        assert.strictEqual(work.label, personal.label)
        assert.notStrictEqual(work.id, personal.id)
      })
    ))

  it.effect("confirms the provider revoked the token when an account disconnects", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { work } = yield* calendars(receiver)

        const disconnected = yield* disconnectConnection(receiver.owner, work.id)

        assert.strictEqual(disconnected.revocation, "confirmed")
      })
    ))

  it.effect("denies calls through a disconnected account and keeps its namesake working", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { owner } = receiver
        const { work, first, second } = yield* calendars(receiver)

        yield* disconnectConnection(owner, work.id)

        yield* Invoke.invoke(owner, "alpha", invocation(first)).pipe(
          expectFailure({ _tag: "IntegrationError", reason: "Denied" })
        )
        assert.deepStrictEqual((yield* Invoke.invoke(owner, "alpha", invocation(second))).data, {
          items: [{ id: "personal" }]
        })
      })
    ))
})
