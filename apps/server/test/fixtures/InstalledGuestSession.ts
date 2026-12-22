/**
 * A guest invited to Journal as a reader, and that guest signed in through the installed session protocol.
 */
import { listActive, requireCredential } from "@envoyos/applications/Registry"
import type { Transaction } from "@envoyos/database/Database"
import { invitationAccess, invite } from "@envoyos/identity/access/Invitations"
import { issueCode, login, resolve } from "@envoyos/identity/Sessions"
import { GuestId } from "@envoyos/sdk/Identifiers"
import { Clock, Effect } from "effect"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"

import { journalSession } from "./InstalledSession.ts"
import { asRequest } from "./Request.ts"

const reader = {
  role: "reader",
  workspace: "family",
  actions: ["entries.read"],
  days: 1,
  redeemHours: 1,
  label: "Guest"
}

/**
 * Journal's owner session, and request contexts for the owner and for a guest invited to Journal as a reader. `confirm`
 * lets the guest in.
 */
export const invited = Effect.gen(function*() {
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

/** The confirmed guest signed in to Journal with a token of its own. */
export const signedIn = Effect.gen(function*() {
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
