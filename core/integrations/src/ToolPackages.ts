/**
 * Offline catalogue imports use the same publisher envelope as container apps.
 * Imported descriptions cannot supply executable routes or credentials.
 * @stability unstable
 * @since 0.0.1
 */
import { authenticate } from "@envoyos/applications/Release"
import { sha256Hex } from "@envoyos/crypto/Digest"
import { Database } from "@envoyos/database/Database"
import { audit } from "@envoyos/identity/Contract"
import { type publishTools, type signedTools, type toolPackage, toolRelease } from "@envoyos/protocol/Integrations"
import { and, desc, eq, inArray, sql } from "drizzle-orm"
import { Effect, Schema } from "effect"

import { context, fresh, type Principal, reject } from "./Authority.ts"
import { describe } from "./Catalogue.ts"
import { registered } from "./providers/Operations.ts"
import { bindings, connections, toolPackages as packages } from "./Schema.ts"

type Release = typeof toolRelease.Type
const object = Schema.is(Schema.JsonObject)
const array = (v: unknown) => Array.isArray(v) ? v.filter(object) : []
const record = (v: unknown): Schema.JsonObject => object(v) ? v : {}

function sources({ format, document, host }: Release) {
  const names = new Set<string>()
  const add = (name: unknown) => {
    if (typeof name !== "string" || names.has(name)) return false
    names.add(name)
    return true
  }
  if (format === "openapi") {
    if (
      !String(document.openapi).startsWith("3.") || array(document.servers).length !== 1 ||
      URL.parse(String(array(document.servers)[0].url))?.origin !== host
    ) return
    for (const route of Object.values(record(document.paths))) {
      if (record(route).servers) return
      for (const [method, operation] of Object.entries(record(route))) {
        if (!["get", "post", "patch", "put", "delete"].includes(method)) continue
        if (record(operation).servers || !add(record(operation).operationId)) return
      }
    }
  } else if (format === "graphql") {
    const schema = record(record(document.data ?? document).__schema)
    for (const type of array(schema.types)) {
      if (
        typeof type.name !== "string" ||
        ![record(schema.queryType).name, record(schema.mutationType).name].includes(type.name)
      ) continue
      for (const field of array(type.fields)) if (!add(field.name)) return
    }
  } else {
    for (const tool of array(record(document.result ?? document).tools)) {
      if (!object(tool.inputSchema) || !add(tool.name)) return
    }
  }
  return names
}

const pin = Effect.fnUntraced(function*(name: string, host: string) {
  const op = registered.get(name)
  if (!op || (!op.host ? op.provider !== "posthog" : op.host !== host)) return yield* reject("Denied")
  const schema = sha256Hex(JSON.stringify([yield* describe(name), op.risk, op.scopes, op.target, host]))
  return { schema, risk: op.risk, scopes: op.scopes, target: op.target }
})

/**
 * Verify a tool release before storing its immutable review record.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const propose = Effect.fn("ToolPackages.propose")(
  function*(actor: Principal, signed: typeof signedTools.Type, allowed?: ReadonlySet<string>) {
    const { descriptor, digest, publisher } = yield* authenticate(signed).pipe(Effect.mapError(() => reject("Invalid")))
    const release = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(toolRelease), {
      onExcessProperty: "error"
    })(descriptor).pipe(Effect.mapError(() => reject("Invalid")))
    const { id: slug, version, format, host } = release
    if (
      !host.startsWith("https://") || URL.parse(host)?.origin !== host || version > 2147483647 ||
      new Set(release.tools.map((t) => t.name)).size !== release.tools.length
    ) return yield* reject("Invalid")
    const names = sources(release)
    const tools = yield* Effect.forEach(release.tools, (t) => Effect.gen(function*() {
      if (!names?.has(t.from) || allowed && !allowed.has(t.operation)) return yield* reject("Denied")
      return { ...t, ...yield* pin(t.operation, host) }
    }))
    const db = yield* Database
    return yield* db.transaction((tx) => Effect.gen(function*() {
      const call = yield* context(tx, actor)
      yield* tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${"packages:" + actor.owner},0))`)
      const pending = yield* tx.select({ id: packages.id, digest: packages.digest }).from(packages).where(
        and(eq(packages.owner, actor.owner), eq(packages.state, "draft"))
      )
      const previous = pending.find((row) => row.digest === digest)
      if (previous) return { id: previous.id }
      if (pending.length >= 32) return yield* reject("Limited")
      const [row] = yield* tx.insert(packages).values({
        owner: actor.owner,
        created: call.now,
        slug,
        version,
        format,
        host,
        tools,
        digest,
        publisher
      }).onConflictDoNothing().returning()
      if (!row) return yield* reject("Conflict")
      yield* audit(call, "tools.propose", row.id)
      return { id: row.id }
    }))
  }
)

/**
 * List installed releases and pending requests without exposing the original source document.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const list = Effect.fn("ToolPackages.list")(function*(actor: Principal) {
  const db = yield* Database
  return yield* db.select().from(packages).where(
    and(eq(packages.owner, actor.owner), inArray(packages.state, ["draft", "active"]))
  ).orderBy(desc(packages.created))
})

/**
 * Enforce publisher continuity and increasing versions, even after retirement.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const publish = Effect.fn("ToolPackages.publish")(function*(actor: Principal, input: typeof publishTools.Type) {
  yield* fresh(actor)
  const db = yield* Database
  return yield* db.transaction((tx) => Effect.gen(function*() {
    yield* tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${"packages:" + actor.owner},0))`)
    const [row] = yield* tx.select().from(packages).where(
      and(eq(packages.id, input.id), eq(packages.owner, actor.owner), eq(packages.digest, input.digest))
    )
    if (!row || row.state === "retired") return yield* reject("Missing")
    const deploy = input.action === "activate"
    if (deploy) {
      const same = and(eq(packages.slug, row.slug), eq(packages.owner, actor.owner), eq(packages.deployed, true))
      const [prior] = yield* tx.select().from(packages).where(same).orderBy(desc(packages.version)).limit(1)
      if (row.state !== "draft" || prior && (prior.publisher !== row.publisher || prior.version >= row.version)) {
        return yield* reject("Conflict")
      }
      for (const t of row.tools) {
        if ((yield* pin(t.operation, row.host)).schema !== t.schema) return yield* reject("Conflict")
      }
      yield* tx.update(packages).set({ state: "retired" }).where(same)
    }
    yield* tx.update(packages).set({ state: deploy ? "active" : "retired", deployed: deploy || row.deployed }).where(
      eq(packages.id, row.id)
    )
    yield* audit(yield* context(tx, actor), "tools." + input.action, row.id)
    return { id: row.id }
  }))
})

/**
 * Only expose versioned names which still match the reviewed adapter.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const aliases = Effect.fn("ToolPackages.aliases")(function*(actor: Principal) {
  const rows = yield* list(actor)
  const aliases: Array<{ name: string; operation: string; host: string }> = []
  for (const row of rows) {
    if (row.state !== "active") continue
    for (const tool of row.tools) {
      const current = yield* Effect.result(pin(tool.operation, row.host))
      if (current._tag === "Success" && current.success.schema === tool.schema) {
        aliases.push({ name: alias(row, tool.name), operation: tool.operation, host: row.host })
      }
    }
  }
  return aliases
})

function alias(row: typeof toolPackage.Type, name: string) {
  return "tools." + row.slug + ".v" + row.version + "." + name
}

/**
 * Resolve the actual instance for providers that support multiple hosts.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const matchingHosts = Effect.fn("ToolPackages.hosts")(function*(owner: string) {
  const db = yield* Database
  return yield* db.select({ id: bindings.id, origin: connections.origin }).from(connections).innerJoin(
    bindings,
    eq(bindings.connection, connections.id)
  ).where(
    eq(connections.owner, owner)
  )
})
