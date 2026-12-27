/**
 * The first-run setup group, served from the world. No provider is called: the words in `setupInputs` choose the
 * refusals a reviewer wants to see. An apply finishes on the second read after it starts, as a short restart would.
 * @stability unstable
 * @since 0.0.1
 */
import * as Store from "@envoyos/preview/Store"
import { defaultMonthlyLimit } from "@envoyos/protocol/ai/QuickStart"
import { axiomPermissions, cloudflarePermissions, StagedStep, stepProviders } from "@envoyos/protocol/Setup"
import { Invalid } from "@envoyos/sdk/Errors"
import { Effect, Redacted } from "effect"
import { HttpApiBuilder } from "effect/http-api"

import {
  awaitTelegram,
  dismissSetup,
  finishApply,
  openTelegramLink,
  setUpModels,
  skipStep,
  stageStep,
  startApply
} from "../actions/setup.ts"
import { HomeApi } from "../api.ts"
import { fixtures } from "../fixtures.ts"
import { setupInputs } from "../world/setup.ts"
import type { World } from "../world/World.ts"

const state = Effect.map(Store.read<World>(), fixtures.setup.state)
const accounts = [{ id: "a".repeat(32), name: "Morgan household" }, { id: "b".repeat(32), name: "Side project" }]
const models: Record<string, readonly [smart: string, fast: string]> = {
  anthropic: ["claude-opus-5-5", "claude-haiku-5-5"],
  openai: ["gpt-6.2-sol", "gpt-6-luna"],
  google: ["gemini-4-hydrogen", "gemini-3.5-flash-lite"],
  openrouter: ["anthropic/claude-opus-5.5", "anthropic/claude-haiku-5.5"],
  cloudflare: ["@cf/qwen/qwen3.8-27b", "@cf/google/gemma-4-26b-a4b-it"]
}
const local = ["sample-large", "sample-small"] as const

const limited = (field: string, detail: string) => Effect.fail(new Invalid({ field, detail }))

/**
 * The setup handlers.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const setupRoutes = HttpApiBuilder.group(HomeApi, "setup", (handlers) =>
  handlers.handleAll({
    state: Effect.fnUntraced(function*() {
      const current = yield* state
      if (current.apply?.phase === "running") yield* Store.act(finishApply).pipe(Effect.orDie)

      return current
    }),
    skip: ({ payload }) => Effect.andThen(Store.act(skipStep, payload.step, payload.skipped), state),
    dismiss: ({ payload }) => Effect.andThen(Store.act(dismissSetup, payload.dismissed), state),
    cloudflare: Effect.fnUntraced(function*({ payload }) {
      const token = Redacted.value(payload.token)
      if (token.includes(setupInputs.limited)) {
        return yield* limited(
          "token",
          "The Cloudflare token needs the permission " + cloudflarePermissions.storage + "."
        )
      }
      if (token.includes(setupInputs.several) && !payload.account) {
        return { status: "chooseAccount" as const, accounts }
      }

      const buckets = [...new Set(payload.steps ?? (["files", "backups"] as const))].map((step) => ({
        step,
        bucket: payload.buckets?.[step] ?? "envoyos-example-com-" + step,
        created: true
      }))
      for (const { step, bucket } of buckets) {
        yield* Store.act(stageStep, step, bucket, (token + bucket).includes(setupInputs.failing))
      }

      return {
        status: "staged" as const,
        account: payload.account ?? accounts[0].id,
        credentials: "separate" as const,
        buckets
      }
    }),
    axiom: Effect.fnUntraced(function*({ payload }) {
      const token = Redacted.value(payload.token)
      if (token.includes(setupInputs.limited)) {
        return yield* limited("token", "The Axiom token needs the permission " + axiomPermissions.datasets + ".")
      }

      const region = payload.region ?? "us-east-1.aws.edge.axiom.co"
      yield* Store.act(stageStep, "axiom", region, token.includes(setupInputs.failing))

      return {
        region,
        datasets: (["logs", "traces", "metrics"] as const).map((signal) => ({
          signal,
          name: payload.datasets?.[signal] ?? "envoyos-" + signal,
          created: true
        }))
      }
    }),
    stage: Effect.fnUntraced(function*({ payload: { fields, provider } }) {
      const step = StagedStep.literals.find((item) => stepProviders[item] === provider)
      if (!step) return yield* new Invalid({ field: "provider" })

      const typed = Object.values(fields).join(" ")
      if (typed.includes(setupInputs.limited)) {
        return yield* limited(
          step === "telegram" ? "token" : "secret",
          "The provider refused these credentials. Check them and try again."
        )
      }

      const summary = step === "telegram" ? "@preview_home_bot" : fields.bucket ?? fields.region ?? ""
      yield* Store.act(stageStep, step, summary, typed.includes(setupInputs.failing))

      return yield* state
    }),
    apply: ({ payload: { operation } }) => Effect.as(Store.act(startApply, operation), { id: operation }),
    ai: Effect.fnUntraced(function*({ payload }) {
      const { provider, key } = payload
      if (provider !== "ollama" && (!key || Redacted.value(key).includes(setupInputs.limited))) {
        return yield* limited(
          "key",
          "The provider does not accept this key. Copy all of it and check that it is active."
        )
      }

      const [suggested, brief] = models[provider] ?? local
      const smart = payload.models?.smart ?? suggested
      const fast = payload.models?.fast ?? brief
      yield* Store.act(setUpModels, smart + ", " + fast)

      const priced = provider !== "compatible"

      return {
        provider,
        models: [
          { tier: "smart" as const, profile: "default-smart", model: smart, priced },
          { tier: "fast" as const, profile: "default-fast", model: fast, priced }
        ],
        monthlyLimit: payload.monthlyLimit ?? defaultMonthlyLimit,
        unserved: []
      }
    }),
    telegram: Effect.fnUntraced(function*() {
      const next = yield* Store.act(awaitTelegram)

      return next.setup.state.telegram
    }),
    telegramLink: Effect.fnUntraced(function*() {
      const next = yield* Store.act(openTelegramLink)

      return {
        url: "https://t.me/" + (next.setup.state.telegram.username ?? "") + "?start=preview",
        expires: next.now + 15 * 60_000
      }
    }),
    telegramTest: Effect.fnUntraced(function*() {
      const { setup } = yield* Store.read<World>()
      if (!setup.state.telegram.linked) {
        return yield* new Invalid({ detail: "No Telegram chat is linked yet. Open the link and press Start." })
      }

      return { sent: true as const }
    })
  }))
