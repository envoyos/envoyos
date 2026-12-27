/**
 * The setup read model: every step's status from the settings that really apply, and the latest apply.
 *
 * @stability unstable
 * @since 0.0.1
 */
import * as Connections from "@envoyos/ai/Connections"
import { currentProfiles } from "@envoyos/ai/Models"
import { listActive, visible } from "@envoyos/applications/Registry"
import { CurrentTransaction } from "@envoyos/database/Database"
import { TelegramConfig } from "@envoyos/notifications/telegram/TelegramConfig"
import * as Links from "@envoyos/notifications/TelegramLinks"
import type { HostProviders } from "@envoyos/protocol/HostProviders"
import { SetupStep, type StagedStep, stepProviders, type StepState } from "@envoyos/protocol/Setup"
import { externalReports } from "@envoyos/recovery/External"
import type { OwnerId } from "@envoyos/sdk/Identifiers"
import { Effect, Option } from "effect"

import { HostDirectories } from "../../config/HostDirectories.ts"
import { defaults } from "../../config/ProviderOverlay.ts"
import { currentOwner } from "../../platform/http/Request.ts"
import { readHostStatus } from "../system/Agent.ts"
import { editRecord, readRecord, spent } from "./Record.ts"

/**
 * The bot this server runs with and whether the owner's chat is linked to it.
 *
 * @internal
 */
export const readTelegram = Effect.fnUntraced(function*(owner: OwnerId) {
  const { token, username } = yield* TelegramConfig
  const configured = token !== undefined && username !== undefined

  return {
    configured,
    username: configured ? username : null,
    linked: configured && (yield* Links.linked(owner)) !== undefined
  }
})

const configuredProviders = Effect.fnUntraced(function*(reported: typeof HostProviders.Type | undefined) {
  const environment = yield* defaults
  const settings = reported ?? environment
  const credentials = settings.credentials ?? environment.credentials

  return (step: typeof StagedStep.Type) => {
    const provider = stepProviders[step]
    const mode = settings[provider]

    return mode === "managed" || (mode === "environment" && credentials[provider]?.configured === true)
  }
})

// Two names say enough on a card.
const listed = (names: ReadonlyArray<string>, noun: string) =>
  names.length > 2 ? names.length + " " + noun : names.join(", ")

/**
 * The setup state in the caller's transaction. A staged value the host has saved since is dropped here, so a finished
 * apply needs no second request.
 *
 * @internal
 */
export const readState = Effect.gen(function*() {
  const tx = yield* CurrentTransaction
  const { id: owner } = yield* currentOwner
  const status = yield* readHostStatus
  const providers = status?.providers

  const stored = yield* readRecord
  const record = stored.staged.some((item) => spent(item, providers))
    ? yield* editRecord((current) =>
      Effect.succeed({ ...current, staged: current.staged.filter((item) => !spent(item, providers)) })
    )
    : stored

  const telegram = yield* readTelegram(owner)
  const configured = yield* configuredProviders(providers)
  const keys = (yield* Connections.list({ owner })).filter((key) => key.enabled)
  // A model on the owner's own server needs no key.
  const models = (yield* currentProfiles(tx, owner)).filter((profile) => profile.enabled)
  const apps = (yield* listActive()).map((row) => visible(row).name)
  // The operator can also send backups away through the deployment environment, which only the backup job reads.
  const remote = (yield* externalReports).external_core_offsite_status === 1

  const done: Record<typeof SetupStep.Type, boolean> = {
    files: configured("files"),
    backups: configured("backups") || remote,
    telegram: configured("telegram"),
    axiom: configured("axiom"),
    ai: keys.length > 0 || models.length > 0,
    app: apps.length > 0
  }
  const summaries: Partial<Record<typeof SetupStep.Type, string | undefined>> = {
    files: providers?.files?.bucket,
    backups: providers?.archive?.bucket,
    telegram: telegram.username ? "@" + telegram.username : undefined,
    ai: keys.length
      ? listed(keys.map((key) => key.name), "providers")
      : listed([...new Set(models.map((profile) => profile.model))], "models"),
    app: listed(apps, "apps")
  }

  const receipt = status?.history.find((item) => item.action === "configuration batch" && item.owner === owner)
  // Why the last save could not keep these values. Values entered since then have not failed yet.
  const failure = (item: typeof record.staged[number]) =>
    receipt && receipt.phase !== "running" && item.at <= receipt.at
      ? receipt.results?.find((result) => result.status === "failed" && result.provider === stepProviders[item.step])
        ?.message
      : undefined

  const steps = SetupStep.literals.map((step): typeof StepState.Type => {
    // New values for a finished step wait for the apply too, so the screen must offer it.
    const waiting = record.staged.find((item) => item.step === step)
    if (waiting) {
      const failed = failure(waiting)

      return { step, status: "staged", summary: waiting.summary, ...failed && { failure: failed } }
    }

    if (done[step]) {
      const summary = summaries[step]

      return { step, status: "done", ...summary && { summary } }
    }

    return { step, status: record.skipped.includes(step) ? "skipped" : "notStarted" }
  })

  const { agent } = yield* HostDirectories

  return {
    open: record.open,
    dismissed: record.dismissed,
    steps,
    telegram,
    host: Option.isNone(agent) ? "absent" as const : !status || status.offline ? "offline" as const : "online" as const,
    apply: receipt
      ? {
        id: receipt.id,
        at: receipt.at,
        phase: receipt.phase,
        message: receipt.message,
        results: receipt.results ?? []
      }
      : null
  }
})
