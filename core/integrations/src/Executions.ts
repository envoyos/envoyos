/**
 * Idempotent provider dispatch, explicit approval and sanitized execution receipts.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { Database, type Transaction } from "@envoyos/database/Database"
import { publish } from "@envoyos/events/Outbox"
import { audit } from "@envoyos/identity/Contract"
import { Credentials } from "@envoyos/identity/Credentials"
import { vault } from "@envoyos/identity/Schema"
import type { decision, invocation } from "@envoyos/protocol/Integrations"
import { type BindingId, type OwnerId, ReceiptId } from "@envoyos/sdk/Identifiers"
import { and, desc, eq, gt, inArray, lt, sql } from "drizzle-orm"
import { Clock, Duration, Effect, Metric, Random, Redacted, Schema } from "effect"

import { authority, fresh, type IntegrationError, type Principal, reject } from "./Authority.ts"
import { resolve } from "./Bindings.ts"
import { credential } from "./Connections.ts"
import { classify, connectionPatch } from "./Failures.ts"
import { dailyRemaining, permittedInput, project } from "./Policy.ts"
import { compileRoute } from "./providers/OpenApi.ts"
import { execute, registered, validate } from "./providers/Operations.ts"
import { LocalTools } from "./providers/workspace/Provider.ts"
import { stored } from "./Review.ts"
import { connections, executions, type executionSources } from "./Schema.ts"

type Receipt = typeof executions.$inferSelect

type Invocation = typeof invocation.Type

const actions = (owner: OwnerId, app: string, key: string) =>
  and(eq(executions.owner, owner), eq(executions.app, app), eq(executions.key, key))

const admit = Effect.fnUntraced(
  function*(tx: Transaction, account: typeof connections.$inferSelect, app: string, operation: string, now: number) {
    if ((account.cooldown ?? 0) > now) return yield* reject("Limited")

    const recent = yield* tx.select({
      connection: executions.connection,
      app: executions.app,
      operation: executions.operation,
      state: executions.state
    }).from(executions).innerJoin(connections, eq(executions.connection, connections.id)).where(and(
      eq(connections.provider, account.provider),
      gt(executions.updated, now - 60000),
      gt(executions.attempts, 0)
    )).limit(300)

    const own = recent.filter((row) => row.connection === account.id)

    if (
      recent.length >= 300 || own.length >= 90 || own.filter((row) => row.app === app).length >= 60 ||
      own.filter((row) => row.operation === operation).length >= 40 ||
      own.filter((row) => row.state === "running").length >= 4
    ) {
      return yield* reject("Limited")
    }
  }
)

/**
 * Validate a proposed request without resolving secrets, reserving calls or contacting the provider.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const preview = Effect.fn("Integrations.preview")(
  function*(principal: Principal, app: string, request: Invocation) {
    const db = yield* Database

    return yield* db.transaction((tx) => Effect.gen(function*() {
      const { binding, operation, account } = yield* resolve(
        tx,
        principal,
        app,
        request.binding,
        request.revision,
        request.operation
      )
      const input = yield* permittedInput(operation, binding.policy, request.input)

      return {
        provider: account.provider,
        target: binding.target,
        operation: operation.name,
        inputFields: Object.keys(input),
        approval: operation.risk !== "read",
        dailyRemaining: yield* dailyRemaining(tx, binding, yield* Clock.currentTimeMillis, false)
      }
    }))
  }
)

type Gate = (tx: Transaction) => Effect.Effect<void, IntegrationError>

const reserve = Effect.fnUntraced(
  function*(
    principal: Principal,
    app: string,
    request: Invocation,
    source: typeof executionSources[number],
    gate?: Gate
  ) {
    const db = yield* Database
    const key = sha256Base64Url(JSON.stringify([source, request.key]))

    return yield* db.transaction((tx) => Effect.gen(function*() {
      if (gate) yield* gate(tx)
      const { owner } = principal
      yield* tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${"integration:" + owner},0))`)
      const now = yield* Clock.currentTimeMillis

      const { account, binding, operation } = yield* resolve(
        tx,
        principal,
        app,
        request.binding,
        request.revision,
        request.operation
      )
      const input = yield* permittedInput(operation, binding.policy, request.input)
      const hash = sha256Base64Url(
        JSON.stringify([
          owner,
          app,
          binding.id,
          binding.revision,
          binding.environment,
          account.id,
          account.revision,
          binding.target,
          operation.name,
          input,
          request.cursor ?? null
        ])
      )
      const [previous] = yield* tx.select().from(executions).where(actions(owner, app, key)).for("update")

      if (previous && (previous.digest !== hash || previous.source !== source)) return yield* reject("Conflict")
      if (previous && previous.state !== "approved") {
        return { row: previous, start: false, connectionRevision: account.revision }
      }

      const pending = !previous && operation.risk !== "read"

      if (previous && previous.updated + 900000 <= now) return yield* reject("Denied")
      if (!pending) {
        yield* admit(tx, account, app, operation.name, now)
        yield* dailyRemaining(tx, binding, now, true)
      }

      const [row] = previous
        ? yield* tx.update(executions).set({ state: "running", updated: now, attempts: previous.attempts + 1 }).where(
          eq(executions.id, previous.id)
        ).returning()
        : yield* tx.insert(executions).values({
          owner,
          app,
          binding: binding.id,
          revision: binding.revision,
          connection: account.id,
          target: binding.target,
          operation: operation.name,
          key,
          digest: hash,
          state: pending ? "pending" : "running",
          source,
          started: now,
          updated: now,
          trace: principal.trace,
          attempts: pending ? 0 : 1
        }).returning()

      if (previous) {
        yield* tx.delete(vault).where(
          and(eq(vault.owner, owner), eq(vault.service, "approval"), eq(vault.purpose, previous.id))
        )
      }
      if (!previous && source === "owner" && principal.fresh) {
        const credentials = yield* Credentials
        yield* authority(tx, principal, yield* Clock.currentTimeMillis)(
          credentials.store("tool-input", row.id, Redacted.make(JSON.stringify(request)))
        )
      }
      if (pending) {
        const credentials = yield* Credentials
        const now = yield* Clock.currentTimeMillis
        const asPrincipal = authority(tx, principal, now)

        yield* asPrincipal(credentials.storeManaged("approval", row.id, Redacted.make(JSON.stringify(request))))
        yield* publish(tx, { name: "integration.approval", app, id: row.id, trace: principal.trace })
      }

      return { row, start: !pending, connectionRevision: account.revision }
    }))
  }
)

const send = Effect.fnUntraced(
  function*(principal: Principal, row: Receipt, request: Invocation, connectionRevision: number) {
    const db = yield* Database
    const authorize = Effect.fnUntraced(function*(rejected?: Redacted.Redacted<string>) {
      const access = yield* credential(principal, row.connection, connectionRevision, rejected)
      const { operation, account } = yield* db.transaction((tx) =>
        resolve(tx, principal, row.app, row.binding, row.revision, row.operation)
      )
      if (account.id !== access.account.id || account.revision !== access.account.revision) {
        return yield* reject("Conflict")
      }
      yield* Metric.update(Metric.counter("platform_integrations_requests"), 1)
      return { operation, access }
    })
    const first = yield* authorize()
    const { operation } = first

    if (operation.provider === "workspace") {
      const local = yield* LocalTools
      const input = yield* validate(operation, request.input)

      if (row.target !== "self" || request.cursor) return yield* reject("Invalid")

      const data = yield* local({ actor: principal, app: row.app, id: row.id, operation: operation.name, input })

      return { data, next: null }
    }

    const issue = (attempt: typeof first) => execute(attempt.operation, {
      token: attempt.access.token,
      origin: attempt.access.origin,
      target: row.target,
      input: request.input,
      cursor: request.cursor ?? null
    })
    // Providers can expire tokens early or omit expires_in. Never replay a write.
    if (!first.access.account.oauth || operation.risk !== "read") return yield* issue(first)
    return yield* issue(first).pipe(
      Effect.catchIf(
        (error) => error._tag === "ProviderError" && error.reason === "Unauthorized",
        () => authorize(first.access.token).pipe(Effect.flatMap(issue))
      )
    )
  }
)

/**
 * Resubmitting the same key returns its receipt. Only an approved pending request can resume.
 * A late result updates the receipt but cannot change a replacement connection's health.
 * `replayed` is true when this call did not reach the provider: the stored receipt answers it, or it waits for
 * approval. Results stay out of history, so a replayed completed receipt carries no data.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const invoke = Effect.fn("Integrations.invoke")(
  function*(
    principal: Principal,
    app: string,
    request: Invocation,
    source: typeof executionSources[number] = "app",
    gate?: Gate
  ) {
    const { row, start, connectionRevision } = yield* reserve(principal, app, request, source, gate)

    if (!start) return { receipt: row, data: null, next: null, replayed: true }

    const result = yield* Effect.result(send(principal, row, request, connectionRevision))
    const db = yield* Database
    const now = yield* Clock.currentTimeMillis
    const error = result._tag === "Failure" ? result.failure : null
    const reason = error && ("_tag" in error) && (error._tag === "ProviderError" || error._tag === "IntegrationError")
      ? error.reason
      : error
      ? "Unavailable"
      : null
    const state = reason === "Unknown" ? "unknown" : reason ? "failed" : "completed"

    yield* Metric.update(Metric.gauge("platform_integrations_last_duration_ms"), Math.max(0, now - row.updated))

    if (error) yield* Metric.update(Metric.counter("platform_integrations_failures"), 1)

    const receipt = yield* db.transaction((tx) => Effect.gen(function*() {
      const [updated] = yield* tx.update(executions).set({ updated: now, state, reason }).where(and(
        eq(executions.id, row.id),
        eq(executions.state, "running"),
        eq(executions.attempts, row.attempts)
      )).returning()

      if (!updated) return yield* reject("Conflict")

      const [account] = yield* tx.select().from(connections).where(eq(connections.id, row.connection)).for("update")

      // Credential reads record their own refresh failures, so only the provider's answer changes health here.
      const consequence = error === null
        ? classify(null)
        : error._tag === "ProviderError"
        ? classify(error)
        : null
      const patch = consequence ? connectionPatch(account, consequence, now, yield* Random.nextBetween(1, 1.25)) : {}

      if (account.state === "active" && account.revision === connectionRevision) {
        yield* tx.update(connections).set({ lastUsed: now, ...patch }).where(eq(connections.id, account.id))

        if (patch.health !== undefined && patch.health !== account.health) {
          yield* publish(tx, { app: "system", name: "connection.health", id: account.id })
        }
      }

      yield* publish(tx, {
        app,
        id: row.id,
        name: error ? "integration.failed" : "integration.completed",
        trace: principal.trace
      })

      return updated
    }))

    if (result._tag === "Failure") return { receipt, data: null, next: null, replayed: false }

    // Preserve the completed receipt even when a concurrent revocation prevents releasing the response.
    const { binding } = yield* db.transaction((tx) =>
      resolve(tx, principal, row.app, row.binding, row.revision, row.operation)
    )

    return {
      receipt,
      data: project(result.success.data, binding.policy.outputFields),
      next: result.success.next,
      replayed: false
    }
  }
)

/**
 * Fresh owner decisions apply to the exact pending digest. An absent remote effect still needs a pinned retry.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const decide = Effect.fn("Integrations.decide")(
  function*(principal: Principal, id: string, request: typeof decision.Type) {
    if (!Schema.is(ReceiptId)(id)) return yield* reject("Denied")
    yield* fresh(principal)

    const db = yield* Database

    return yield* db.transaction((tx) => Effect.gen(function*() {
      const now = yield* Clock.currentTimeMillis
      const asPrincipal = authority(tx, principal, now)
      const [row] = yield* tx.select().from(executions).where(
        and(eq(executions.id, id), eq(executions.owner, principal.owner))
      ).for("update")

      if (!row || row.digest !== request.digest) return yield* reject("Denied")

      const { action } = request
      const reconcile = action === "confirmed" || action === "absent"

      if (row.state !== (reconcile ? "unknown" : "pending")) return yield* reject("Conflict")
      if (!reconcile && row.started + 900000 <= now) return yield* reject("Conflict")

      if (action === "approve" || action === "absent") {
        yield* resolve(tx, principal, row.app, row.binding, row.revision, row.operation)
      }

      const state = action === "confirmed" ? "completed" : action === "reject" ? "rejected" : "approved"
      const [updated] = yield* tx.update(executions).set({ state, approvedBy: principal.owner, updated: now })
        .where(eq(executions.id, id)).returning()

      if (action !== "approve") {
        yield* tx.delete(vault).where(
          and(eq(vault.owner, principal.owner), eq(vault.service, "approval"), eq(vault.purpose, id))
        )
      }
      yield* asPrincipal(audit("integration." + action, id))

      return updated
    }))
  }
)

/**
 * Resume only an approved receipt for the original caller and binding. Reservation rechecks the digest and all live grants.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const resume = Effect.fn("Integrations.resume")(
  function*(principal: Principal, app: string, binding: BindingId, id: string, source: "app" | "mcp" | "owner") {
    const { request } = yield* stored(principal, id, { app, binding, source })
    return yield* invoke(principal, app, request, source)
  }
)

/**
 * Returns bounded metadata without serialized arguments, results or remote response bodies.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const history = Effect.fn("Integrations.history")(function*(owner: OwnerId, id?: string) {
  if (id !== undefined && !Schema.is(ReceiptId)(id)) return []
  const db = yield* Database

  return yield* db.select().from(executions).where(
    and(eq(executions.owner, owner), id ? eq(executions.id, id) : undefined)
  )
    .orderBy(desc(executions.started), desc(executions.id)).limit(100)
})

/**
 * Never repeat a write after an interrupted process unless the owner reconciles its outcome. A running receipt counts as
 * interrupted after 2 minutes, or 30 seconds past its operation's timeout when that is longer.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const sweep = Effect.gen(function*() {
  const db = yield* Database
  const now = yield* Clock.currentTimeMillis

  yield* db.transaction((tx) => Effect.gen(function*() {
    yield* tx.delete(vault).where(and(eq(vault.service, "tool-input"), lt(vault.createdAt, now - 86400000)))
    yield* tx.delete(vault).where(and(eq(vault.service, "program"), lt(vault.createdAt, now - 1800000)))
    const expired = yield* tx.update(executions).set({ state: "expired", updated: now }).where(and(
      inArray(executions.state, ["pending", "approved"]),
      lt(executions.updated, now - 900000)
    )).returning({ id: executions.id })

    if (expired.length) {
      yield* tx.delete(vault).where(
        and(eq(vault.service, "approval"), inArray(vault.purpose, expired.map((row) => row.id)))
      )
    }
  }))

  const rows = yield* db.select({ row: executions, routes: connections.routes, origin: connections.origin })
    .from(executions)
    .innerJoin(connections, eq(connections.id, executions.connection))
    .where(and(eq(executions.state, "running"), lt(executions.updated, now - 120000)))
    .limit(50)

  for (const { row, routes, origin } of rows) {
    const route = routes?.find((item) => item.id === row.operation)
    const operation = registered.get(row.operation) ?? (route && compileRoute(route, origin))
    const interrupted = Math.max(120000, Duration.toMillis(operation?.timeout ?? 0) + 30000)

    // A long provider call is still running until its own timeout has passed.
    if (row.updated > now - interrupted) continue

    const state = operation?.risk === "read" ? "failed" : "unknown"

    yield* db.update(executions).set({ state, reason: "Interrupted", updated: now }).where(and(
      eq(executions.id, row.id),
      eq(executions.state, "running"),
      eq(executions.updated, row.updated)
    ))
  }
})
