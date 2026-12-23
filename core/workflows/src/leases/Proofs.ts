/**
 * Checks that the proof a run was submitted under still holds before a worker receives or continues it.
 * @stability unstable
 * @since 0.0.1
 */
import * as Links from "@envoyos/applications/Links"
import { appLinks, installations, intents } from "@envoyos/applications/Schema"
import { CurrentTransaction, type Transaction } from "@envoyos/database/Database"
import { automations, type RulePin, rules } from "@envoyos/events/Schema"
import { ownerOf } from "@envoyos/identity/passkeys/Owner"
import { InstallationId, type OwnerId } from "@envoyos/sdk/Identifiers"
import { and, eq, inArray, sql } from "drizzle-orm"
import { Effect, Schema } from "effect"

import { released } from "../Approvals.ts"
import { type AppCallProof, asksOwner, type EventProof, proofOf, type ToolProof } from "../Installed.ts"
import { schedules } from "../scheduling/Schema.ts"
import { type Run, runs } from "../Schema.ts"

/**
 * The worker's installation at the time of the handoff, with the caller's checks for tool grants and Telegram links.
 * @internal
 */
export interface Handoff<E> {
  readonly app: string
  readonly now: number
  readonly installation: Pick<
    typeof installations.$inferSelect,
    "revision" | "restoreGeneration" | "grants" | "release"
  >
  readonly allowed: (
    tx: Transaction,
    app: string,
    owner: OwnerId,
    proof: typeof ToolProof.Type
  ) => Effect.Effect<boolean, E>
  readonly currentLink?:
    | ((tx: Transaction, owner: OwnerId) => Effect.Effect<{ readonly link: string } | null, E>)
    | undefined
}

/**
 * Whether another app's call still stands for the provider run `row`: the caller is active, healthy and holds
 * `apps.call`, its link is granted at exactly the proof's revision, the provider is the running installation of that
 * link's publisher and still provides the operation to apps with the pinned contract through the run's job, and the
 * `apps` kill switch blocks neither app. A revocation or mode change bumps the revision, so it fails this check.
 * @internal
 */
export const appCallStands = Effect.fnUntraced(function*(
  tx: Transaction,
  row: Pick<Run, "app" | "job">,
  proof: Pick<typeof AppCallProof.Type, "caller" | "link" | "linkRevision" | "operation">
) {
  const [caller] = yield* tx.select().from(installations).where(eq(installations.id, proof.caller)).for("share")
  if (
    !caller?.credential || caller.restoring || caller.status !== "active" || !caller.healthy ||
    !caller.grants.includes("apps.call")
  ) return false

  const [link] = yield* tx.select().from(appLinks).where(and(
    eq(appLinks.id, proof.link),
    eq(appLinks.caller, proof.caller),
    eq(appLinks.kind, "operation")
  ))
  if (!link || link.name !== proof.operation.name || link.version !== proof.operation.version) return false

  const found = yield* Links.current(proof.caller, link).pipe(Effect.provideService(CurrentTransaction, tx))

  return found?.link.revision === proof.linkRevision && found.provider.id === row.app &&
    found.operation?.job === row.job
})

/**
 * The current form of an event delivery's proof for the subscriber run `row`: the subscriber still holds
 * `events.subscribe` and declares the subscription through the run's job, and its link to the event's provider is
 * granted, not paused, from the pinned publisher and allowed by the `apps` kill switch. `revision` is the link's
 * revision now, which the proof must match. `undefined` when the subscription no longer stands.
 * @internal
 */
export const eventSubscription = Effect.fnUntraced(function*(
  tx: Transaction,
  row: Pick<Run, "app" | "job">,
  proof: typeof EventProof.Type
) {
  if (!Schema.is(InstallationId)(row.app)) return undefined

  const [link] = yield* tx.select().from(appLinks).where(and(
    eq(appLinks.id, proof.link),
    eq(appLinks.caller, row.app),
    eq(appLinks.kind, "events")
  ))
  if (!link) return undefined

  const [subscriber] = yield* tx.select().from(installations).where(eq(installations.id, link.caller))
  const declared = subscriber?.release.manifest.uses?.find((use) => use.app === link.provider)?.events?.some((item) =>
    item.topic === link.name && item.version === link.version && item.job === row.job
  )
  if (!declared || !subscriber?.grants.includes("events.subscribe")) return undefined

  const found = yield* Links.current(link.caller, link).pipe(Effect.provideService(CurrentTransaction, tx))
  if (found?.link.mode !== "allow") return undefined

  return { revision: found.link.revision }
})

/**
 * The installation of each app an automation rule pins, by manifest id, while every one of them is active, healthy
 * and still the pinned publisher's pinned release with the pinned grants. `undefined` once any pin no longer holds. Locks the installations
 * for share.
 * @internal
 */
export const rulePins = Effect.fnUntraced(function*(tx: Transaction, pins: Readonly<Record<string, RulePin>>) {
  const slugs = Object.keys(pins)
  const rows = slugs.length
    ? yield* tx.select().from(installations).where(inArray(installations.slug, slugs)).orderBy(installations.id)
      .for("share")
    : []
  const found = new Map<string, InstallationId>()

  for (const row of rows) {
    const pin = pins[row.slug]
    if (
      !pin || !row.credential || row.restoring || row.status !== "active" || !row.healthy ||
      row.publisher !== pin.publisher || row.digest !== pin.digest ||
      [...row.grants].sort().join("\n") !== pin.grants.join("\n")
    ) return undefined

    found.set(row.slug, row.id)
  }

  return found.size === slugs.length ? found : undefined
})

// An agent's provider run stands only while the agent run that proposed it is live under the owner's current
// emergency-stop epoch and its definition is still enabled. `@envoyos/agents` builds on this package, so its tables
// are read by name here.
const agentRunStands = Effect.fnUntraced(function*(tx: Transaction, run: string) {
  const { rows } = yield* tx.execute<{ id: string }>(sql`
    select r.id from agents.runs r
    join agents.controls c on c.owner = r.owner
    join agents.definitions d on d.id = r.agent and d.revision = r.revision
    where r.id = ${run} and r.status in ('queued', 'waiting_children', 'running', 'waiting_approval')
      and r.epoch = c.epoch and not c.paused and not (r.app = any(c.paused_apps)) and d.active
    for share of r`)

  return rows.length === 1
})

// A provider run another app's run called stops with its caller: once the calling run is cancelled or ended other than
// by completing, the call no longer stands.
const stopped: ReadonlyArray<Run["status"]> = ["cancelling", "cancelled", "failed", "timed_out"]

const callerLive = Effect.fnUntraced(function*(tx: Transaction, parent: Run["parent"]) {
  if (parent === null) return true

  const [caller] = yield* tx.select({ status: runs.status }).from(runs).where(eq(runs.id, parent))

  return !!caller && !stopped.includes(caller.status)
})

/**
 * Whether the run's owner, installation generation and checkpoint proof still permit the handoff. A schedule,
 * Telegram link, automation step or tool grant that changed since submission refuses it, and so does a Home run whose
 * operation the current release no longer provides to Home, and another app's or an agent's call whose grant no longer
 * stands, whose caller stopped, or that waits for an approval of this exact input. A Home intent stands only for the
 * one run the owner's pick submitted, through an operation the handler still provides to Home. An event delivery
 * stands only while its subscription stands at the revision it was delivered under. A checkpoint that holds no known
 * proof refuses.
 * @internal
 */
export const permitted = Effect.fnUntraced(function*<E>(tx: Transaction, handoff: Handoff<E>, row: Run) {
  const { app, now, installation, allowed, currentLink } = handoff

  const actor = yield* ownerOf(tx, row.principal)
  if (
    !actor || row.installationRevision !== installation.revision ||
    row.restoreGeneration !== installation.restoreGeneration
  ) return false

  if (row.checkpoint === null) return true

  const proof = proofOf(row.checkpoint)
  if (!proof) return false

  const { provides } = installation.release.manifest
  const approved = Effect.fnUntraced(function*() {
    return !(yield* asksOwner(tx, provides, proof)) || (yield* released(tx, row))
  })

  switch (proof._tag) {
    case "HomeProof": {
      const { operation, version } = proof

      return provides?.some((item) =>
        item.name === operation && item.version === version && item.job === row.job && item.audiences.includes("home")
      ) ?? false
    }

    case "AppCallProof": {
      if (!(yield* appCallStands(tx, row, proof)) || !(yield* callerLive(tx, row.parent))) return false

      return yield* approved()
    }

    case "AgentProof": {
      const offered = provides?.some((item) =>
        item.name === proof.operation.name && item.version === proof.operation.version && item.job === row.job &&
        item.audiences.includes("agents")
      )
      if (!offered || !(yield* appCallStands(tx, row, proof)) || !(yield* agentRunStands(tx, proof.run))) return false

      return yield* approved()
    }

    case "IntentProof": {
      const [intent] = yield* tx.select().from(intents).where(eq(intents.id, proof.intent))
      const operation = installation.release.manifest.handles?.find((item) => item.id === intent?.handlerId)
        ?.operation

      return !!operation && intent?.state === "dispatched" && intent.run === row.id && intent.handler === row.app &&
        intent.owner === actor &&
        (provides?.some((item) =>
          item.name === operation.name && item.version === operation.version && item.job === row.job &&
          item.audiences.includes("home")
        ) ?? false)
    }

    case "EventProof":
      return (yield* eventSubscription(tx, row, proof))?.revision === proof.linkRevision

    case "ScheduleProof": {
      const [current] = yield* tx.select({ id: schedules.id }).from(schedules).where(and(
        eq(schedules.id, proof.schedule),
        eq(schedules.app, app),
        eq(schedules.owner, actor),
        eq(schedules.revision, proof.revision),
        eq(schedules.installationRevision, installation.revision),
        eq(schedules.paused, false),
        eq(schedules.deleted, false)
      ))

      return !!current
    }

    case "TelegramProof": {
      if (!currentLink || !installation.grants.includes("telegram.commands")) return false

      const link = yield* currentLink(tx, actor)

      return link?.link === proof.link
    }

    case "AutomationProof": {
      const [item] = yield* tx.select({ run: automations, rule: rules }).from(automations).innerJoin(
        rules,
        eq(rules.id, automations.rule)
      )
        .where(eq(automations.id, proof.automation)).for("share")
      if (!item) return false

      const { run, rule } = item
      const step = rule.definition.steps[run.step]
      if (
        rule.owner !== row.principal || rule.paused || rule.revision !== run.revision ||
        run.step !== proof.step ||
        !["waiting", "running"].includes(run.state) || run.approvedUntil !== null && run.approvedUntil <= now ||
        step?._tag !== "operation" || step.operation !== proof.operation.name ||
        step.version !== proof.operation.version ||
        !provides?.some((item) =>
          item.name === step.operation && item.version === step.version && item.job === row.job &&
          item.audiences.includes("automations")
        )
      ) return false

      if ((yield* rulePins(tx, rule.pins))?.get(step.app) !== app) return false

      return yield* approved()
    }

    case "ToolProof": {
      if (!installation.grants.includes("mcp.tools") || !(yield* approved())) return false

      return yield* allowed(tx, app, actor, proof)
    }
  }
})
