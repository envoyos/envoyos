/**
 * First-run setup transitions: staging, skipping, the apply with its restart, AI and the Telegram link.
 * @stability unstable
 * @since 0.0.1
 */
import * as Store from "@envoyos/preview/Store"
import { providerLabels } from "@envoyos/protocol/HostProviders"
import { type SetupStep, type StagedStep, stepProviders, type StepState } from "@envoyos/protocol/Setup"
import { Conflict, Invalid } from "@envoyos/sdk/Errors"
import { Result } from "effect"

import { type Setup, untouched } from "../world/setup.ts"
import type { World } from "../world/World.ts"

type Step = typeof SetupStep.Type
type Staged = typeof StagedStep.Type

type Outcome = Result.Result<Store.Change<World>, Conflict | Invalid>

const botName = "preview_home_bot"

const changed = (world: World, setup: Setup, name: string) =>
  Store.change({ ...world, setup }, { resource: "setup", id: "setup", name })

const withStep = ({ state, ...setup }: Setup, next: typeof StepState.Type): Setup => ({
  ...setup,
  state: { ...state, steps: state.steps.map((item) => item.step === next.step ? next : item) }
})

/**
 * Keep tested values for `step` until the apply. `fails` makes the next apply fail it.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const stageStep = Store.defineAction(
  "setup.stage",
  (world: World, step: Staged, summary: string, fails: boolean) => {
    const failing = world.setup.failing.filter((item) => item !== step)

    return changed(
      world,
      withStep({ ...world.setup, failing: fails ? [...failing, step] : failing }, { step, status: "staged", summary }),
      "setup.staged"
    )
  }
)

/**
 * Skip `step`, or take the skip back. A finished step stays done.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const skipStep = Store.defineAction("setup.skip", (world: World, step: Step, skipped: boolean) => {
  const current = world.setup.state.steps.find((item) => item.step === step)
  if (current?.status === "done" || (!skipped && current?.status === "staged")) {
    return changed(world, world.setup, "setup.skipped")
  }

  return changed(world, withStep(world.setup, { step, status: skipped ? "skipped" : "notStarted" }), "setup.skipped")
})

/**
 * Close the setup, or open it again.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const dismissSetup = Store.defineAction(
  "setup.dismiss",
  (world: World, dismissed: boolean) =>
    changed(world, { ...world.setup, state: { ...world.setup.state, dismissed } }, "setup.dismissed")
)

/**
 * Start saving the staged steps. The apply stays `running` until {@link finishApply}.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const startApply = Store.defineAction("setup.apply", (world: World, id: string): Outcome => {
  const { state } = world.setup
  if (state.apply?.phase === "running") return Result.fail(new Conflict())
  if (!state.steps.some((item) => item.status === "staged")) {
    return Result.fail(
      new Invalid({ field: "steps", detail: "Nothing waits to be saved. Set up a step first." })
    )
  }

  const apply = { id, at: world.now, phase: "running" as const, message: "Testing the settings", results: [] }

  return changed(world, { ...world.setup, state: { ...state, apply } }, "setup.applying")
})

/**
 * Finish the running apply: steps marked as failing stay staged, the others are done.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const finishApply = Store.defineAction("setup.finishApply", (world: World) => {
  const { failing, state } = world.setup
  if (state.apply?.phase !== "running") return Result.fail(new Conflict())

  const staged = state.steps.flatMap(({ step, status }) =>
    status === "staged" && step !== "ai" && step !== "app" ? [step] : []
  )
  const saved = staged.filter((step) => !failing.includes(step))
  const results = staged.map((step) => {
    const provider = stepProviders[step]
    const label = providerLabels[provider]

    return saved.includes(step)
      ? { provider, status: "applied" as const, message: label + " is saved." }
      : {
        provider,
        status: "failed" as const,
        reason: "Rejected" as const,
        message: label + " refused the credentials. Check them and apply again."
      }
  })

  return changed(world, {
    ...world.setup,
    failing: [],
    state: {
      ...state,
      steps: state.steps.map((item) => saved.some((step) => step === item.step) ? { ...item, status: "done" } : item),
      telegram: saved.includes("telegram")
        ? { ...state.telegram, configured: true, username: botName }
        : state.telegram,
      apply: {
        ...state.apply,
        phase: saved.length ? "complete" : "failed",
        message: "Saved " + saved.length + " of " + staged.length + (staged.length === 1 ? " setting." : " settings."),
        results
      }
    }
  }, "setup.applied")
})

/**
 * Save the default models of an AI quick start.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const setUpModels = Store.defineAction(
  "setup.ai",
  (world: World, models: string) =>
    changed(world, withStep(world.setup, { step: "ai", status: "done", summary: models }), "setup.models")
)

/**
 * Open a Telegram link. The owner seems to press Start two reads later.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const openTelegramLink = Store.defineAction("setup.telegramLink", (world: World): Outcome => {
  const { configured, linked } = world.setup.state.telegram
  if (linked) return Result.fail(new Conflict())
  if (!configured) {
    return Result.fail(
      new Invalid({ detail: "No Telegram bot is running yet. Save the bot token and apply it first." })
    )
  }

  return changed(world, { ...world.setup, linking: 2 }, "setup.telegramLink")
})

/**
 * Bring an open Telegram link one read closer to linked.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const awaitTelegram = Store.defineAction("setup.awaitTelegram", (world: World) => {
  const { linking, state } = world.setup
  if (linking === null) return changed(world, world.setup, "setup.telegram")
  if (linking > 1) return changed(world, { ...world.setup, linking: linking - 1 }, "setup.telegram")

  return changed(world, {
    ...world.setup,
    linking: null,
    state: { ...state, telegram: { ...state.telegram, linked: true } }
  }, "setup.telegram")
})

/**
 * Start the setup over, as on a new workspace.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const restartSetup = Store.defineAction(
  "setup.restart",
  (world: World) => changed(world, untouched, "setup.restarted")
)

/**
 * Every setup action.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const setupActions = [
  stageStep,
  skipStep,
  dismissSetup,
  startApply,
  finishApply,
  setUpModels,
  openTelegramLink,
  awaitTelegram,
  restartSetup
]
