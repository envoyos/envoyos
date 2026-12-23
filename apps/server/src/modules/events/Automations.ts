/**
 * Lease a single step. Never keep an authorization transaction open over a worker or provider call.
 * @stability unstable
 * @since 0.0.1
 */
import { generate } from "@envoyos/ai/Gateway"
import { active } from "@envoyos/applications/Registry"
import { Database, type Transaction } from "@envoyos/database/Database"
import * as Scheduler from "@envoyos/database/Scheduler"
import { attemptSpan } from "@envoyos/database/TraceContext"
import { automations, type automationStates, outbox, publications, rules } from "@envoyos/events/Schema"
import { provideRequest } from "@envoyos/identity/Contract"
import { IntegrationError } from "@envoyos/integrations/Authority"
import { invoke } from "@envoyos/integrations/executions/Invoke"
import { send } from "@envoyos/notifications/Inbox"
import { Conflict, Forbidden, FreshSignInRequired, Invalid, Missing, Unauthorized } from "@envoyos/sdk/Errors"
import { ObjectId } from "@envoyos/sdk/Identifiers"
import { objects } from "@envoyos/storage/uploads/Schema"
import { AutomationProof, submitIn } from "@envoyos/workflows/Installed"
import { JobError } from "@envoyos/workflows/Jobs"
import { rulePins } from "@envoyos/workflows/leases/Proofs"
import { and, asc, eq, inArray, lte, min, sql } from "drizzle-orm"
import { EffectDrizzleQueryError } from "drizzle-orm/effect-core"
import { Cause, Clock, Effect, Schema } from "effect"

import { storageOperation } from "../storage/Installed.ts"

const claim = Effect.fnUntraced(function*(now: number) {
  const db = yield* Database
  return yield* db.transaction((tx) => Effect.gen(function*() {
    const [item] = yield* tx.select({ run: automations, rule: rules, event: outbox, fields: publications.fields })
      .from(automations).innerJoin(rules, eq(rules.id, automations.rule)).innerJoin(
        outbox,
        eq(outbox.id, automations.event)
      )
      .leftJoin(publications, eq(publications.event, outbox.id))
      .where(
        and(
          eq(rules.paused, false),
          inArray(automations.state, ["queued", "waiting", "running", "approval"]),
          lte(automations.due, now)
        )
      )
      .orderBy(asc(automations.due), asc(automations.id)).limit(1).for("update", { of: automations, skipLocked: true })
    if (!item) return null
    const { run, rule } = item
    const generation = run.generation + 1
    const stop = (state: typeof automationStates[number]) =>
      tx.update(automations).set({
        state,
        values: {},
        history: [...run.history, { step: run.step, at: now, outcome: state }]
      }).where(eq(automations.id, run.id)).pipe(Effect.asVoid)
    if (run.revision !== rule.revision) return yield* stop("superseded")
    // An approval bounds when the rest of the rule may start, not when it must finish.
    if (run.state === "approval" || run.approvedUntil !== null && run.approvedUntil <= now) {
      return yield* stop("expired")
    }
    if (now - run.created > 7 * 86400000) return yield* stop("expired")
    let values = run.values
    if (!run.generation) {
      const initial: Record<string, string> = { id: item.event.resourceId, revision: String(item.event.revision) }
      for (const [name, value] of Object.entries(item.fields ?? {})) initial["event." + name] = value
      if (rule.topic === "storage.object.created") {
        if (!Schema.is(ObjectId)(item.event.resourceId)) return yield* stop("filtered")
        const [file] = yield* tx.select({ mediaType: objects.mediaType, name: objects.name, source: objects.sourceId })
          .from(objects)
          .where(and(eq(objects.app, item.event.app), eq(objects.id, item.event.resourceId)))
        if (!file || file.source) return yield* stop("filtered")
        initial["event.mediaType"] = file.mediaType
        initial["event.name"] = file.name
      }
      const filter = rule.definition.filter
      if (filter && initial[filter.field] !== filter.equals) return yield* stop("filtered")

      yield* tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${rule.id},0))`)
      const used = yield* tx.$count(
        automations,
        and(
          eq(automations.rule, rule.id),
          sql`${automations.started} >= ${Math.floor(now / 86400000) * 86400000}`
        )
      )
      if (used >= rule.definition.daily) return yield* stop("limited")
      values = initial
    }

    yield* tx.update(automations).set({
      generation,
      started: run.started ?? now,
      state: "running",
      values,
      approvedUntil: null,
      due: now + 660000
    }).where(
      eq(automations.id, run.id)
    )
    return { ...item, run: { ...run, values, approvedUntil: null }, generation }
  }))
})

const processed = Schema.Struct({
  id: Schema.String,
  state: Schema.Literals(["completed", "rejected", "retry"]),
  output: Schema.NullOr(Schema.String)
})

type Claim = Exclude<Effect.Success<ReturnType<typeof claim>>, void | null>

const advance = Effect.fnUntraced(function*(item: Claim) {
  const { rule, run, event, generation } = item
  const db = yield* Database
  const now = yield* Clock.currentTimeMillis
  const { owner, definition } = rule
  const step = definition.steps[run.step]
  const key = "automation." + run.id + "." + run.step
  // The installation that published the event. `scope` checks it is the source app the rule pins.
  const source = event.app
  const principal = { owner, apps: [source], trace: event.trace, fresh: false }
  const values = { ...run.values }
  const read = Effect.fnUntraced(function*(field: string) {
    if (!Object.hasOwn(values, field)) return yield* new Invalid()
    return values[field]
  })
  // Rechecks the rule and its pins in `tx`, and returns the provider that runs an effect as the rule's owner with the
  // installation of each app the rule names.
  const scope = Effect.fnUntraced(function*(tx: Transaction) {
    const at = yield* Clock.currentTimeMillis
    const asRule = provideRequest(
      tx,
      { id: owner, kind: "owner", fresh: false },
      { now: at, traceId: event.trace, apps: [source], origin: "automation" }
    )
    const [current] = yield* tx.select().from(rules).where(eq(rules.id, rule.id)).for("share")
    if (!current) return yield* new Missing()
    if (current.revision !== run.revision) return yield* new Conflict()
    if (current.paused || run.approvedUntil !== null && run.approvedUntil <= at) return yield* new Forbidden()

    const apps = yield* rulePins(tx, rule.pins)
    if (apps?.get(rule.source) !== source) return yield* new Conflict()

    return { asRule, apps }
  })
  yield* db.transaction(scope)

  let reference: string | undefined
  let cost = run.cost
  let due = now
  let state: typeof automationStates[number] = "queued"
  let next = run.step + 1

  if (step?._tag === "approval") {
    state = "approval"
    next = run.step
    due = now + step.minutes * 60000
    reference = (yield* db.transaction((tx) => Effect.gen(function*() {
      yield* scope(tx)
      return yield* send(tx, owner, {
        app: "system",
        category: "automation",
        title: "Approve " + definition.name,
        summary: "Approve or reject this run in Console within " + step.minutes +
          (step.minutes === 1 ? " minute." : " minutes."),
        urgency: "high",
        dedupe: key
      })
    }))).id
  } else if (step?._tag === "wait") {
    due = now + step.seconds * 1000
  } else if (step?._tag === "notify") {
    reference = (yield* db.transaction((tx) => Effect.gen(function*() {
      yield* scope(tx)
      return yield* send(tx, owner, {
        app: "system",
        category: "automation",
        title: step.title,
        summary: definition.name,
        urgency: "normal",
        dedupe: key
      })
    }))).id
  } else if (step?._tag === "operation" || step?._tag === "connection") {
    const input: Record<string, string> = {}
    for (const [name, field] of Object.entries(step.mapping)) input[name] = yield* read(field)
    if (step._tag === "operation") {
      const job = yield* db.transaction((tx) => Effect.gen(function*() {
        const { asRule, apps } = yield* scope(tx)
        // `scope` holds every pin, so this is the release the owner reviewed. It must still provide the operation to
        // automations, because a rule may run only what an app offers, never an internal job.
        const app = apps.get(step.app)
        if (!app) return yield* new Forbidden()

        const { release: { manifest } } = yield* asRule(active(app))
        const operation = manifest.provides?.find((item) =>
          item.name === step.operation && item.version === step.version && item.audiences.includes("automations")
        )
        const definition = manifest.jobs?.find((item) => item.name === operation?.job)
        if (!operation || !definition) return yield* new Forbidden()

        return yield* submitIn(
          tx,
          app,
          owner,
          { job: definition.name, version: definition.version, key, input },
          undefined,
          AutomationProof.make({
            automation: run.id,
            step: run.step,
            operation: { name: step.operation, version: step.version }
          })
        )
      }))
      reference = job.id
      if (job.status === "completed") {
        if (Schema.is(Schema.JsonObject)(job.output)) {
          for (const [field, value] of Object.entries(job.output)) {
            if (typeof value === "string") values[step.id + "." + field] = value
          }
        }
      } else if (["failed", "cancelled", "timed_out"].includes(job.status)) state = "failed"
      else state = "waiting"
    } else {
      const { receipt } = yield* invoke(principal, source, {
        binding: step.binding,
        revision: step.revision,
        operation: step.operation,
        input,
        key
      })
      reference = receipt.id
      if (receipt.state !== "completed") {
        state = ["pending", "running", "unknown"].includes(receipt.state) ? "waiting" : "failed"
      }
    }
  } else if (step?._tag === "generate") {
    if (cost >= definition.maxCost) return yield* new Forbidden()
    const result = yield* generate(
      principal,
      source,
      {
        profile: step.role,
        privacy: step.privacy,
        prompt: yield* read(step.field),
        key,
        maxCost: definition.maxCost - cost
      },
      { requireRole: true }
    )
    reference = result.id
    if (result.cost === null) return yield* new Forbidden()
    cost += result.cost
    values[step.id + ".text"] = result.text
  } else if (step) {
    const task = yield* db.transaction((tx) => Effect.gen(function*() {
      const { asRule } = yield* scope(tx)
      const installation = yield* asRule(active(source))
      if (!installation.grants.includes("storage.processing.run")) return yield* new Forbidden()
      return yield* asRule(storageOperation(installation, "storage.processing.run", step.collection, {
        id: event.resourceId,
        kind: step._tag,
        consent: step.consent
      }))
    }))
    if (!Effect.isEffect(task)) return yield* new Invalid()
    const receipt = yield* task
    if (!Schema.is(processed)(receipt)) return yield* new Invalid()
    reference = receipt.id
    if (receipt.state === "retry") state = "waiting"
    else if (receipt.state !== "completed") state = "failed"
    else if (step._tag === "ocr" && receipt.output) {
      // The read authorizes in one transaction and fetches the bytes after commit. The generation fence below
      // discards the text if another worker took the run meanwhile.
      const read = yield* db.transaction((tx) => Effect.gen(function*() {
        const { asRule } = yield* scope(tx)
        const installation = yield* asRule(active(source))

        return yield* asRule(storageOperation(installation, "storage.objects.read", step.collection, {
          id: receipt.output
        }))
      }))
      const result = Effect.isEffect(read) ? yield* read : read
      if (!Schema.is(Schema.Struct({ body: Schema.String }))(result)) return yield* new Invalid()
      values[step.id + ".text"] = Buffer.from(result.body, "base64").toString("utf8")
    }
  }

  // A step that waits on a provider polls again sooner at first, then about once a minute.
  if (state === "waiting") {
    next = run.step
    due = now + Math.min(60000, 3000 * 2 ** run.attempts)
  }
  if (state === "failed") next = run.step
  const done = state === "queued" && next >= definition.steps.length && step?._tag !== "wait"
  const history = state === "waiting" && run.history.at(-1)?.outcome === "waiting" ?
    run.history :
    [...run.history, {
      step: run.step,
      at: yield* Clock.currentTimeMillis,
      outcome: state === "queued" ? "completed" : state,
      ...reference && { reference }
    }]
  yield* db.update(automations).set({
    state: done ? "completed" : state,
    step: next,
    cost,
    due,
    attempts: next === run.step ? run.attempts + 1 : 0,
    failures: 0,
    values: done ? {} : values,
    history
  })
    .where(and(eq(automations.id, run.id), eq(automations.generation, generation)))
})

const refusals = [Unauthorized, Forbidden, FreshSignInRequired, Missing, Conflict] as const

// Failures that pass with time: a provider at capacity or with its worker stopped, a step that ran out of time, and a
// database or provider outage.
const transient = (error: unknown) =>
  error instanceof JobError ? error.reason === "Busy" : Cause.isTimeoutError(error) ||
    error instanceof EffectDrizzleQueryError ||
    error instanceof IntegrationError && (error.reason === "Unavailable" || error.reason === "Limited")

// A run retries a transient failure on the same step this many times before it fails.
const retries = 8

/**
 * Claims up to four automation steps and advances each one, recording failures on their automations.
 * @internal
 */
export const tick = Effect.gen(function*() {
  const now = yield* Clock.currentTimeMillis
  const db = yield* Database
  const items = []
  let drained = false

  for (let index = 0; index < 4; index++) {
    const item = yield* claim(now)
    if (item === null) {
      drained = true
      break
    }
    if (item) items.push(item)
  }

  yield* Effect.forEach(items, (item) => {
    const { event, run, generation } = item

    const fenced = and(eq(automations.id, run.id), eq(automations.generation, generation))
    const end = (outcome: "denied" | "failed") =>
      db.update(automations).set({
        state: outcome,
        // A run that lost its authority, its rule or its pinned release forgets the values it carried.
        ...outcome === "denied" && { values: {} },
        history: [...run.history, { step: run.step, at: now, outcome }]
      }).where(fenced).pipe(Effect.asVoid)

    return advance(item).pipe(
      Effect.timeout("10 minutes"),
      attemptSpan("Automation.advance", event.originatingSpan, event.app, generation, {
        runId: run.id,
        eventId: event.id
      }),
      Effect.catch((error) => {
        if (refusals.some((refusal) => error instanceof refusal)) return end("denied")
        if (!transient(error) || run.failures >= retries) return end("failed")

        return db.update(automations).set({
          state: "waiting",
          due: now + Math.min(60000, 3000 * 2 ** run.failures),
          attempts: run.attempts + 1,
          failures: run.failures + 1
        }).where(fenced).pipe(Effect.asVoid)
      }),
      // A defect fails this run only, so the other steps of the pass finish.
      Effect.catchCause((cause) =>
        Cause.hasInterruptsOnly(cause)
          ? Effect.failCause(cause)
          : Effect.logError("Automation step failed", cause).pipe(Effect.andThen(end("failed")))
      )
    )
  }, { concurrency: 4, discard: true })

  if (!drained) return Scheduler.Outcome.Worked()

  const [next] = yield* db.select({ due: min(automations.due) }).from(automations)
    .innerJoin(rules, eq(rules.id, automations.rule))
    .where(and(eq(rules.paused, false), sql`${automations.state} in ('queued', 'waiting', 'running', 'approval')`))

  return Scheduler.idleUntil(next.due)
})
