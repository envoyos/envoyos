/**
 * Daily usage rollups. Each request contributes to the row of its UTC start day, and every change to the request
 * moves that row by the difference, so a row always equals the sum over its requests.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { Transaction } from "@envoyos/database/Database"
import { and, eq, sql } from "drizzle-orm"
import { Effect } from "effect"

import { type requests, usageDays } from "../Schema.ts"

type Request = typeof requests.$inferSelect

const day = 86_400_000

const contribution = (request: Request) => ({
  settled: request.cost ?? 0,
  held: request.cost === null ? request.reserved : 0,
  requests: 1,
  tokens: request.input !== null && request.output !== null ? request.input + request.output : request.estimated
})

/**
 * Applies one request transition to its daily rollup inside the transaction that writes `ai.requests`. Pass no
 * `previous` for a new reservation. A settlement or reconciliation of a request whose day retention already removed
 * changes nothing, because that day lies outside every budget window.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const record = Effect.fnUntraced(function*(tx: Transaction, previous: Request | undefined, next: Request) {
  const after = contribution(next)
  const before = previous ? contribution(previous) : { settled: 0, held: 0, requests: 0, tokens: 0 }
  const change = {
    settled: after.settled - before.settled,
    held: after.held - before.held,
    requests: after.requests - before.requests,
    tokens: after.tokens - before.tokens
  }
  const key = {
    owner: next.owner,
    environment: next.environment,
    day: Math.floor(next.started / day) * day,
    app: next.app,
    agent: next.agent ?? "",
    provider: next.provider,
    role: next.role ?? "",
    model: next.model
  }

  if (!previous) {
    yield* tx.insert(usageDays).values({ ...key, ...change }).onConflictDoUpdate({
      target: [
        usageDays.owner,
        usageDays.environment,
        usageDays.day,
        usageDays.app,
        usageDays.agent,
        usageDays.provider,
        usageDays.role,
        usageDays.model
      ],
      set: {
        settled: sql`${usageDays.settled} + excluded.settled`,
        held: sql`${usageDays.held} + excluded.held`,
        requests: sql`${usageDays.requests} + excluded.requests`,
        tokens: sql`${usageDays.tokens} + excluded.tokens`
      }
    })

    return
  }

  if (Object.values(change).every((value) => value === 0)) return

  yield* tx.update(usageDays).set({
    settled: sql`${usageDays.settled} + ${change.settled}`,
    held: sql`${usageDays.held} + ${change.held}`,
    requests: sql`${usageDays.requests} + ${change.requests}`,
    tokens: sql`${usageDays.tokens} + ${change.tokens}`
  }).where(and(
    eq(usageDays.owner, key.owner),
    eq(usageDays.environment, key.environment),
    eq(usageDays.day, key.day),
    eq(usageDays.app, key.app),
    eq(usageDays.agent, key.agent),
    eq(usageDays.provider, key.provider),
    eq(usageDays.role, key.role),
    eq(usageDays.model, key.model)
  ))
})
