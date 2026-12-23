/**
 * Resolve each app a rule names at review time and pin its publisher and release until the next review.
 * @stability unstable
 * @since 0.0.1
 */
import { installations } from "@envoyos/applications/Schema"
import { Database, type Transaction } from "@envoyos/database/Database"
import { EventError } from "@envoyos/events/Events"
import { automations, outbox, type RulePin, rules } from "@envoyos/events/Schema"
import { list } from "@envoyos/integrations/Bindings"
import { describe } from "@envoyos/integrations/Catalogue"
import type { Change, Rule } from "@envoyos/protocol/Automation"
import { Forbidden, Missing } from "@envoyos/sdk/Errors"
import type { OwnerId } from "@envoyos/sdk/Identifiers"
import type { Manifest } from "@envoyos/sdk/Manifest"
import { and, desc, eq, isNotNull, sql } from "drizzle-orm"
import { Clock, Effect, Schema } from "effect"

const enabled = and(
  eq(installations.status, "active"),
  eq(installations.healthy, true),
  isNotNull(installations.credential)
)

// The operations an app provides to automations whose job runs with its current grants, with that job's contract.
const operations = (manifest: Manifest, grants: ReadonlyArray<string>) =>
  (manifest.provides ?? []).flatMap((item) => {
    const job = manifest.jobs?.find((definition) => definition.name === item.job)
    if (!item.audiences.includes("automations") || !job || job.capabilities?.some((c) => !grants.includes(c))) {
      return []
    }

    return [{
      name: item.name,
      version: item.version,
      title: item.title,
      risk: item.risk,
      ...item.approval && { approval: item.approval },
      input: job.input,
      output: job.output
    }]
  })

/**
 * The enabled installations with the events, provided operations and connection operations automation rules can use.
 * Each is named by its manifest id, and carries the installation id and release digest a review pins.
 * @internal
 */
export const catalogue = Effect.fnUntraced(function*(tx: Transaction, owner: OwnerId) {
  const rows = yield* tx.select().from(installations).where(enabled)

  const bindings = rows.some((row) => row.grants.includes("connections.execute"))
    ? yield* list({ owner, apps: rows.map((r) => r.id), trace: "automation", fresh: false }, undefined, tx)
    : []
  const connections = yield* Effect.forEach(
    bindings.flatMap((b) =>
      b.operations.map((operation) => ({ app: b.app, binding: b.id, slot: b.slot, revision: b.revision, operation }))
    ),
    Effect.fnUntraced(function*(item) {
      const { input } = yield* describe(item.operation)
      return { ...item, input: Schema.is(Schema.JsonObject)(input.schema) ? input.schema : {} }
    })
  )
  return rows.map(({ id, slug, publisher, digest, release: { manifest }, grants, revision, name }) => ({
    id: slug,
    installation: id,
    publisher,
    digest,
    revision,
    name: name ?? manifest.name,
    events: [
      ...grants.includes("events.publish")
        ? (manifest.events ?? []).map((event) => ({ ...event, name: slug + "." + event.name }))
        : [],
      ...grants.includes("storage.objects.read")
        ? [{ name: "storage.object.created", resource: "file", version: 1, fields: ["name", "mediaType"] }]
        : []
    ],
    operations: grants.includes("jobs.run") ? operations(manifest, grants) : [],
    connections: grants.includes("connections.execute") ? connections.filter((c) => c.app === id) : [],
    collections: manifest.resources?.map((r) => r.name) ?? [],
    roles: manifest.intelligence?.map((r) => r.role) ?? [],
    grants
  }))
})

const validateMapping = Effect.fnUntraced(
  function*(input: Schema.JsonObject, mapping: Readonly<Record<string, string>>) {
    const properties = input.properties
    if (
      !Schema.is(Schema.JsonObject)(properties) || Object.keys(mapping).some((key) => {
        const property = properties[key]
        return !Schema.is(Schema.JsonObject)(property) || property.type !== "string"
      }) ||
      Array.isArray(input.required) &&
        input.required.some((key) => typeof key !== "string" || !Object.hasOwn(mapping, key))
    ) return yield* new EventError({ reason: "Invalid" })
  }
)

const pin = (app: Pick<RulePin, "publisher" | "digest" | "grants">): RulePin => ({
  publisher: app.publisher,
  digest: app.digest,
  grants: [...app.grants].sort()
})

/**
 * Checks a rule against the current catalogue and returns the publisher and release it pins for each app it names.
 * @internal
 */
export const review = Effect.fnUntraced(function*(tx: Transaction, owner: OwnerId, rule: typeof Rule.Type) {
  const apps = yield* catalogue(tx, owner)
  const source = apps.find((a) => a.id === rule.source)
  const event = source?.events.find((e) => e.name === rule.topic && e.version === rule.version)
  if (!source || !event) return yield* new Missing()

  const pins: Record<string, RulePin> = { [source.id]: pin(source) }
  const fields = new Set(["id", "revision", ...event.fields.map((field) => "event." + field)])
  if (rule.filter && !fields.has(rule.filter.field)) return yield* new EventError({ reason: "Invalid" })

  let scanned: string | undefined
  for (const step of rule.steps) {
    if ("mapping" in step && Object.values(step.mapping).some((field) => !fields.has(field))) {
      return yield* new EventError({ reason: "Invalid" })
    }
    if (step._tag === "operation") {
      const app = apps.find((item) => item.id === step.app)
      const operation = app?.operations.find((item) => item.name === step.operation && item.version === step.version)
      if (!app || !operation) return yield* new Missing()

      yield* validateMapping(operation.input, step.mapping)
      pins[app.id] = pin(app)
      const output = operation.output.properties
      if (output && typeof output === "object") {
        for (const key of Object.keys(output)) fields.add(step.id + "." + key)
      }
    }
    if (step._tag === "connection") {
      const binding = source.connections.find((c) =>
        c.binding === step.binding && c.revision === step.revision && c.operation === step.operation
      )
      if (!binding) return yield* new Missing()
      yield* validateMapping(binding.input, step.mapping)
    }
    if (step._tag === "scan" || step._tag === "ocr") {
      if (
        rule.topic !== "storage.object.created" || !source.grants.includes("storage.processing.run") ||
        !source.collections.includes(step.collection)
      ) return yield* new Forbidden()
      if (
        step._tag === "ocr" &&
        !["storage.objects.reserve", "storage.objects.write", "storage.objects.publish"].every((g) =>
          source.grants.includes(g)
        )
      ) return yield* new Forbidden()
      if (step._tag === "ocr" && scanned !== step.collection) return yield* new EventError({ reason: "Invalid" })
      if (step._tag === "scan") scanned = step.collection
      else fields.add(step.id + ".text")
    }
    if (step._tag === "generate") {
      if (!source.grants.includes("intelligence.use") || !source.roles.includes(step.role)) {
        return yield* new Forbidden()
      }
      if (!fields.has(step.field) || !rule.maxCost) return yield* new EventError({ reason: "Invalid" })
      fields.add(step.id + ".text")
    }
  }

  return pins
})

/**
 * The owner's automation catalogue, rules and recent automations.
 * @internal
 */
export const overview = Effect.fn("Automation.overview")(function*(owner: OwnerId) {
  const db = yield* Database
  return yield* db.transaction((tx) => Effect.gen(function*() {
    const apps = (yield* catalogue(tx, owner)).map(({ installation: _, digest: _digest, ...app }) => app)
    const definitions = yield* tx.select().from(rules).where(eq(rules.owner, owner)).orderBy(desc(rules.created))
    const recent = yield* tx.select({
      id: automations.id,
      rule: automations.rule,
      event: automations.event,
      state: automations.state,
      step: automations.step,
      created: automations.created,
      cost: automations.cost,
      history: automations.history,
      due: automations.due,
      trace: outbox.trace,
      revision: automations.revision
    })
      .from(automations).innerJoin(rules, eq(rules.id, automations.rule)).innerJoin(
        outbox,
        eq(outbox.id, automations.event)
      ).where(eq(rules.owner, owner)).orderBy(desc(automations.created)).limit(100)
    return { apps, definitions, recent }
  }))
})

/**
 * Saves, previews, pauses, starts or decides an owner's automation rule.
 * @internal
 */
export const change = Effect.fn("Automation.change")(function*(owner: OwnerId, command: typeof Change.Type) {
  const db = yield* Database
  const now = yield* Clock.currentTimeMillis
  return yield* db.transaction((tx) => Effect.gen(function*() {
    if (command._tag === "save" || command._tag === "preview") {
      const definition = command.definition
      const pins = yield* review(tx, owner, definition)
      if (command._tag === "preview") {
        return {
          recipients: Object.keys(pins),
          steps: definition.steps.map((s) => s._tag),
          maxCost: definition.maxCost
        }
      }

      const { source, topic, version } = definition
      const values = { source, topic, version, pins, definition }
      if (!command.id) {
        const [row] = yield* tx.insert(rules).values({ ...values, owner, revision: 1, created: now }).returning({
          id: rules.id
        })
        return row
      }
      const [row] = yield* tx.update(rules).set({ ...values, revision: command.revision + 1 }).where(
        and(eq(rules.id, command.id), eq(rules.owner, owner), eq(rules.revision, command.revision))
      ).returning({ id: rules.id })
      if (!row) return yield* new EventError({ reason: "Conflict" })
      return row
    }

    if (command._tag === "pause") {
      const [row] = yield* tx.update(rules).set({ paused: command.paused }).where(
        and(eq(rules.owner, owner), eq(rules.id, command.id), eq(rules.revision, command.revision))
      ).returning({ id: rules.id })
      if (!row) return yield* new EventError({ reason: "Conflict" })
      return row
    }

    if (command._tag === "start") {
      const [match] = yield* tx.select({ rule: rules.id, revision: rules.revision }).from(rules).innerJoin(
        installations,
        and(
          eq(installations.slug, rules.source),
          sql`${rules.pins} -> ${rules.source} ->> 'publisher' = ${installations.publisher}`
        )
      ).innerJoin(
        outbox,
        and(
          eq(outbox.app, sql`${installations.id}::text`),
          eq(outbox.name, rules.topic),
          eq(outbox.version, rules.version)
        )
      ).where(
        and(eq(rules.owner, owner), eq(rules.id, command.id), eq(outbox.id, command.event), eq(rules.paused, false))
      )
      if (!match) return yield* new Missing()
      const [started] = yield* tx.insert(automations).values({ ...match, event: command.event, created: now, due: now })
        .onConflictDoNothing().returning({ id: automations.id })
      if (!started) return yield* new EventError({ reason: "Conflict" })
      return started
    }

    const [item] = yield* tx.select({ run: automations, rule: rules }).from(automations).innerJoin(
      rules,
      eq(automations.rule, rules.id)
    ).where(
      and(
        eq(automations.id, command.id),
        eq(rules.owner, owner),
        eq(automations.revision, rules.revision),
        eq(rules.paused, false)
      )
    ).for("no key update")
    if (!item) return yield* new Missing()
    const { run, rule } = item
    const step = rule.definition.steps[run.step]
    if (command._tag === "decide") {
      if (run.state !== "approval" || run.due <= now || step?._tag !== "approval" || command.step !== run.step) {
        return yield* new EventError({ reason: "Conflict" })
      }
      const outcome = command.approve ? "approved" : "rejected"
      yield* tx.update(automations).set({
        state: command.approve ? "queued" : "rejected",
        ...!command.approve && { values: {} },
        due: now,
        step: run.step + 1,
        attempts: 0,
        // The approved rest of the rule must start before the approval window ends, and then runs to its end.
        approvedUntil: run.due,
        history: [...run.history, { step: run.step, at: now, outcome }]
      }).where(eq(automations.id, run.id))
    } else {
      if (run.state !== "failed" || run.history.length >= 64) return yield* new EventError({ reason: "Conflict" })
      yield* tx.update(automations).set({
        state: "queued",
        due: now,
        attempts: 0,
        failures: 0,
        history: [...run.history, { step: run.step, at: now, outcome: "replayed" }]
      }).where(eq(automations.id, run.id))
    }
    return { id: run.id }
  }))
})
