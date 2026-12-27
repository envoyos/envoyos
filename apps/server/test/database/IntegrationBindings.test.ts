import { assert, layer } from "@effect/vitest"
import * as Bindings from "@envoyos/integrations/Bindings"
import { discoverTargets } from "@envoyos/integrations/connections/Discovery"
import { connectOAuth } from "@envoyos/integrations/connections/OAuth"
import * as Invoke from "@envoyos/integrations/executions/Invoke"
import * as OAuth from "@envoyos/integrations/providers/OAuth"
import { expectFailure } from "@envoyos/testing/Failures"
import { Effect } from "effect"

import { callback, invocation, withProviders } from "../fixtures/ConnectedAccounts.ts"
import { calendars } from "../fixtures/GoogleCalendar.ts"
import { providerReceiver } from "../fixtures/IntegrationProviders.ts"
import { Postgres } from "../setup/Postgres.ts"

layer(Postgres.layer, { timeout: "90 seconds" })("Integration bindings", (it) => {
  it.effect("denies calls through a revoked binding", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { shared } = yield* calendars(receiver)

        yield* Bindings.revoke(receiver.owner, shared.id, shared.revision)

        yield* Invoke.invoke(receiver.owner, "beta", invocation(shared)).pipe(
          expectFailure({ _tag: "IntegrationError", reason: "Denied" })
        )
      })
    ))

  it.effect("denies an app a binding that belongs to another app", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { first } = yield* calendars(receiver)

        yield* Invoke.invoke(receiver.owner, "beta", invocation(first)).pipe(
          expectFailure({ _tag: "IntegrationError", reason: "Denied" })
        )
      })
    ))

  it.effect("checks per-file Google access when granting, listing and using Drive operations", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const { owner, services, challenges, drive } = yield* providerReceiver(callback)

      yield* Effect.gen(function*() {
        const rename = "google.drive.files.rename"
        const metadata = "google.drive.files.get"
        const connect = Effect.fnUntraced(function*(code: string) {
          const request = yield* OAuth.start(owner, callback, {
            label: "Drive",
            operations: [rename, metadata]
          })
          const params = new URL(request.url).searchParams

          assert.notInclude(params.get("scope")?.split(" ") ?? [], "https://www.googleapis.com/auth/drive")
          challenges.set(code, params.get("code_challenge") ?? "")

          const account = yield* connectOAuth(owner, callback, params.get("state") ?? "", code)

          const { targets } = yield* discoverTargets(owner, account.id, "file")

          assert.include(targets[0].allowedOperations ?? [], rename)
          assert.include(targets[1].allowedOperations ?? [], metadata)
          assert.strictEqual(targets[1].allowedOperations?.includes(rename), code === "full-drive")
          return account.id
        })
        const grant = (connection: string, target: string, operation = rename) => Bindings.assign(owner, {
          app: "alpha",
          connection,
          slot: target + (operation === rename ? "-edit" : "-read"),
          environment: "development",
          target,
          kind: "file",
          operations: [operation]
        })

        const connection = yield* connect("drive")
        yield* grant(connection, "other").pipe(expectFailure({ _tag: "IntegrationError", reason: "UnsupportedScope" }))
        yield* grant(connection, "unknown").pipe(
          expectFailure({ _tag: "IntegrationError", reason: "UnsupportedScope" })
        )
        yield* grant(connection, "other", metadata)
        const file = yield* grant(connection, "opened")
        const edit = { ...invocation(file, rename), input: { name: "New name" } }
        yield* Invoke.preview(owner, "alpha", edit)

        drive.authorized = false
        yield* discoverTargets(owner, connection, "file")
        yield* Invoke.preview(owner, "alpha", edit).pipe(
          expectFailure({ _tag: "IntegrationError", reason: "UnsupportedScope" })
        )
        assert.deepStrictEqual((yield* Bindings.list(owner, "alpha")).map((row) => row.operations), [[metadata]])
        const ownerSlots = yield* Bindings.list(owner)
        const opened = ownerSlots.find((row) => row.id === file.id)
        assert.notInclude(opened?.allowedOperations ?? [], rename)
        assert.strictEqual(opened?.targetLabel, "Opened")

        yield* grant(yield* connect("full-drive"), "other")
      }).pipe(Effect.provide([runtime, services]))
    }))
})
