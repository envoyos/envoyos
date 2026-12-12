import type { Transaction } from "@envoyos/database/Database"
import type { Unauthorized } from "@envoyos/identity/Contract"
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core"
import { Effect } from "effect"
import { randomUUID } from "node:crypto"

import { events } from "./maintenance/Schema.ts"

/** @stability unstable */
export type Access = {
  app: string
  owner: string
  principal: string
  dropId?: string
  check: (
    tx: Transaction,
    mode: "reserve" | "complete" | "use",
    bytes: number
  ) => Effect.Effect<void, Unauthorized | EffectDrizzleQueryError>
}

/** @stability unstable */
export const event = Effect.fnUntraced(
  function*(tx: Transaction, app: string, owner: string, kind: string, target: string, now: number) {
    yield* tx.insert(events).values({ id: randomUUID(), app, owner, kind, target, createdAt: now })
  }
)
