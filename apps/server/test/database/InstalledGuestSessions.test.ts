/**
 * Guest sign-in through the installed session protocol, and what a guest's token may do.
 */
import { assert, layer } from "@effect/vitest"
import { allowsLogin, decide, guestLauncher } from "@envoyos/applications/Access"
import { invitationAccess, invite } from "@envoyos/identity/access/Invitations"
import { Effect } from "effect"

import { invited, signedIn } from "../fixtures/InstalledGuestSession.ts"
import { asRequest } from "../fixtures/Request.ts"
import { Postgres } from "../setup/Postgres.ts"

const inRuntime = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  Effect.flatMap(Postgres, ({ runtime }) => Effect.provide(effect, runtime))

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
