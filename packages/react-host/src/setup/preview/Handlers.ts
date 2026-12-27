/**
 * The setup group served from a preview world. No provider is called: the words in `setupInputs` choose the refusals a
 * reviewer wants to see. An apply finishes a few reads after it starts, and one of those reads fails, as one does while
 * a real server restarts.
 * @stability unstable
 * @since 0.0.1
 */
import * as Store from "@envoyos/preview/Store"
import { defaultMonthlyLimit, type QuickStart } from "@envoyos/protocol/ai/QuickStart"
import {
  axiomPermissions,
  cloudflarePermissions,
  type ConnectAxiom,
  type ConnectCloudflare,
  type InstallApp,
  type SetupApp,
  type SetupState,
  type SkipStep,
  StagedStep,
  type StageProvider,
  stepProviders
} from "@envoyos/protocol/Setup"
import { Invalid, Unavailable } from "@envoyos/sdk/Errors"
import { Effect, Redacted } from "effect"

import type { SetupActions } from "./Actions.ts"
import { setupInputs, type SetupWorld, summaries } from "./World.ts"

const accounts = [{ id: "a".repeat(32), name: "Morgan household" }, { id: "b".repeat(32), name: "Side project" }]
const models: Record<string, readonly [smart: string, fast: string]> = {
  anthropic: ["claude-opus-5-5", "claude-haiku-5-5"],
  openai: ["gpt-6.2-sol", "gpt-6-luna"],
  google: ["gemini-4-hydrogen", "gemini-3.5-flash-lite"],
  openrouter: ["anthropic/claude-opus-5.5", "anthropic/claude-haiku-5.5"],
  cloudflare: ["@cf/qwen/qwen3.8-27b", "@cf/google/gemma-4-26b-a4b-it"]
}
const local = ["sample-large", "sample-small"] as const

const refuse = (field: string, detail: string) => new Invalid({ field, detail })

type Payload<S extends { readonly Type: unknown }> = { readonly payload: S["Type"] }

/**
 * What an app's world answers for the setup's reads.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface SetupReads<World> {
  readonly state: (world: World) => typeof SetupState.Type
  readonly apps: (world: World) => ReadonlyArray<typeof SetupApp.Type>
}

/**
 * The handlers of the setup group, for the app's own preview API.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const setupHandlers = <World extends SetupWorld>(actions: SetupActions<World>, reads: SetupReads<World>) => {
  const state = Effect.map(Store.read<World>(), reads.state)

  return {
    state: Effect.fnUntraced(function*() {
      const world = yield* Store.read<World>()
      const { applying, state: { apply } } = world.setup
      if (apply?.phase !== "running" || applying === null) return reads.state(world)

      // The checks above are the ones the action makes, so it cannot refuse.
      const next = yield* Store.act(actions.advanceApply).pipe(Effect.orDie)
      if (applying === 2) return yield* new Unavailable({ detail: "The server is restarting." })

      return reads.state(next)
    }),
    skip: ({ payload }: Payload<typeof SkipStep>) =>
      Effect.andThen(Store.act(actions.skipStep, payload.step, payload.skipped), state),
    open: ({ payload }: { readonly payload: { readonly open: boolean } }) =>
      Effect.andThen(Store.act(actions.openSetup, payload.open), state),
    dismiss: ({ payload }: { readonly payload: { readonly dismissed: boolean } }) =>
      Effect.andThen(Store.act(actions.dismissSetup, payload.dismissed), state),
    cloudflare: Effect.fnUntraced(function*({ payload }: Payload<typeof ConnectCloudflare>) {
      const token = Redacted.value(payload.token)
      if (token.includes(setupInputs.limited)) {
        return yield* refuse(
          "token",
          "The Cloudflare token needs the permission " + cloudflarePermissions.storage + "."
        )
      }
      if (token.includes(setupInputs.hidden) && !payload.account) {
        return yield* refuse(
          "account",
          "The token does not show its account. Enter the account ID from the Cloudflare dashboard."
        )
      }
      if (token.includes(setupInputs.several) && !payload.account) {
        return { status: "chooseAccount" as const, accounts }
      }

      const buckets = [...new Set(payload.steps ?? (["files", "backups"] as const))].map((step) => ({
        step,
        bucket: payload.buckets?.[step] ?? summaries[step],
        created: true
      }))
      for (const { step, bucket } of buckets) {
        // One failing bucket shows how the setup returns to its step while the other settings are saved.
        const fails = bucket.includes(setupInputs.failing) ||
          (step === "backups" && token.includes(setupInputs.failing))
        yield* Store.act(actions.stageStep, step, bucket, fails)
      }

      return {
        status: "staged" as const,
        account: payload.account ?? accounts[0].id,
        credentials: "separate" as const,
        buckets
      }
    }),
    axiom: Effect.fnUntraced(function*({ payload }: Payload<typeof ConnectAxiom>) {
      const token = Redacted.value(payload.token)
      if (token.includes(setupInputs.limited)) {
        return yield* refuse("token", "The Axiom token needs the permission " + axiomPermissions.datasets + ".")
      }

      const region = payload.region ?? "us-east-1.aws.edge.axiom.co"
      yield* Store.act(actions.stageStep, "axiom", region, token.includes(setupInputs.failing))

      return {
        region,
        datasets: (["logs", "traces", "metrics"] as const).map((signal) => ({
          signal,
          name: payload.datasets?.[signal] ?? "envoyos-" + signal,
          created: true
        }))
      }
    }),
    stage: Effect.fnUntraced(function*({ payload: { fields, provider } }: Payload<typeof StageProvider>) {
      const step = StagedStep.literals.find((item) => stepProviders[item] === provider)
      if (!step) return yield* new Invalid({ field: "provider" })

      const typed = Object.values(fields).join(" ")
      if (typed.includes(setupInputs.limited)) {
        return yield* refuse(
          step === "telegram" ? "token" : "secret",
          step === "telegram"
            ? "Telegram does not accept this token. Copy all of it from BotFather."
            : "The storage service refused these keys. Check them and try again."
        )
      }

      const summary = step === "telegram" ? summaries.telegram : fields.bucket ?? fields.region ?? ""
      yield* Store.act(actions.stageStep, step, summary, typed.includes(setupInputs.failing))

      return yield* state
    }),
    apply: ({ payload: { operation } }: { readonly payload: { readonly operation: string } }) =>
      Effect.as(Store.act(actions.startApply, operation), { id: operation }),
    ai: Effect.fnUntraced(function*({ payload }: Payload<typeof QuickStart>) {
      const { baseUrl, key, provider } = payload
      if (provider !== "ollama" && (!key || Redacted.value(key).includes(setupInputs.limited))) {
        return yield* refuse(
          "key",
          "The provider does not accept this key. Copy all of it and check that it is active."
        )
      }
      if ((provider === "ollama" || provider === "compatible") && !baseUrl) {
        return yield* refuse("baseUrl", "Enter the address of your server.")
      }

      const [suggested, brief] = models[provider] ?? local
      const smart = payload.models?.smart ?? suggested
      const fast = payload.models?.fast ?? brief
      yield* Store.act(actions.setUpModels, smart + ", " + fast)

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
      const next = yield* Store.act(actions.awaitTelegram)

      return next.setup.state.telegram
    }),
    telegramLink: Effect.fnUntraced(function*() {
      const next = yield* Store.act(actions.openTelegramLink)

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
    }),
    apps: Effect.fnUntraced(function*() {
      const world = yield* Store.read<World>()
      if (world.setup.installing === 0) return reads.apps(world)

      // The check above is the one the action makes, so it cannot refuse.
      return reads.apps(yield* Store.act(actions.advanceInstall).pipe(Effect.orDie))
    }),
    install: Effect.fnUntraced(function*({ payload: { slug } }: Payload<typeof InstallApp>) {
      const id = crypto.randomUUID()
      yield* Store.act(actions.startInstall, id, slug)

      return { id }
    })
  }
}

const installSteps = ["Checking the installation", "Downloading the app", "Activating the app"]

/**
 * The progress the host reports for `slug`, or `null` when no install of it ran.
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const installOf = (
  { install, installing }: SetupWorld["setup"],
  slug: string
): (typeof SetupApp.Type)["install"] => {
  if (install?.slug !== slug) return null
  if (installing > 0) {
    return { id: install.id, phase: "running", message: installSteps[installSteps.length - installing] ?? "" }
  }

  return install.failed
    ? { id: install.id, phase: "failed", message: "The app did not start. Try again." }
    : { id: install.id, phase: "complete", message: "Completed" }
}
