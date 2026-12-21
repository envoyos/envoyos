/**
 * Exercise mailbox consent and draft review against the local provider.
 * @stability unstable
 * @since 0.0.1
 */
import { assert } from "@effect/vitest"
import type { Principal } from "@envoyos/integrations/Authority"
import { assign, revoke } from "@envoyos/integrations/Bindings"
import { discoverTargets } from "@envoyos/integrations/connections/Discovery"
import { connectOAuth } from "@envoyos/integrations/connections/OAuth"
import { invoke } from "@envoyos/integrations/executions/Invoke"
import { start } from "@envoyos/integrations/providers/OAuth"
import { requestSetup } from "@envoyos/integrations/Setup"
import * as Sync from "@envoyos/integrations/Sync"
import { expectFailure } from "@envoyos/testing/Failures"
import { Effect } from "effect"
import { randomUUID } from "node:crypto"
import { providerReceiver } from "../fixtures/IntegrationProviders.ts"

/** @internal */
export const verifyInbox = Effect.fnUntraced(function*(owner: Principal, app: string) {
  const callback = "https://api.os.localhost/integrations/google/callback"
  const { services, challenges, writes } = yield* providerReceiver(callback)
  const operations = ["google.gmail.messages.list", "google.gmail.messages.get", "google.gmail.drafts.create"]
  yield* Effect.gen(function*() {
    const setup = yield* requestSetup(owner, app, { setup: "inbox" })
    const consent = new URL((yield* start(owner, callback, { label: "Inbox", operations })).url)
    challenges.set("mailbox", consent.searchParams.get("code_challenge") ?? "")
    const account = yield* connectOAuth(owner, callback, consent.searchParams.get("state") ?? "", "mailbox")
    yield* discoverTargets(owner, account.id, "account")
    const input = {
      app,
      slot: "inbox",
      setup: setup.id,
      connection: account.id,
      environment: "development" as const,
      kind: "account",
      target: "me",
      operations
    }
    const binding = yield* assign(owner, input)
    yield* assign(owner, { ...input, revision: binding.revision }).pipe(
      expectFailure({ _tag: "IntegrationError", reason: "Conflict" })
    )
    const call = {
      binding: binding.id,
      revision: binding.revision,
      key: randomUUID(),
      operation: operations[0],
      input: { search: "is:unread" }
    }
    assert.deepStrictEqual((yield* invoke(owner, app, call)).data, { messages: [{ id: "unread" }] })
    yield* Sync.create(owner, app, { ...call, interval: 60000 }).pipe(
      expectFailure({ _tag: "IntegrationError", reason: "Denied" })
    )
    const draft = {
      ...call,
      key: randomUUID(),
      operation: operations[2],
      input: { to: "test@example.org", subject: "Meeting", text: "Yes" }
    }
    assert.strictEqual((yield* invoke(owner, app, draft)).receipt.state, "pending")
    yield* invoke(owner, app, { ...draft, key: randomUUID(), operation: "google.gmail.messages.send" }).pipe(
      expectFailure({ _tag: "IntegrationError", reason: "Denied" })
    )
    assert.isEmpty(writes)
    yield* revoke(owner, binding.id, binding.revision)
    yield* invoke(owner, app, call).pipe(expectFailure({ _tag: "IntegrationError", reason: "Denied" }))
  }).pipe(Effect.provide(services))
}, Effect.scoped)
