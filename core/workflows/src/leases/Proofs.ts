/**
 * Checks that the proof a run was submitted under still holds before a worker receives or continues it.
 * @stability unstable
 * @since 0.0.1
 */
import { installations } from "@envoyos/applications/Schema"
import type { Transaction } from "@envoyos/database/Database"
import { executions, rules } from "@envoyos/events/Schema"
import { ownerOf } from "@envoyos/identity/passkeys/Owner"
import { InstallationId, type OwnerId } from "@envoyos/sdk/Identifiers"
import { and, eq } from "drizzle-orm"
import { Effect, Schema } from "effect"

import { released } from "../Approvals.ts"
import { AutomationProof, HomeProof, ScheduleProof, TelegramProof, ToolProof } from "../Installed.ts"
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
 * Whether the run's owner, installation generation and checkpoint proof still permit the handoff. A schedule,
 * Telegram link, automation step or tool grant that changed since submission refuses it, and so does a Home run whose
 * operation the current release no longer provides to Home. Tagged proofs are tested before the untagged ones, since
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
      step?._tag !== "job" || step.app !== app || step.job !== row.job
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
