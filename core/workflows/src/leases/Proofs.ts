/**
 * Checks that the proof a run was submitted under still holds before a worker receives or continues it.
 * @stability unstable
 * @since 0.0.1
 */
import * as Links from "@envoyos/applications/Links"
import { appLinks, installations, intents } from "@envoyos/applications/Schema"
import { CurrentTransaction, type Transaction } from "@envoyos/database/Database"
import { executions, rules } from "@envoyos/events/Schema"
import { ownerOf } from "@envoyos/identity/passkeys/Owner"
import { InstallationId, type OwnerId } from "@envoyos/sdk/Identifiers"
import { and, eq } from "drizzle-orm"
import { Effect, Schema } from "effect"

import { released } from "../Approvals.ts"
import {
  AgentProof,
  AppCallProof,
  asksOwner,
  AutomationProof,
  HomeProof,
  IntentProof,
  ScheduleProof,
  TelegramProof,
  ToolProof
} from "../Installed.ts"
import { schedules } from "../scheduling/Schema.ts"
import type { Run } from "../Schema.ts"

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
  if (!link || link.name + "@" + link.version !== proof.operation) return false

  const found = yield* Links.current(proof.caller, link).pipe(Effect.provideService(CurrentTransaction, tx))

  return found?.link.revision === proof.linkRevision && found.provider.id === row.app &&
    found.operation?.job === row.job
})

/**
 * Whether the run's owner, installation generation and checkpoint proof still permit the handoff. A schedule,
 * Telegram link, automation step or tool grant that changed since submission refuses it, and so does a Home run whose
 * operation the current release no longer provides to Home, and another app's call whose grant no longer stands or
 * that waits for an approval of this exact input. A Home intent stands only for the one run the owner's pick submitted,
 * through an operation the handler still provides to Home. Tagged proofs are tested before the untagged ones, since
 * `TelegramProof` matches any checkpoint with a UUID `link`.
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
  if (Schema.is(HomeProof)(row.checkpoint)) {
    const { operation, version } = row.checkpoint

    return installation.release.manifest.provides?.some((item) =>
      item.name === operation && item.version === version && item.job === row.job && item.audiences.includes("home")
    ) ?? false
  }

  if (Schema.is(AppCallProof)(row.checkpoint)) {
    if (!(yield* appCallStands(tx, row, row.checkpoint))) return false

    return !(yield* asksOwner(tx, installation.release.manifest.provides, row.checkpoint)) ||
      (yield* released(tx, row))
  }

  if (Schema.is(AgentProof)(row.checkpoint)) {
    const proof = row.checkpoint
    const offered = installation.release.manifest.provides?.some((item) =>
      item.name + "@" + item.version === proof.operation && item.job === row.job && item.audiences.includes("agents")
    )
    if (!offered || !(yield* appCallStands(tx, row, proof))) return false

    return !(yield* asksOwner(tx, installation.release.manifest.provides, proof)) || (yield* released(tx, row))
  }

  if (Schema.is(IntentProof)(row.checkpoint)) {
    const [intent] = yield* tx.select().from(intents).where(eq(intents.id, row.checkpoint.intent))
    const { handles, provides } = installation.release.manifest
    const operation = handles?.find((item) => item.id === intent?.handlerId)?.operation

    return !!operation && intent?.state === "dispatched" && intent.run === row.id && intent.handler === row.app &&
      intent.owner === actor &&
      (provides?.some((item) =>
        item.name === operation.name && item.version === operation.version && item.job === row.job &&
        item.audiences.includes("home")
      ) ?? false)
  }

  if (Schema.is(ScheduleProof)(row.checkpoint)) {
    const [current] = yield* tx.select({ id: schedules.id }).from(schedules).where(and(
      eq(schedules.id, row.checkpoint.schedule),
      eq(schedules.app, app),
      eq(schedules.owner, actor),
      eq(schedules.revision, row.checkpoint.revision),
      eq(schedules.installationRevision, installation.revision),
      eq(schedules.paused, false),
      eq(schedules.deleted, false)
    ))

    return !!current
  }

  if (Schema.is(TelegramProof)(row.checkpoint)) {
    if (!currentLink || !installation.grants.includes("telegram.commands")) return false

    const link = yield* currentLink(tx, actor)

    return link?.link === row.checkpoint.link
  }

  if (Schema.is(AutomationProof)(row.checkpoint)) {
    const [item] = yield* tx.select({ run: executions, rule: rules }).from(executions).innerJoin(
      rules,
      eq(rules.id, executions.rule)
    )
      .where(eq(executions.id, row.checkpoint.automation)).for("share")
    if (!item) return false

    const { run, rule } = item
    const step = rule.definition.steps[run.step]
    if (
      rule.owner !== row.principal || rule.paused || rule.revision !== run.revision ||
      run.step !== row.checkpoint.step ||
      !["waiting", "running"].includes(run.state) || run.approvedUntil !== null && run.approvedUntil <= now ||
      step?._tag !== "operation" || step.app !== app ||
      !installation.release.manifest.provides?.some((item) =>
        item.name === step.operation && item.version === step.version && item.job === row.job &&
        item.audiences.includes("automations")
      )
    ) return false

    for (const [id, revision] of Object.entries(rule.pins)) {
      if (!Schema.is(InstallationId)(id)) return false

      const [pin] = yield* tx.select().from(installations).where(eq(installations.id, id)).for("share")
      if (!pin?.healthy || !pin.credential || pin.revision !== revision || pin.status !== "active") return false
    }

    return true
  }

  if (!Schema.is(ToolProof)(row.checkpoint) || !installation.grants.includes("mcp.tools")) return false
  if (row.checkpoint.write && !(yield* released(tx, row))) return false

  return yield* allowed(tx, app, actor, row.checkpoint)
})
