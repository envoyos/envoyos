/**
 * Setup transitions of a preview world: staging, skipping, the apply with its restart, AI, the Telegram link and an
 * app install.
 * @stability unstable
 * @since 0.0.1
 */
import * as Store from "@envoyos/preview/Store"
import type { SetupStep, StagedStep, StepState } from "@envoyos/protocol/Setup"
import { Conflict, Invalid } from "@envoyos/sdk/Errors"
import { Result } from "effect"

import { resultsOf, type Setup, setupIn, type SetupWorld, type Situation, summaries, withResults } from "./World.ts"

type Step = typeof SetupStep.Type
type Staged = typeof StagedStep.Type

// Reads an apply and an install take. The middle read of an apply fails, as it does while the server restarts.
const applyReads = 3
const installReads = 3

/**
 * How a finished step changes the rest of an app's world. `synced` runs after an apply or a jump to a situation, with
 * the new setup slice in place. `installed` adds the app the owner installed.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface SetupEffects<World> {
  readonly synced?: ((world: World) => World) | undefined
  readonly installed?: ((world: World, slug: string) => World) | undefined
}

const withStep = ({ state, ...setup }: Setup, next: typeof StepState.Type): Setup => ({
  ...setup,
  state: { ...state, steps: state.steps.map((item) => item.step === next.step ? next : item) }
})

const finished = (setup: Setup): Setup => {
  const { failing, saving, state } = setup
  const staged = state.steps.flatMap(({ step, status }) =>
    status === "staged" && step !== "ai" && step !== "app" && (!saving || saving.includes(step)) ? [step] : []
  )
  const saved = staged.filter((step) => !failing.includes(step))
  const results = resultsOf(staged, failing)

  return {
    ...setup,
    failing: failing.filter((step) => !staged.includes(step)),
    applying: null,
    saving: null,
    state: {
      ...state,
      steps: withResults(state.steps, results),
      telegram: saved.includes("telegram")
        ? { ...state.telegram, configured: true, username: summaries.telegram.slice(1) }
        : state.telegram,
      apply: state.apply && {
        ...state.apply,
        phase: saved.length ? "complete" : "failed",
        message: "Saved " + saved.length + " of " + staged.length + (staged.length === 1 ? " setting." : " settings."),
        results
      }
    }
  }
}

/**
 * The setup actions over `World`, for the app's store and the setup handlers.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const makeSetupActions = <World extends SetupWorld>(effects: SetupEffects<World> = {}) => {
  type Outcome = Result.Result<Store.Change<World>, Conflict | Invalid>

  const synced = effects.synced ?? ((world: World) => world)
  const changed = (world: World, setup: Setup, name: string) =>
    Store.change<World>({ ...world, setup }, { resource: "settings", id: "setup", name })
  // Progress that a poll brings about. No screen refetches for this kind, or each poll would start the next one.
  const progressed = (world: World, setup: Setup, name: string) =>
    Store.change<World>({ ...world, setup }, { resource: "report", id: "setup", name })

  return {
    /** Keep tested values for `step` until the apply. `fails` makes the next apply fail it. */
    stageStep: Store.defineAction("setup.stage", (world: World, step: Staged, summary: string, fails: boolean) => {
      const failing = world.setup.failing.filter((item) => item !== step)

      return changed(
        world,
        withStep(
          { ...world.setup, failing: fails ? [...failing, step] : failing },
          { step, status: "staged", summary }
        ),
        "setup.staged"
      )
    }),

    /** Skip `step`, or take the skip back. A finished step stays done. */
    skipStep: Store.defineAction("setup.skip", (world: World, step: Step, skipped: boolean) => {
      const current = world.setup.state.steps.find((item) => item.step === step)
      if (current?.status === "done" || (!skipped && current?.status === "staged")) {
        return changed(world, world.setup, "setup.skipped")
      }

      return changed(
        world,
        withStep(world.setup, { step, status: skipped ? "skipped" : "notStarted" }),
        "setup.skipped"
      )
    }),

    /** Keep Home on the setup, or leave it. */
    openSetup: Store.defineAction(
      "setup.open",
      (world: World, open: boolean) =>
        changed(world, { ...world.setup, state: { ...world.setup.state, open } }, "setup.opened")
    ),

    /** Put away Console's reminder, or bring it back. */
    dismissSetup: Store.defineAction(
      "setup.dismiss",
      (world: World, dismissed: boolean) =>
        changed(world, { ...world.setup, state: { ...world.setup.state, dismissed } }, "setup.dismissed")
    ),

    /** Start saving the staged steps, or only `steps` of them. The apply finishes a few reads later. */
    startApply: Store.defineAction(
      "setup.apply",
      (world: World, id: string, steps: ReadonlyArray<Staged> | null): Outcome => {
        const { state } = world.setup
        const asked = (step: Step) => !steps || steps.some((item) => item === step)
        if (state.apply?.phase === "running") return Result.fail(new Conflict())
        if (!state.steps.some((item) => item.status === "staged" && asked(item.step))) {
          return Result.fail(new Invalid({ field: "steps", detail: "Nothing waits to be saved. Set up a step first." }))
        }

        const apply = { id, at: world.now, phase: "running" as const, message: "Testing the settings", results: [] }

        return changed(world, {
          ...world.setup,
          applying: applyReads,
          saving: steps,
          state: { ...state, apply }
        }, "setup.applying")
      }
    ),

    /** Bring the running apply one read closer to its end, where failing steps stay staged and the others are done. */
    advanceApply: Store.defineAction("setup.advanceApply", (world: World): Outcome => {
      const { applying, state } = world.setup
      if (state.apply?.phase !== "running" || applying === null) return Result.fail(new Conflict())
      if (applying <= 1) {
        const setup = finished(world.setup)

        return progressed(synced({ ...world, setup }), setup, "setup.applied")
      }

      return progressed(world, {
        ...world.setup,
        applying: applying - 1,
        state: { ...state, apply: { ...state.apply, message: "Restarting the server" } }
      }, "setup.applying")
    }),

    /** Save the default models of an AI quick start. */
    setUpModels: Store.defineAction(
      "setup.ai",
      (world: World, models: string) =>
        changed(world, withStep(world.setup, { step: "ai", status: "done", summary: models }), "setup.models")
    ),

    /** Open a Telegram link. The owner seems to press Start two reads later. */
    openTelegramLink: Store.defineAction("setup.telegramLink", (world: World): Outcome => {
      const { configured, linked } = world.setup.state.telegram
      if (linked) return Result.fail(new Conflict())
      if (!configured) {
        return Result.fail(
          new Invalid({ detail: "No Telegram bot is running yet. Save the bot token and apply it first." })
        )
      }

      return changed(world, { ...world.setup, linking: 2 }, "setup.telegramLink")
    }),

    /** Bring an open Telegram link one read closer to linked. */
    awaitTelegram: Store.defineAction("setup.awaitTelegram", (world: World) => {
      const { linking, state } = world.setup
      if (linking === null) return progressed(world, world.setup, "setup.telegram")
      if (linking > 1) return progressed(world, { ...world.setup, linking: linking - 1 }, "setup.telegram")

      return progressed(world, {
        ...world.setup,
        linking: null,
        state: { ...state, telegram: { ...state.telegram, linked: true } }
      }, "setup.telegram")
    }),

    /** Start installing the catalog app `slug`. */
    startInstall: Store.defineAction("setup.install", (world: World, id: string, slug: string): Outcome => {
      const { host } = world.setup.state
      if (host !== "online" || world.setup.installing > 0) return Result.fail(new Conflict())

      return changed(world, {
        ...world.setup,
        install: { id, slug, failed: false },
        installing: installReads
      }, "setup.installing")
    }),

    /** Bring the running install one read closer to its end. */
    advanceInstall: Store.defineAction("setup.advanceInstall", (world: World): Outcome => {
      const { install, installing, refuses } = world.setup
      if (!install || installing === 0) return Result.fail(new Conflict())
      if (installing > 1) return progressed(world, { ...world.setup, installing: installing - 1 }, "setup.installing")

      const setup = { ...world.setup, installing: 0, refuses: false, install: { ...install, failed: refuses } }

      return refuses || !effects.installed
        ? progressed(world, setup, "setup.installed")
        : progressed(effects.installed({ ...world, setup }, install.slug), setup, "setup.installed")
    }),

    /** Make the next app install fail, or work again. */
    refuseInstall: Store.defineAction(
      "setup.refuseInstall",
      (world: World, refuses: boolean) => changed(world, { ...world.setup, refuses }, "setup.refusing")
    ),

    /** Jump to one of the `situations`, with the setup open. */
    showSituation: Store.defineAction("setup.situation", (world: World, situation: Situation) => {
      const next = setupIn(situation, world.now)
      const setup = { ...next, state: { ...next.state, open: true } }

      // Without an event every screen refetches.
      return Store.change<World>(synced({ ...world, setup }))
    })
  }
}

/**
 * The setup actions of a preview world.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type SetupActions<World extends SetupWorld> = ReturnType<typeof makeSetupActions<World>>
