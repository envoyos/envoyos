/**
 * A finite JSON interpreter. Every instruction calls one delegated operation.
 * @stability unstable
 * @since 0.0.1
 */
import * as Tools from "@envoyos/agents/Tools"
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { Database } from "@envoyos/database/Database"
import { Credentials } from "@envoyos/identity/Credentials"
import { vault } from "@envoyos/identity/Schema"
import { authority, type IntegrationError, reject } from "@envoyos/integrations/Authority"
import { Invalid, Missing } from "@envoyos/sdk/Errors"
import { BindingId } from "@envoyos/sdk/Identifiers"
import { and, eq } from "drizzle-orm"
import { Clock, Effect, Redacted, Schema } from "effect"

import { Current, recheck } from "./Access.ts"
import type { Entry } from "./Catalogue.ts"
import { programs } from "./Schema.ts"

const refusals: ReadonlySet<IntegrationError["reason"]> = new Set([
  "Denied",
  "Missing",
  "Reauthorize",
  "UnsupportedScope",
  "IdentityChanged"
])

const field = Schema.NonEmptyString.check(
  Schema.isMaxLength(128),
  Schema.isPattern(/^(?!__proto__$|prototype$|constructor$)[a-zA-Z0-9_-]+$/)
)
const path = Schema.Array(field).check(Schema.isMaxLength(12))
const step = Schema.Struct({
  operation: Schema.NonEmptyString,
  binding: BindingId,
  input: Schema.JsonObject,
  links: Schema.optionalKey(
    Schema.Array(Schema.Struct({ field, step: Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 7 })), path }))
      .check(Schema.isMaxLength(8))
  ),
  path: Schema.optionalKey(path),
  where: Schema.optionalKey(
    Schema.Struct({ path, equals: Schema.Union([Schema.String, Schema.Number, Schema.Boolean, Schema.Null]) })
  ),
  take: Schema.optionalKey(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 1024 }))),
  map: Schema.optionalKey(path)
})

/**
 * A finite program: a client-chosen idempotency key and up to eight steps. Each step calls one delegated operation
 * and may link fields from earlier results, filter, map or truncate its own result.
 * @internal
 */
export const program = Schema.Struct({
  key: Schema.NonEmptyString.check(Schema.isMaxLength(128)),
  steps: Schema.Array(step).check(Schema.isMinLength(1), Schema.isMaxLength(8))
})

function get(root: Schema.Json, keys: ReadonlyArray<string>): Schema.Json {
  let value = root

  for (const key of keys) {
    if (value === null || typeof value !== "object" || !Object.hasOwn(value, key)) return null
    value = Schema.is(Schema.JsonObject)(value) ? value[key] : value[Number(key)] ?? null
  }

  return value
}

const sized = (value: unknown, limit: number) => Buffer.byteLength(JSON.stringify(value)) <= limit
const reduce = Effect.fnUntraced(function*(item: typeof step.Type, raw: unknown) {
  if (!sized(raw, 2097152) || !Schema.is(Schema.Json)(raw)) return yield* reject("Limited")

  const value = get(raw, item.path ?? [])

  if (!item.where && !item.map && !item.take) return value
  if (!Array.isArray(value) || value.length > 20000) return yield* reject("Limited")

  const rows: Array<Schema.Json> = []

  for (const row of value) {
    if (item.where && get(row, item.where.path) !== item.where.equals) continue
    rows.push(item.map ? get(row, item.map) : row)
    if (rows.length === item.take) break
  }

  return rows
})

const checkpoint = Schema.Struct({ receipt: Schema.String, value: Schema.Json })

/**
 * Runs a program as the current MCP client. Access is checked again before and after every step. Each completed
 * step's result is sealed in the vault, so a retry with the same key and steps within 30 minutes resumes after the
 * last sealed step instead of calling it again. Fails with `Conflict` when the key was used for other steps, and
 * with `Unknown` when a write may have been sent but its result was never sealed.
 * @internal
 */
export const runProgram = Effect.fn("Mcp.program")(
  function*(request: typeof program.Type, entries: ReadonlyArray<Entry>) {
    if (!sized(request, 32768)) return yield* reject("Limited")

    const client = yield* Current
    const db = yield* Database
    const actor = client.principal
    const credentials = yield* Credentials
    const key = sha256Base64Url(JSON.stringify([client.id, request.key]))
    const digest = sha256Base64Url(JSON.stringify(request.steps))
    const now = yield* Clock.currentTimeMillis
    const selected = yield* Effect.forEach(request.steps, (item, index): Effect.Effect<Entry, Missing | Invalid> => {
      const entry = entries.find((e) => e.operation === item.operation && e.binding === item.binding)

      if (!entry) return Effect.fail(new Missing())

      // A link may read only from an earlier step.
      return item.links?.some((link) => link.step >= index) ? Effect.fail(new Invalid()) : Effect.succeed(entry)
    })

    yield* db.insert(programs).values({ key, digest, expires: now + 1800000 }).onConflictDoNothing()

    const [saved] = yield* db.select().from(programs).where(eq(programs.key, key))

    if (saved.digest !== digest || saved.expires <= now) return yield* reject("Conflict")

    const values: Array<Schema.Json> = []
    const receipts: Array<string> = []
    const check = Effect.gen(function*() {
      yield* recheck(client)
      yield* db.transaction((tx) =>
        Effect.forEach(selected, (e) => Tools.authorize(tx, actor, e.app, [e], "program"), { discard: true })
      )
    })

    for (const [index, item] of request.steps.entries()) {
      yield* check

      const entry = selected[index]
      const purpose = key + "." + index
      const cached = yield* db.transaction((tx) => Effect.gen(function*() {
        const [row] = yield* tx.select({ id: vault.id }).from(vault).where(
          and(eq(vault.owner, actor.owner), eq(vault.service, "program"), eq(vault.purpose, purpose))
        )

        if (!row) return null

        return yield* authority(tx, actor, yield* Clock.currentTimeMillis)(
          credentials.use(
            row.id,
            "program",
            purpose,
            (sealed) => Schema.decodeUnknownEffect(Schema.fromJsonString(checkpoint))(Redacted.value(sealed))
          )
        )
      }))

      if (cached) {
        values.push(cached.value)
        receipts.push(cached.receipt)
        continue
      }

      const input = { ...item.input }

      for (const link of item.links ?? []) input[link.field] = get(values[link.step], link.path)
      if (!sized(input, 65536)) return yield* reject("Limited")

      const result = yield* Tools.invoke(
        actor,
        entry.app,
        [entry],
        {
          input,
          binding: item.binding,
          revision: entry.revision,
          operation: entry.operation,
          key: "program." + purpose
        },
        "program",
        client.changes
      ).pipe(
        // Only a refusal proves nothing was sent. Any other failure may have happened after dispatch.
        Effect.mapError((error) =>
          error._tag === "IntegrationError" && refusals.has(error.reason) ? reject("Denied") : reject("Unknown")
        )
      )

      yield* check

      const { id, state, reason } = result.receipt
      receipts.push(id)

      if (state !== "completed") return { receipt: { id, state, reason }, receipts, data: null }
      // A crash after dispatch but before sealing a result cannot authorize replay of a write.
      if (result.replayed) return yield* reject("Unknown")

      const value = yield* reduce(item, result.data)

      if (!sized(value, 65536)) return yield* reject("Limited")

      yield* db.transaction((tx) => Effect.gen(function*() {
        yield* authority(tx, actor, yield* Clock.currentTimeMillis)(
          credentials.storeManaged("program", purpose, Redacted.make(JSON.stringify({ receipt: id, value })))
        )
      }))
      values.push(value)
    }

    yield* check

    return { receipts, data: values.at(-1) ?? null }
  }
)
