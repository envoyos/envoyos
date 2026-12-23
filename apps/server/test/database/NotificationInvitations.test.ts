import { assert, layer } from "@effect/vitest"
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { Database } from "@envoyos/database/Database"
import { invitationAccess, invitationValid } from "@envoyos/identity/access/Invitations"
import { tick } from "@envoyos/notifications/Dispatcher"
import { invite, verifyInvite } from "@envoyos/notifications/Invitations"
import { challenges } from "@envoyos/notifications/Schema"
import { expectFailure } from "@envoyos/testing/Failures"
import { Effect } from "effect"
import { TestClock } from "effect/testing"

import { call, now, proof, withReceiver } from "../fixtures/NotificationOwner.ts"
import { asRequest } from "../fixtures/Request.ts"
import { wakes } from "../fixtures/Wakes.ts"
import { Postgres } from "../setup/Postgres.ts"

const guestInvitation = {
  email: "reader@example.com",
  app: "alpha",
  role: "reader",
  label: "Reader",
  days: 1,
  redeemHours: 1
}

// Invites a guest by email and returns the mailed link. `ask` requests a code for it at a time, `verify` checks a code
// a minute after the first request, and `valid` says whether an invitation token can be redeemed.
const mailedInvitation = Effect.fnUntraced(function*(mail: Array<string>) {
  const db = yield* Database
  const invitation = yield* db.transaction((tx) => invite(guestInvitation).pipe(asRequest(call(tx)))).pipe(
    Effect.flatten
  )
  const link = mail.at(-1)?.match(/\/auth#invite=([\w-]{43})/)?.[1] ?? ""

  const ask = (at: number) =>
    db.transaction((tx) => verifyInvite({ link }).pipe(asRequest({ ...call(tx), actor: undefined, now: at }))).pipe(
      Effect.flatten
    )
  const verify = (code: string) =>
    db.transaction((tx) =>
      verifyInvite({ link, code }).pipe(asRequest({ ...call(tx), actor: undefined, now: now + 62000 }))
    ).pipe(Effect.flatten)
  const valid = (token: string) =>
    db.transaction((tx) => invitationValid(sha256Base64Url(token)).pipe(asRequest(call(tx))))

  return { db, invitation, link, ask, verify, valid }
})

// Verifies the mailed code of a guest invitation and returns the invitation token it issued.
const enrolled = Effect.fnUntraced(function*(mail: Array<string>) {
  const context = yield* mailedInvitation(mail)
  yield* context.ask(now)
  const code = proof(mail.at(-1)!)

  const result = yield* context.verify(code)
  if (!("invitation" in result) || !result.invitation) return yield* Effect.die("Missing enrollment token")

  return { ...context, code, enrollment: result.invitation }
})

layer(Postgres.layer, { timeout: "90 seconds" })("Guest invitations", (it) => {
  it.effect("reports a bounced guest invitation as rejected", () =>
    withReceiver(now, () =>
      Effect.gen(function*() {
        const db = yield* Database

        const rejected = yield* db.transaction((tx) =>
          invite({ ...guestInvitation, email: "bounce@example.com" }).pipe(asRequest(call(tx)))
        ).pipe(Effect.flatten)

        assert.strictEqual(rejected.delivery, "rejected")
      })))

  it.effect("does not accept a mailed invitation link before its code is verified", () =>
    withReceiver(now, ({ mail }) =>
      Effect.gen(function*() {
        const { link, valid } = yield* mailedInvitation(mail)

        assert.lengthOf(link, 43)
        assert.isFalse(yield* valid(link))
      })))

  it.effect("refuses an invitation code that a resend replaced", () =>
    withReceiver(now, ({ mail }) =>
      Effect.gen(function*() {
        const { ask, verify } = yield* mailedInvitation(mail)
        yield* ask(now)
        const first = proof(mail.at(-1)!)

        yield* ask(now + 61000)

        assert.deepEqual(yield* verify(first), { verified: false })
      })))

  it.effect("issues a guest invitation once for the current code", () =>
    withReceiver(now, ({ mail }) =>
      Effect.gen(function*() {
        const { verify, valid, enrollment, code } = yield* enrolled(mail)

        assert.isTrue(yield* valid(enrollment))
        yield* verify(code).pipe(expectFailure({ _tag: "Missing" }))
      })))

  it.effect("invalidates an issued invitation when the owner cancels it", () =>
    withReceiver(now, ({ mail }) =>
      Effect.gen(function*() {
        const { db, invitation, valid, enrollment } = yield* enrolled(mail)

        yield* db.transaction((tx) => invitationAccess("cancel", { id: invitation.id }).pipe(asRequest(call(tx))))

        assert.isFalse(yield* valid(enrollment))
      })))

  // The dispatcher scrubs a revoked link on its next pass, so revoking wakes it instead of waiting for expiry.
  it.effect("wakes the dispatcher when a pending invitation is cancelled and refuses its link", () =>
    withReceiver(now, ({ mail }) =>
      Effect.gen(function*() {
        const { db, invitation, ask } = yield* mailedInvitation(mail)
        const sent = mail.length

        const cancelled = yield* wakes(
          db.transaction((tx) => invitationAccess("cancel", { id: invitation.id }).pipe(asRequest(call(tx))))
        )

        assert.include(cancelled, "notifications")
        yield* ask(now).pipe(expectFailure({ _tag: "Missing" }))
        assert.lengthOf(mail, sent)
      })))

  it.effect("scrubs the links and codes of expired invitation challenges", () =>
    withReceiver(now, ({ mail }) =>
      Effect.gen(function*() {
        const { db, ask } = yield* mailedInvitation(mail)
        yield* ask(now)

        yield* TestClock.setTime(now + 3600000)
        yield* tick

        const pending = yield* db.select({ link: challenges.link, code: challenges.code }).from(challenges)
        assert.isNotEmpty(pending)
        assert.isTrue(pending.every((item) => item.link === null && item.code === null))
      })))
})
