import { limits, requests } from "@envoyos/ai/Schema"
import { Database } from "@envoyos/database/Database"
import type { UserId } from "@envoyos/tide-domain/Ids"
import { Clock, Effect } from "effect"
import { fromString, toUUID } from "typeid-js"

export const useBudget = Effect.fnUntraced(function*(userId: UserId, day = 1_000_000) {
  const db = yield* Database
  const scope = { owner: toUUID(fromString(userId, "user")), environment: "production" as const }
  yield* db.insert(limits).values([
    { ...scope, key: "day", config: { period: "day", app: "tide", limit: day } },
    { ...scope, key: "month", config: { period: "month", app: "tide", limit: 150_000_000 } }
  ])
  yield* db.insert(requests).values({
    ...scope,
    app: "tide",
    key: crypto.randomUUID(),
    attempt: 0,
    trace: crypto.randomUUID(),
    profile: "creative",
    role: "drafting",
    revision: 1,
    provider: "anthropic",
    model: "writer",
    mode: "text",
    state: "completed",
    reserved: 3_000_000,
    cost: 3_000_000,
    estimated: 10,
    started: yield* Clock.currentTimeMillis
  })
}, Effect.orDie)
