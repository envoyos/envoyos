import { assert, layer } from "@effect/vitest"
import * as Bindings from "@envoyos/integrations/Bindings"
import { disconnect as disconnectConnection } from "@envoyos/integrations/connections/Disconnect"
import { discoverTargets } from "@envoyos/integrations/connections/Discovery"
import * as Approvals from "@envoyos/integrations/executions/Approvals"
import * as Invoke from "@envoyos/integrations/executions/Invoke"
import { review } from "@envoyos/integrations/Review"
import { expectFailure } from "@envoyos/testing/Failures"
import * as Flows from "@envoyos/workflows/ToolFlows"
import { Effect } from "effect"

import { create, invocation, type Receiver, withProviders } from "../fixtures/ConnectedAccounts.ts"
import { calendars, ownerCall } from "../fixtures/GoogleCalendar.ts"
import { Postgres } from "../setup/Postgres.ts"

// Asks to create an event through alpha's work binding, which waits for the owner's approval.
const pendingWrite = Effect.fnUntraced(function*(receiver: Receiver) {
  const accounts = yield* calendars(receiver)
  const input = { summary: "Planning", start: "2027-01-02T08:00:00Z", end: "2027-01-02T09:00:00Z" }
  const request = { ...invocation(accounts.first, create), input }
  const pending = yield* Invoke.invoke(receiver.owner, "alpha", request)

  return { ...accounts, input, request, pending }
})

// Approves the pending event creation without resuming it.
const approvedWrite = Effect.fnUntraced(function*(receiver: Receiver) {
  const write = yield* pendingWrite(receiver)
  const { id, digest } = write.pending.receipt

  yield* Approvals.decide(receiver.owner, id, { action: "approve", digest })

  return write
})

// Binds alpha to send Gmail from the work account only to the owner's address.
const guardedEmail = Effect.fnUntraced(function*(receiver: Receiver) {
  const { owner } = receiver
  const accounts = yield* calendars(receiver)

  yield* discoverTargets(owner, accounts.work.id, "account")

  const email = yield* Bindings.assign(owner, {
    app: "alpha",
    environment: "development",
    slot: "updates",
    connection: accounts.work.id,
    target: "me",
    kind: "account",
    operations: ["google.gmail.messages.send"],
    policy: { destinations: ["owner@example.test"] }
  })
  const message = {
    ...invocation(email, "google.gmail.messages.send"),
    input: { to: "owner@example.test", subject: "Planning", text: "Sensitive message" }
  }

  return { ...accounts, message }
})

layer(Postgres.layer, { timeout: "90 seconds" })("Integration approvals", (it) => {
  it.effect("holds a write for approval without calling the provider", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { request, pending } = yield* pendingWrite(receiver)

        assert.strictEqual(pending.receipt.state, "pending")
        assert.deepStrictEqual(receiver.writes, [])
        assert.deepStrictEqual((yield* review(receiver.owner, pending.receipt.id)).request, request)
      })
    ))

  it.effect("accepts one approval and then closes the review", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { owner } = receiver
        const { pending } = yield* pendingWrite(receiver)
        const { id, digest } = pending.receipt
        const approve = Approvals.decide(owner, id, { action: "approve", digest })

        yield* approve

        yield* approve.pipe(expectFailure({ _tag: "IntegrationError", reason: "Conflict" }))
        yield* review(owner, id).pipe(expectFailure({ _tag: "IntegrationError", reason: "Missing" }))
      })
    ))

  it.effect("refuses a different input under an approved write's key", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { request, input } = yield* approvedWrite(receiver)
        const changed = { ...request, input: { ...input, summary: "Different" } }

        yield* Invoke.invoke(receiver.owner, "alpha", changed).pipe(
          expectFailure({ _tag: "IntegrationError", reason: "Conflict" })
        )
      })
    ))

  it.effect("resumes an approved write only for its app and source, and replays its receipt", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { owner, writes } = receiver
        const { first, request, pending } = yield* approvedWrite(receiver)
        const { id } = pending.receipt

        yield* Approvals.resume(owner, "beta", first.id, id, "app").pipe(
          expectFailure({ _tag: "IntegrationError", reason: "Missing" })
        )
        yield* Approvals.resume(owner, "alpha", first.id, id, "mcp").pipe(
          expectFailure({ _tag: "IntegrationError", reason: "Missing" })
        )
        const completed = yield* Approvals.resume(owner, "alpha", first.id, id, "app")
        const replay = yield* Invoke.invoke(owner, "alpha", request)

        assert.strictEqual(completed.receipt.id, id)
        assert.strictEqual(replay.receipt.state, "completed")
        assert.deepStrictEqual(writes, ["work"])
      })
    ))

  it.effect("resumes a write the owner marked absent after its outcome was unknown", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { owner, writes, failures } = receiver
        const { first, pending } = yield* approvedWrite(receiver)
        const { id, digest } = pending.receipt

        failures.createStatus = 503
        const unknown = yield* Approvals.resume(owner, "alpha", first.id, id, "app")
        assert.strictEqual(unknown.receipt.state, "unknown")

        yield* Approvals.decide(owner, id, { action: "absent", digest })
        const completed = yield* Approvals.resume(owner, "alpha", first.id, id, "app")

        assert.strictEqual(completed.receipt.state, "completed")
        assert.deepStrictEqual(writes, ["work"])
        yield* Approvals.resume(owner, "alpha", first.id, id, "app").pipe(
          expectFailure({ _tag: "IntegrationError", reason: "Missing" })
        )
      })
    ))

  it.effect("shows an owner call's request only to a freshly signed-in owner", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { owner } = receiver
        const { first, source } = yield* ownerCall(receiver)

        assert.strictEqual((yield* Flows.inspect(owner, source)).request.binding, first.id)
        yield* Flows.inspect({ ...owner, fresh: false }, source).pipe(
          expectFailure({ _tag: "IntegrationError", reason: "Reauthorize" })
        )
      })
    ))

  it.effect("does not inspect an app's call as a flow source", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { pending } = yield* pendingWrite(receiver)

        yield* Flows.inspect(receiver.owner, pending.receipt.id).pipe(
          expectFailure({ _tag: "IntegrationError", reason: "Missing" })
        )
      })
    ))

  it.effect("previews an email for approval without its body", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { message } = yield* guardedEmail(receiver)

        const inspection = yield* Invoke.preview(receiver.owner, "alpha", message)

        assert.isTrue(inspection.approval)
        assert.notInclude(JSON.stringify(inspection), message.input.text)
      })
    ))

  it.effect("denies an email to a recipient outside the binding's destinations", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { message } = yield* guardedEmail(receiver)
        const redirected = { ...message, input: { ...message.input, to: "other@example.test" } }

        yield* Invoke.invoke(receiver.owner, "alpha", redirected).pipe(
          expectFailure({ _tag: "IntegrationError", reason: "Denied" })
        )
      })
    ))

  it.effect("holds an email to an allowed recipient for approval", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { message } = yield* guardedEmail(receiver)

        assert.strictEqual((yield* Invoke.invoke(receiver.owner, "alpha", message)).receipt.state, "pending")
      })
    ))

  it.effect("denies approving a write after its account disconnects", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { owner } = receiver
        const { work, pending } = yield* pendingWrite(receiver)

        yield* disconnectConnection(owner, work.id)

        yield* Approvals.decide(owner, pending.receipt.id, { action: "approve", digest: pending.receipt.digest }).pipe(
          expectFailure({ _tag: "IntegrationError", reason: "Denied" })
        )
        assert.deepStrictEqual(receiver.writes, [])
      })
    ))
})
