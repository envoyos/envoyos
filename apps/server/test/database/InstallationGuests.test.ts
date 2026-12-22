/**
 * Guest invitations to an installed app: what a guest may do, how the owner narrows or ends it, and mailed invites.
 */
import { assert, describe, layer } from "@effect/vitest"
import { decide, guestGrant } from "@envoyos/applications/Access"
import { change } from "@envoyos/applications/Registry"
import { invitationAccess, invite } from "@envoyos/identity/access/Invitations"
import { CurrentActor, RequestContext } from "@envoyos/identity/Contract"
import { invite as emailInvite, verifyInvite } from "@envoyos/notifications/Invitations"
import { GuestId } from "@envoyos/sdk/Identifiers"
import { expectFailure } from "@envoyos/testing/Failures"
import { Effect } from "effect"
import { randomUUID } from "node:crypto"

import { deployment, publisher } from "../fixtures/Deployment.ts"
import { receiver } from "../fixtures/NotificationReceiver.ts"
import { inRequest } from "../fixtures/Request.ts"
import { Postgres } from "../setup/Postgres.ts"

const inRuntime = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  Effect.flatMap(Postgres, ({ runtime }) => Effect.provide(effect, runtime))

const read = { operation: "entries.read", resource: "entry" }
const write = { operation: "entries.write", resource: "entry" }
const input = {
  app: "tasks",
  role: "contributor",
  days: 0,
  workspace: "family",
  actions: [read.operation, write.operation],
  redeemHours: 1,
  label: "Guest"
}

// Tasks with entries.write granted, a visiting guest, and the owner's and the guest's request contexts.
const tasks = Effect.gen(function*() {
  const context = yield* deployment
  const { id } = yield* context.install(publisher("tasks")("1.0.0"))
  const app = yield* context.transaction(
    change(id, { action: "grants", revision: 1, grants: ["entries.read", "entries.write"] })
  )
  const visitor = { kind: "guest" as const, id: GuestId.make(randomUUID()), fresh: true }
  const owner = Effect.updateService(RequestContext, (request) => ({ ...request, installed: [app] }))
  const guest = <A, E, R>(self: Effect.Effect<A, E, R>) =>
    self.pipe(owner, Effect.provideService(CurrentActor, visitor))
  // Invites the visitor, who claims the invitation, and the owner confirms it.
  const issue = Effect.fnUntraced(function*(role: string, days: number) {
    const issued = yield* invite({ ...input, role, days }).pipe(owner)
    yield* invitationAccess("claim", { invitation: issued.invitation }).pipe(guest)
    yield* invitationAccess("confirm", { id: issued.id, guestId: visitor.id }).pipe(owner)

    return issued
  })
  const allowed = (operation: typeof read) => Effect.map(decide(app, operation).pipe(guest), (row) => row.decision)

  return { ...context, app, visitor, owner, guest, issue, allowed }
})

layer(Postgres.layer, { timeout: "90 seconds" })("Installation guests", (it) => {
  it.effect("refuses an invitation for an undeclared role or action or a private workspace", () =>
    inRuntime(Effect.gen(function*() {
      const { transaction, owner } = yield* tasks

      yield* transaction(Effect.gen(function*() {
        yield* invite({ ...input, role: "tester" }).pipe(owner, expectFailure({ _tag: "Invalid" }))
        yield* invite({ ...input, role: "reader" }).pipe(owner, expectFailure({ _tag: "Invalid" }))
        yield* invite({ ...input, actions: [read.operation, "intelligence.use"] }).pipe(
          owner,
          expectFailure({ _tag: "Invalid" })
        )
        yield* invite({ ...input, workspace: "test-private" }).pipe(owner, expectFailure({ _tag: "Invalid" }))
      }))
    })))

  it.effect("confirms an invitation only for the guest who claimed it", () =>
    inRuntime(Effect.gen(function*() {
      const { transaction, owner, guest } = yield* tasks

      yield* transaction(Effect.gen(function*() {
        const issued = yield* invite(input).pipe(owner)
        yield* invitationAccess("claim", { invitation: issued.invitation }).pipe(guest)

        yield* invitationAccess("confirm", { id: issued.id, guestId: randomUUID() }).pipe(
          owner,
          expectFailure({ _tag: "Invalid" })
        )
      }))
    })))

  describe("a contributor", () => {
    it.effect("may write", () =>
      inRuntime(Effect.gen(function*() {
        const { transaction, issue, allowed } = yield* tasks

        yield* transaction(Effect.gen(function*() {
          yield* issue("contributor", 0)

          assert.strictEqual(yield* allowed(write), "allow")
        }))
      })))

    it.effect("may only read once the owner narrows the invitation, which needs its current revision", () =>
      inRuntime(Effect.gen(function*() {
        const { transaction, issue, owner, allowed } = yield* tasks

        yield* transaction(Effect.gen(function*() {
          const shared = yield* issue("contributor", 0)
          const narrow = { id: shared.id, actions: [read.operation], revision: 1 }

          yield* invitationAccess("narrow", narrow).pipe(owner)

          yield* invitationAccess("narrow", narrow).pipe(owner, expectFailure({ _tag: "Conflict" }))
          assert.strictEqual(yield* allowed(write), "deny")
          assert.strictEqual(yield* allowed(read), "allow")
        }))
      })))

    it.effect("loses access once the owner cancels the invitation", () =>
      inRuntime(Effect.gen(function*() {
        const { transaction, issue, owner, allowed } = yield* tasks

        yield* transaction(Effect.gen(function*() {
          const shared = yield* issue("contributor", 0)

          yield* invitationAccess("cancel", { id: shared.id }).pipe(owner)

          assert.strictEqual(yield* allowed(read), "deny")
        }))
      })))
  })

  describe("a tester", () => {
    it.effect("works in a sandbox workspace of its own", () =>
      inRuntime(Effect.gen(function*() {
        const { transaction, issue, app, guest, allowed } = yield* tasks

        yield* transaction(Effect.gen(function*() {
          const temporary = yield* issue("tester", 7)

          const sandbox = yield* guestGrant(app).pipe(guest)

          assert.strictEqual(sandbox?.workspace, "test-" + temporary.id)
          assert.strictEqual(yield* allowed(write), "allow")
        }))
      })))

    it.effect("loses access when the invitation expires", () =>
      inRuntime(Effect.gen(function*() {
        const { transaction, issue, app, at, guest } = yield* tasks

        yield* transaction(Effect.gen(function*() {
          const temporary = yield* issue("tester", 7)

          assert.strictEqual((yield* decide(app, read).pipe(at(temporary.expires), guest)).decision, "deny")
        }))
      })))

    it.effect("loses the sandbox once the owner disables the guest", () =>
      inRuntime(Effect.gen(function*() {
        const { transaction, issue, app, owner, guest, visitor } = yield* tasks

        yield* transaction(Effect.gen(function*() {
          yield* issue("tester", 7)

          yield* invitationAccess("disable", { guestId: visitor.id }).pipe(owner)

          assert.isUndefined(yield* guestGrant(app).pipe(guest))
        }))
      })))
  })

  it.effect("verifies a mailed invitation with the code sent in a second mail", () =>
    inRuntime(Effect.gen(function*() {
      const { db, actor, app, anonymous } = yield* tasks
      const { mail, services } = yield* receiver
      const installed = <A, E, R>(work: Effect.Effect<A, E, R>) =>
        db.transaction((tx) => inRequest(tx, actor, { installed: [app] })(work))

      // The vault key lives in the layer, so one build must serve the invite and both verifications.
      const verified = yield* Effect.gen(function*() {
        yield* installed(emailInvite({
          email: "guest@example.com",
          app: "tasks",
          role: "contributor",
          days: 0,
          workspace: "family",
          actions: ["entries.read"],
          redeemHours: 1,
          label: "Mailed guest"
        })).pipe(Effect.flatten)
        const link = mail[0]?.match(/#invite=([\w-]{43})/)?.[1] ?? ""
        yield* installed(verifyInvite({ link }).pipe(anonymous)).pipe(Effect.flatten)
        const code = mail[1]?.match(/\b[0-9]{8}\b/)?.[0] ?? ""

        return yield* installed(verifyInvite({ link, code }).pipe(anonymous)).pipe(Effect.flatten)
      }).pipe(Effect.provide(services))

      assert.isTrue("verified" in verified && verified.verified)
      assert.isString("invitation" in verified ? verified.invitation : undefined)
    })))
})
