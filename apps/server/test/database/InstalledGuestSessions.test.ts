/**
 * Guest sign-in through the installed session protocol, and what a guest's token may do.
 */
import { assert, layer } from "@effect/vitest"
import { allowsLogin, decide, guestLauncher } from "@envoyos/applications/Access"
import { listActive, requireCredential } from "@envoyos/applications/Registry"
import type { Transaction } from "@envoyos/database/Database"
import { invitationAccess, invite } from "@envoyos/identity/access/Invitations"
import { issueCode, login, resolve } from "@envoyos/identity/Sessions"
import { GuestId } from "@envoyos/sdk/Identifiers"
import { Clock, Effect } from "effect"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"

import { journalSession } from "../fixtures/InstalledSession.ts"
import { asRequest } from "../fixtures/Request.ts"
import { Postgres } from "../setup/Postgres.ts"

const inRuntime = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  Effect.flatMap(Postgres, ({ runtime }) => Effect.provide(effect, runtime))

const reader = {
  role: "reader",
  workspace: "family",
  actions: ["entries.read"],
  days: 1,
  redeemHours: 1,
  label: "Guest"
}

// Journal's owner session, and request contexts for the owner and for a guest invited to Journal as a reader.
const invited = Effect.gen(function*() {
  const context = yield* journalSession
  const { db, actor, journal, flow } = context
  const guestId = GuestId.make(randomUUID())
  const contexts = Effect.fnUntraced(function*(tx: Transaction) {
    const base = {
      tx,
      now: yield* TestClock.withLive(Clock.currentTimeMillis),
      actor,
      traceId: randomUUID(),
      origin: flow.home,
      apps: []
    }
    const owner = { ...base, installed: yield* listActive().pipe(asRequest(base)) }
    const guest = { ...owner, actor: { kind: "guest" as const, id: guestId, fresh: true } }
    const row = yield* requireCredential(journal.installation.id, journal.token).pipe(asRequest(owner))

    return { owner, guest, row }
  })
  const invitation = yield* db.transaction((tx) =>
    Effect.gen(function*() {
      const { owner, guest } = yield* contexts(tx)
      const issued = yield* invite({ ...reader, app: journal.installation.slug }).pipe(asRequest(owner))
      yield* invitationAccess("claim", { invitation: issued.invitation }).pipe(asRequest(guest))

      return issued
    })
  )
  const confirm = db.transaction((tx) =>
    Effect.flatMap(
      contexts(tx),
      ({ owner }) => invitationAccess("confirm", { id: invitation.id, guestId }).pipe(asRequest(owner))
    )
  )

  return { ...context, guestId, invitation, contexts, confirm }
})

// The confirmed guest signed in to Journal with a token of its own.
const signedIn = Effect.gen(function*() {
  const context = yield* invited
  const { db, post, begin, exchange, contexts } = context
  yield* context.confirm
  const pending = yield* post(begin)
  if (pending._tag !== "Begin") return yield* Effect.die("Expected a guest login")
  const code = yield* db.transaction((tx) =>
    Effect.gen(function*() {
      const { guest } = yield* contexts(tx)
      const family = yield* resolve(yield* login(guest.actor, undefined).pipe(asRequest(guest))).pipe(asRequest(guest))
      if (!family) return yield* Effect.die("Expected a guest session family")
      const url = new URL((yield* issueCode(pending.state, family.id).pipe(asRequest(guest))).location)

      return url.searchParams.get("code")
    })
  )
  const opened = yield* post({ ...exchange, state: pending.state, code })
  if (opened._tag !== "Exchange") return yield* Effect.die("Expected a guest token")

  return { ...context, guestToken: opened.token }
})

layer(Postgres.layer, { timeout: "90 seconds" })("Installed guest sessions", (it) => {
  it.effect("keeps a claimed but unconfirmed guest out of the app", () =>
    inRuntime(Effect.gen(function*() {
      const { db, contexts } = yield* invited

      yield* db.transaction((tx) =>
        Effect.gen(function*() {
          const { guest, row } = yield* contexts(tx)

          assert.isFalse(yield* allowsLogin(row).pipe(asRequest(guest)))
          assert.deepStrictEqual(yield* guestLauncher().pipe(asRequest(guest)), [])
        })
      )
    })))

  it.effect("lets a confirmed guest sign in, launch the app and only read", () =>
    inRuntime(Effect.gen(function*() {
      const { db, contexts, confirm, journal, read } = yield* invited

      yield* confirm

      yield* db.transaction((tx) =>
        Effect.gen(function*() {
          const { owner, guest, row } = yield* contexts(tx)
          const list = yield* invitationAccess("invitations", {}).pipe(asRequest(owner))
          assert.containsSubset(list, {
            invitations: [{ app: journal.installation.slug, label: "Guest", confirmed: true }]
          })
          assert.isTrue(yield* allowsLogin(row).pipe(asRequest(guest)))
          assert.deepStrictEqual(
            (yield* guestLauncher().pipe(asRequest(guest))).map((app) => app.id),
            [journal.installation.id]
          )
          assert.strictEqual((yield* decide(row, read).pipe(asRequest(guest))).decision, "allow")
          assert.strictEqual(
            (yield* decide(row, { ...read, operation: "entries.write" }).pipe(asRequest(guest))).decision,
            "deny"
          )
        })
      )
    })))

  it.effect("signs a guest decision with the invitation's grant, limited to its lifetime", () =>
    inRuntime(Effect.gen(function*() {
      const { authorize, guestToken } = yield* signedIn

      const decision = yield* authorize(guestToken)

      assert.containsSubset(decision, { grant: { workspace: "family", actions: ["entries.read"], tester: false } })
      assert.deepStrictEqual(decision.operations, ["entries.read"])
      assert.isAtMost(decision.ttl, decision.grant!.expires - decision.issued)
    })))

  it.effect("refuses the guest's token once the owner cancels its invitation, even after a new one", () =>
    inRuntime(Effect.gen(function*() {
      const { db, send, read, contexts, invitation, guestId, guestToken, journal, token } = yield* signedIn

      yield* db.transaction((tx) =>
        Effect.gen(function*() {
          const { owner, guest } = yield* contexts(tx)
          yield* invitationAccess("cancel", { id: invitation.id }).pipe(asRequest(owner))
          const next = yield* invite({
            app: journal.installation.slug,
            role: "tester",
            days: 7,
            redeemHours: 1,
            label: "Sandbox",
            actions: ["entries.read"]
          }).pipe(asRequest(owner))
          yield* invitationAccess("claim", { invitation: next.invitation }).pipe(asRequest(guest))
          yield* invitationAccess("confirm", { id: next.id, guestId }).pipe(asRequest(owner))
        })
      )

      assert.strictEqual((yield* send({ _tag: "Authorize", token: guestToken })).status, 401)
      assert.strictEqual((yield* send({ ...read, token: guestToken })).status, 401)
      assert.strictEqual((yield* send({ _tag: "Authorize", token })).status, 200)
    })))
})
