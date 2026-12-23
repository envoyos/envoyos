import { assert, it } from "@effect/vitest"
import { InstallationId, PrincipalId } from "@envoyos/sdk/Identifiers"
import { Effect, Schema } from "effect"
import { randomUUID } from "node:crypto"

import * as Events from "../src/Events.ts"
import { InstalledSession } from "../src/Installed.ts"

const delivery = (n: number) => ({
  event: randomUUID(),
  app: "contacts",
  topic: "person.updated",
  version: 1,
  resource: { kind: "person", id: "p" + n, revision: 1 },
  fields: {},
  occurred: n
})

// Core answers two full pages and an empty last one, keyed by the cursor each page hands out.
const pages: Record<string, Schema.Json> = {
  start: { items: [delivery(1), delivery(2)], next: "c2", more: true },
  c2: { items: [delivery(3)], next: "c3", more: true },
  c3: { items: [], next: "c3", more: false }
}

it.effect("reads every waiting page from the stored cursor and returns the last one", () => {
  const afters: Array<string | undefined> = []
  const session = InstalledSession.of({
    installation: InstallationId.make(randomUUID()),
    actor: { id: PrincipalId.make(randomUUID()), kind: "owner", fresh: false },
    csrf: "",
    revision: 1,
    name: "Journal",
    check: () => Effect.die("unused"),
    invoke: (_operation, _resource, payload) => {
      const after = Schema.is(Schema.Struct({ after: Schema.String }))(payload) ? payload.after : undefined
      afters.push(after)
      return Effect.succeed(pages[after ?? "start"]!)
    }
  })

  return Effect.gen(function*() {
    const handled: Array<string | null> = []
    const topics = [{ app: "contacts", topic: "person.updated", version: 1 }]

    const last = yield* Events.catchUp({ topics }, undefined, (page) =>
      Effect.sync(() => {
        handled.push(page.next)
      }))

    assert.strictEqual(last, "c3")
    assert.deepStrictEqual(handled, ["c2", "c3"])
    assert.deepStrictEqual(afters, [undefined, "c2", "c3"])
  }).pipe(Effect.provideService(InstalledSession, session))
})
