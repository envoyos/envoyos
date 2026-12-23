import { assert, it } from "@effect/vitest"
import { AccessDenied } from "@envoyos/sdk/Access"
import { InstallationId, PrincipalId } from "@envoyos/sdk/Identifiers"
import { expectFailure } from "@envoyos/testing/Failures"
import { Effect, type Schema } from "effect"
import { randomUUID } from "node:crypto"

import { InstalledSession } from "../src/Installed.ts"
import * as Intents from "../src/Intents.ts"

interface Sent {
  readonly operation: string
  readonly resource: string
  readonly payload: Schema.Json
}

const session = (answer: Effect.Effect<Schema.Json, AccessDenied>, sent: Array<Sent> = []) =>
  InstalledSession.of({
    installation: InstallationId.make(randomUUID()),
    actor: { id: PrincipalId.make(randomUUID()), kind: "owner", fresh: false },
    csrf: "",
    revision: 1,
    name: "Journal",
    check: () => Effect.die("unused"),
    invoke: (operation, resource, payload) => {
      sent.push({ operation, resource, payload })
      return answer
    }
  })

it.effect("asks Core for an intent and returns the Home page to send the owner to", () => {
  const sent: Array<Sent> = []
  const intent = { id: randomUUID(), url: "https://os.example.org/intent/1", expiresAt: 1_800_000_000_000 }

  return Effect.gen(function*() {
    const created = yield* Intents.create({ action: "share", subject: { text: "Packing list" } })

    assert.deepStrictEqual(created, intent)
    assert.deepStrictEqual(sent, [{
      operation: "intents.create",
      resource: "intent",
      payload: { action: "share", subject: { text: "Packing list" } }
    }])
  }).pipe(Effect.provideService(InstalledSession, session(Effect.succeed(intent), sent)))
})

it.effect("fails with Core's refusal and with an answer that is not an intent", () =>
  Effect.gen(function*() {
    const request = { action: "share", subject: { text: "Packing list" } } as const

    yield* Intents.create(request).pipe(
      Effect.provideService(InstalledSession, session(Effect.fail(new AccessDenied()))),
      expectFailure({ _tag: "AccessDenied" })
    )
    yield* Intents.create(request).pipe(
      Effect.provideService(InstalledSession, session(Effect.succeed({ url: "https://os.example.org/" }))),
      expectFailure({ _tag: "SchemaError" })
    )
  }))
