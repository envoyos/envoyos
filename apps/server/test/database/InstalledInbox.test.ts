/**
 * Mailbox consent and draft review for an app's inbox connection slot, against the local provider.
 */
import { assert, layer } from "@effect/vitest"
import { assign, revoke } from "@envoyos/integrations/Bindings"
import { discoverTargets } from "@envoyos/integrations/connections/Discovery"
import { connectOAuth } from "@envoyos/integrations/connections/OAuth"
import { invoke } from "@envoyos/integrations/executions/Invoke"
import { start } from "@envoyos/integrations/providers/OAuth"
import { requestSetup } from "@envoyos/integrations/Setup"
import * as Sync from "@envoyos/integrations/Sync"
import { expectFailure } from "@envoyos/testing/Failures"
import { Effect, Layer } from "effect"
import { randomUUID } from "node:crypto"

import { seedDataApp } from "../fixtures/InstalledSession.ts"
import { providerReceiver } from "../fixtures/IntegrationProviders.ts"
import { Postgres } from "../setup/Postgres.ts"

const callback = "https://api.os.localhost/integrations/google/callback"
const operations = ["google.gmail.messages.list", "google.gmail.messages.get", "google.gmail.drafts.create"]

/**
 * Runs `test` with Journal's inbox slot bound to a mailbox the owner connected through OAuth, and an unread-mail
 * search ready to invoke. `writes` collects every write the provider received.
 */
const withInbox = Effect.fnUntraced(
  function*<A, E, R>(test: (inbox: Inbox) => Effect.Effect<A, E, R>) {
    const { runtime } = yield* Postgres
    const { services, challenges, writes } = yield* providerReceiver(callback)

    return yield* bound(challenges).pipe(
      Effect.flatMap((inbox) => test({ ...inbox, writes })),
      Effect.provide(services.pipe(Layer.provideMerge(runtime)))
    )
  },
  Effect.scoped
)

const bound = Effect.fnUntraced(function*(challenges: Map<string, string>) {
  const { actor, installation } = yield* seedDataApp("journal")
  const app = installation.id
  const owner = { owner: actor.id, apps: [app], trace: randomUUID(), fresh: true }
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
  const call = {
    binding: binding.id,
    revision: binding.revision,
    key: randomUUID(),
    operation: operations[0],
    input: { search: "is:unread" }
  }

  return { app, owner, input, binding, call }
})

type Inbox = Effect.Success<ReturnType<typeof bound>> & { readonly writes: ReadonlyArray<unknown> }

layer(Postgres.layer, { timeout: "90 seconds" })("Installed inbox", (it) => {
  it.effect("reads unread messages through the bound mailbox", () =>
    withInbox(({ app, owner, call }) =>
      Effect.gen(function*() {
        assert.deepStrictEqual((yield* invoke(owner, app, call)).data, { messages: [{ id: "unread" }] })
      })
    ))

  it.effect("refuses a second assignment of the bound slot", () =>
    withInbox(({ owner, input, binding }) =>
      Effect.gen(function*() {
        yield* assign(owner, { ...input, revision: binding.revision }).pipe(
          expectFailure({ _tag: "IntegrationError", reason: "Conflict" })
        )
      })
    ))

  it.effect("refuses a sync the slot does not allow", () =>
    withInbox(({ app, owner, call }) =>
      Effect.gen(function*() {
        yield* Sync.create(owner, app, { ...call, interval: 60000 }).pipe(
          expectFailure({ _tag: "IntegrationError", reason: "Denied" })
        )
      })
    ))

  it.effect("holds a draft for review and refuses to send mail", () =>
    withInbox(({ app, owner, call, writes }) =>
      Effect.gen(function*() {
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
      })
    ))

  it.effect("refuses calls once the owner revokes the binding", () =>
    withInbox(({ app, owner, call, binding }) =>
      Effect.gen(function*() {
        yield* revoke(owner, binding.id, binding.revision)

        yield* invoke(owner, app, call).pipe(expectFailure({ _tag: "IntegrationError", reason: "Denied" }))
      })
    ))
})
