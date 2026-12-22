/**
 * Google Calendar accounts and bindings that integration cases start from.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { assert } from "@effect/vitest"
import * as Bindings from "@envoyos/integrations/Bindings"
import { discoverTargets } from "@envoyos/integrations/connections/Discovery"
import { list as listConnections } from "@envoyos/integrations/connections/Metadata"
import { connectOAuth } from "@envoyos/integrations/connections/OAuth"
import * as Invoke from "@envoyos/integrations/executions/Invoke"
import * as OAuth from "@envoyos/integrations/providers/OAuth"
import * as Sync from "@envoyos/integrations/Sync"
import { Clock, Effect } from "effect"

import { callback, create, get, invocation, list, type Receiver } from "./ConnectedAccounts.ts"

/**
 * Starts a Google consent for the calendar operations and checks that it asks for offline access with PKCE.
 *
 * @stability unstable
 * @category testing
 * @since 0.0.1
 */
export const authorizeCalendar = Effect.fnUntraced(function*(receiver: Receiver, code: string, reconnect?: string) {
  const request = yield* OAuth.start(receiver.owner, callback, {
    label: "Calendar",
    operations: [list, create, "google.gmail.messages.send"],
    ...reconnect ? { reconnect } : {}
  })
  const consent = new URL(request.url)

  assert.strictEqual(consent.origin, receiver.origin)
  assert.strictEqual(consent.searchParams.get("access_type"), "offline")
  assert.strictEqual(consent.searchParams.get("code_challenge_method"), "S256")

  receiver.challenges.set(code, consent.searchParams.get("code_challenge") ?? "")

  return consent.searchParams.get("state") ?? ""
})

/**
 * Connects two Google accounts that share the label "Calendar" and binds `work` to alpha and beta and `personal` to
 * alpha.
 *
 * @stability unstable
 * @category testing
 * @since 0.0.1
 */
export const calendars = Effect.fnUntraced(function*(receiver: Receiver) {
  const { owner } = receiver
  const work = yield* connectOAuth(owner, callback, yield* authorizeCalendar(receiver, "work"), "work")
  const personal = yield* connectOAuth(owner, callback, yield* authorizeCalendar(receiver, "personal"), "personal")

  yield* discoverTargets(owner, work.id, "calendar")
  yield* discoverTargets(owner, personal.id, "calendar")

  const bind = (app: string, connection: string, slot: string) =>
    Bindings.assign(owner, {
      app,
      connection,
      slot,
      environment: "development",
      target: "primary",
      kind: "calendar",
      operations: [list, create]
    })

  const first = yield* bind("alpha", work.id, "work")
  const second = yield* bind("alpha", personal.id, "personal")
  const shared = yield* bind("beta", work.id, "work")

  return { work, personal, first, second, shared }
})

/**
 * Lists events as the owner through alpha's work binding, so a flow may replay the receipt.
 *
 * @stability unstable
 * @category testing
 * @since 0.0.1
 */
export const ownerCall = Effect.fnUntraced(function*(receiver: Receiver) {
  const accounts = yield* calendars(receiver)
  const call = yield* Invoke.invoke(receiver.owner, "alpha", invocation(accounts.first), "owner")

  return { ...accounts, source: call.receipt.id }
})

/**
 * Connects one Google account that may list and get events and binds it to alpha.
 *
 * @stability unstable
 * @category testing
 * @since 0.0.1
 */
export const calendarAccount = Effect.fnUntraced(function*(receiver: Receiver) {
  const { owner, challenges } = receiver
  const connect = Effect.fnUntraced(function*(reconnect?: string) {
    const request = yield* OAuth.start(owner, callback, {
      label: "Calendar",
      operations: [list, get],
      ...reconnect ? { reconnect } : {}
    })
    const consent = new URL(request.url)

    challenges.set("work", consent.searchParams.get("code_challenge") ?? "")

    return yield* connectOAuth(owner, callback, consent.searchParams.get("state") ?? "", "work")
  })
  const account = yield* connect()
  const connected = yield* Clock.currentTimeMillis

  yield* discoverTargets(owner, account.id, "calendar")

  const slot = yield* Bindings.assign(owner, {
    app: "alpha",
    connection: account.id,
    slot: "work",
    environment: "development",
    target: "primary",
    kind: "calendar",
    operations: [list, get]
  })
  const current = listConnections(owner.owner, account.id).pipe(Effect.map((rows) => rows[0]))
  const missingSync = Sync.create(owner, "alpha", {
    ...invocation(slot, get),
    input: { id: "deleted" },
    interval: 60000
  })

  return { connect, account, connected, slot, current, missingSync }
})
