import { assert, layer } from "@effect/vitest"
import { profiles } from "@envoyos/ai/Schema"
import { Database } from "@envoyos/database/Database"
import { deployment } from "@envoyos/integrations/Authority"
import { inbox } from "@envoyos/notifications/Schema"
import { and, eq } from "drizzle-orm"
import { Clock, Effect, Layer } from "effect"
import { HttpClient, HttpClientResponse } from "effect/http"
import { TestClock } from "effect/testing"

import { refreshPrices } from "../../src/modules/ai/Prices.ts"
import { receiver } from "../fixtures/Model.ts"
import { Postgres } from "../setup/Postgres.ts"

const day = 86400000

// Answers every request like models.dev with `body`, or with a 503 when `body` is undefined.
const catalog = (body?: unknown) =>
  Layer.succeed(
    HttpClient.HttpClient,
    HttpClient.make((request) =>
      Effect.succeed(HttpClientResponse.fromWeb(
        request,
        body === undefined ? new Response(null, { status: 503 }) : Response.json(body)
      ))
    )
  )

const listed = {
  openai: {
    models: {
      small: { id: "small", modalities: { input: ["text"], output: ["text"] }, cost: { input: 0.1, output: 1 } }
    }
  }
}

layer(Postgres.layer, { timeout: "90 seconds" })("Model prices", (it) => {
  it.effect("refreshes catalog prices in place and warns once before an unrefreshed price expires", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const { actor, services } = yield* receiver

      yield* Effect.gen(function*() {
        const db = yield* Database
        const environment = yield* deployment
        const start = yield* Clock.currentTimeMillis
        const name = "priced-" + actor.owner.slice(0, 8)
        const current = and(eq(profiles.owner, actor.owner), eq(profiles.name, name), eq(profiles.current, true))
        const read = Effect.map(db.select().from(profiles).where(current), ([row]) => row)
        const notices = db.select({ content: inbox.content }).from(inbox).where(eq(inbox.owner, actor.owner))

        yield* db.insert(profiles).values({
          owner: actor.owner,
          environment,
          name,
          revision: 4,
          current: true,
          created: start,
          config: {
            name,
            provider: "openai",
            model: "small",
            apps: [],
            aliases: [],
            modes: ["text"],
            enabled: true,
            privacy: ["internal"],
            context: 1024,
            maxTokens: 100,
            streaming: true,
            revision: 4,
            pricing: { revision: 2, expiresAt: start + day, input: 900000, output: 900000 }
          }
        })

        yield* refreshPrices.pipe(Effect.provide(catalog(listed)))
        const refreshed = yield* read

        assert.strictEqual(refreshed.revision, 4)
        assert.deepStrictEqual(refreshed.config.pricing, {
          revision: 3,
          expiresAt: start + 30 * day,
          input: 100000,
          output: 1000000
        })
        assert.deepStrictEqual(yield* notices, [])

        // The catalog stays down until three days before the refreshed price expires.
        yield* TestClock.adjust(27 * day + 1)
        yield* refreshPrices.pipe(Effect.provide(catalog()))
        yield* refreshPrices.pipe(Effect.provide(catalog()))

        assert.deepStrictEqual((yield* read).config.pricing, refreshed.config.pricing)
        const sent = yield* notices
        assert.lengthOf(sent, 1)
        assert.strictEqual(sent[0]?.content.title, "Model prices expire soon")
      }).pipe(Effect.provide([runtime, services]))
    }))
})
