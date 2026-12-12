// The mock API's models: their status and spend from the world (`world/spend.ts`), under the person's caps and the
// server's $150 month, with the panel's switches for a spent budget and no key.
import { TideApi } from "@envoyos/tide-domain/Api"
import { ModelsStatus } from "@envoyos/tide-domain/api/ModelsApi"
import { checkSpend, ModelJob } from "@envoyos/tide-domain/models/Jobs"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import { SERVER_MONTH_USD, spentOf } from "../world/spend.ts"
import { Preview } from "./Preview.ts"

const MICROS = 1_000_000
const DAY = 86_400_000

export const AiGroupLive = HttpApiBuilder.group(
  TideApi,
  "models",
  Effect.fn(function*(handlers) {
    const preview = yield* Preview

    return handlers.handleAll({
      status: () =>
        Effect.sync(() => {
          const { settings: switches, world } = preview
          const { models, spend } = world.settings
          const dayCap = spend.dayUsd * MICROS
          const monthCap = Math.min(spend.monthUsd, SERVER_MONTH_USD) * MICROS
          const spent = spentOf(world.spend, Date.now())
          // A spent budget is today's cap reached, on top of what the month already holds.
          const day = switches.outOfBudget ? Math.max(dayCap, spent.day) : spent.day
          const month = spent.month + (day - spent.day)
          const on = !switches.modelsOff && models.on
          return new ModelsStatus({
            on,
            keyPresent: !switches.modelsOff,
            draftModel: "claude-sonnet-5-5",
            smallModel: "claude-haiku-5-5",
            day: { spentMicros: day, capMicros: dayCap },
            month: { spentMicros: month, capMicros: monthCap, serverCapMicros: SERVER_MONTH_USD * MICROS },
            jobs: ModelJob.literals.map((job) => {
              const jobOn = on && !models.off.includes(job)
              return {
                job,
                on: !models.off.includes(job),
                check: checkSpend({
                  job,
                  on: jobOn,
                  day: { spent: day, cap: dayCap },
                  month: { spent: month, cap: monthCap }
                })
              }
            })
          })
        }),
      spend: ({ query }) =>
        Effect.sync(() => {
          const from = new Date(Date.now() - ((query.days ?? 30) - 1) * DAY).toISOString().slice(0, 10)
          return preview.world.spend.filter((row) => row.day >= from)
        })
    })
  })
)
