/**
 * The first-run setup endpoints. Provider calls run before the transaction that stages their result.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { setup as group } from "@envoyos/api/Setup"
import type { ProviderChange } from "@envoyos/protocol/HostProviders"
import { StagedStep, stepProviders } from "@envoyos/protocol/Setup"
import { Invalid } from "@envoyos/sdk/Errors"
import { Effect } from "effect"
import { HttpApi, HttpApiBuilder } from "effect/http-api"

import type { ServerConfig } from "../../config/ServerConfig.ts"
import { currentOwner, transact } from "../../platform/http/Request.ts"
import { catalogPrices } from "../ai/Catalog.ts"
import { quickStart } from "../ai/QuickStart.ts"
import { ownerPrincipal } from "../integrations/Principal.ts"
import { readHostStatus } from "../system/Agent.ts"
import { applyStaged } from "./Apply.ts"
import { installApp, readApps } from "./Apps.ts"
import { prepareAxiom } from "./Axiom.ts"
import { prepareBuckets } from "./Cloudflare.ts"
import * as Failure from "./Failure.ts"
import { testProvider } from "./ProviderTest.ts"
import { editRecord, openStaged, readRecord, stage } from "./Record.ts"
import { readState, readTelegram } from "./State.ts"
import { linkChat, sendTest } from "./Telegram.ts"

type Change = typeof ProviderChange.Type

// The input a refused test points at.
const checkedFields = { files: "secret", backups: "secret", telegram: "token", axiom: "ingest" } as const

// The apply refuses one bucket for both purposes too. Asking here saves the owner a restart.
const separateBuckets = Effect.fnUntraced(function*(step: "files" | "backups", { fields }: Change) {
  const { staged } = yield* readRecord
  const others = yield* openStaged(staged.filter((item) => item.step === (step === "files" ? "backups" : "files")))
  const same = others.some((other) => other.fields.bucket === fields.bucket && other.fields.account === fields.account)

  if (same) return yield* new Invalid({ field: "bucket", detail: "Files and backups need two different buckets." })
})

const summaryOf = (step: typeof StagedStep.Type, change: Change, tested: Readonly<Record<string, string>>) => {
  switch (step) {
    case "files":
    case "backups":
      return change.fields.bucket ?? ""
    case "telegram":
      return "@" + tested.TELEGRAM_BOT_USERNAME
    case "axiom":
      return change.fields.region ?? ""
  }
}

/**
 * The setup routes and their handlers.
 *
 * @internal
 */
export const setupRoutes = (config: ServerConfig) => {
  const apps = config.apps.map((app) => app.id)
  const state = transact(apps, readState)

  const layer = HttpApiBuilder.group(
    HttpApi.make("workspace").add(group),
    "setup",
    (handlers) => Effect.gen(function*() {
      const prices = yield* Effect.cachedWithTTL(
        catalogPrices,
        (exit) => exit._tag === "Success" ? "6 hours" : "30 seconds"
      )

      return handlers.handleAll({
        state: () => state.pipe(Failure.setup),
        skip: ({ payload: { step, skipped } }) =>
          transact(
            apps,
            editRecord((record) =>
              Effect.succeed({
                ...record,
                skipped: [...record.skipped.filter((item) => item !== step), ...skipped ? [step] : []],
                staged: skipped ? record.staged.filter((item) => item.step !== step) : record.staged
              })
            )
          ).pipe(Effect.andThen(state), Failure.setup),
        open: ({ payload: { open } }) =>
          transact(apps, editRecord((record) => Effect.succeed({ ...record, open }))).pipe(
            Effect.andThen(state),
            Failure.setup
          ),
        dismiss: ({ payload: { dismissed } }) =>
          transact(apps, editRecord((record) => Effect.succeed({ ...record, dismissed }))).pipe(
            Effect.andThen(state),
            Failure.setup
          ),
        cloudflare: Effect.fnUntraced(function*({ payload }) {
          const status = yield* readHostStatus
          const result = yield* prepareBuckets(payload, config, status?.providers)
          if ("choose" in result) return result.choose

          const { account, credentials, prepared } = result
          yield* transact(
            apps,
            Effect.forEach(
              prepared,
              ({ step, bucket, fields }) => stage(step, { provider: stepProviders[step], fields }, bucket)
            )
          )

          return {
            status: "staged" as const,
            account,
            credentials,
            buckets: prepared.map(({ step, bucket, created }) => ({ step, bucket, created }))
          }
        }, Failure.setup),
        axiom: Effect.fnUntraced(function*({ payload }) {
          const { fields, result } = yield* prepareAxiom(payload)
          yield* transact(apps, stage("axiom", { provider: "axiom", fields }, result.region))

          return result
        }, Failure.setup),
        stage: Effect.fnUntraced(function*({ payload }) {
          const step = StagedStep.literals.find((item) => stepProviders[item] === payload.provider)
          if (!step) return yield* new Invalid({ field: "provider" })

          const { fields } = yield* testProvider(payload).pipe(
            Effect.mapError(Failure.refused(step, checkedFields[step]))
          )

          yield* transact(
            apps,
            Effect.gen(function*() {
              if (step === "files" || step === "backups") yield* separateBuckets(step, payload)

              yield* stage(step, payload, summaryOf(step, payload, fields))
            })
          )

          return yield* state
        }, Failure.setup),
        apply: ({ payload }) => transact(apps, applyStaged(payload)).pipe(Failure.setup),
        ai: ({ payload }) =>
          ownerPrincipal(apps).pipe(
            Effect.flatMap((owner) => quickStart(apps, owner, payload, prices)),
            Failure.intelligence
          ),
        telegram: () => currentOwner.pipe(Effect.flatMap(({ id }) => readTelegram(id)), Failure.setup),
        telegramLink: () => currentOwner.pipe(Effect.flatMap(({ id }) => linkChat(id)), Failure.setup),
        telegramTest: () => currentOwner.pipe(Effect.flatMap(({ id }) => sendTest(id)), Failure.setup),
        apps: () => transact(apps, readApps).pipe(Failure.setup),
        install: ({ payload }) => transact(apps, installApp(payload)).pipe(Failure.setup)
      })
    })
  )

  return { group, layer }
}
