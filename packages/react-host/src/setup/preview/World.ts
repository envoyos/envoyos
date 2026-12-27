/**
 * The setup slice of a preview world, shared by Home and Console: what each step holds, an apply, an install and a
 * Telegram link in progress, and the situations a reviewer can jump to.
 * @stability unstable
 * @since 0.0.1
 */
import { providerLabels } from "@envoyos/protocol/HostProviders"
import { type SetupState, SetupStep, type StagedStep, stepProviders, type StepState } from "@envoyos/protocol/Setup"

type State = typeof SetupState.Type
type Step = typeof SetupStep.Type
type Staged = typeof StagedStep.Type

/**
 * Sample inputs that make a step answer something other than success. A token or bucket that contains one of these
 * words gets the matching answer.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const setupInputs = {
  /** The provider refuses the token and names the permission it needs. */
  limited: "read-only",
  /** The Cloudflare token sees two accounts. */
  several: "two-accounts",
  /** The Cloudflare token hides its account, so the owner has to name it. */
  hidden: "no-account",
  /** The step passes its first test, and the apply then fails it. */
  failing: "fail-later"
} as const

/**
 * The setup slice.
 *
 * - `failing` lists staged steps the next apply fails.
 * - `applying` counts down the reads until a running apply finishes. An apply that runs without a count never ends.
 * - `saving` names the steps the running apply saves, or is null for all of them.
 * - `linking` counts down the reads until the owner seems to press Start in Telegram, and is null without an open link.
 * - `install` is the latest app install and `installing` the reads it still takes. `refuses` makes the next one fail.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Setup {
  readonly state: State
  readonly failing: ReadonlyArray<Staged>
  readonly applying: number | null
  readonly saving: ReadonlyArray<Staged> | null
  readonly linking: number | null
  readonly install: { readonly id: string; readonly slug: string; readonly failed: boolean } | null
  readonly installing: number
  readonly refuses: boolean
}

/**
 * The part of a preview world the setup needs.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface SetupWorld {
  readonly now: number
  readonly setup: Setup
}

/**
 * What each step shows once it is set up in the preview.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const summaries: Record<Step, string> = {
  files: "envoyos-example-com-files",
  backups: "envoyos-example-com-backups",
  ai: "claude-opus-5-5, claude-haiku-5-5",
  telegram: "@preview_home_bot",
  axiom: "us-east-1.aws.edge.axiom.co",
  app: "Tide"
}

/**
 * The setup of a new workspace: nothing done yet, on a host that answers.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const untouched: Setup = {
  state: {
    open: false,
    dismissed: false,
    steps: SetupStep.literals.map((step) => ({ step, status: "notStarted" })),
    telegram: { configured: false, username: null, linked: false },
    host: "online",
    apply: null
  },
  failing: [],
  applying: null,
  saving: null,
  linking: null,
  install: null,
  installing: 0,
  refuses: false
}

/**
 * A setup whose steps have the given statuses. A step without one was never started, and a finished Telegram step has
 * its bot running.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const setupWith = (
  statuses: Partial<Record<Step, typeof StepState.Type["status"]>>,
  state: Partial<State> = {}
): Setup => ({
  ...untouched,
  state: {
    ...untouched.state,
    steps: SetupStep.literals.map((step) => {
      const status = statuses[step] ?? "notStarted"

      return status === "done" || status === "staged" ? { step, status, summary: summaries[step] } : { step, status }
    }),
    telegram: statuses.telegram === "done"
      ? { configured: true, username: "preview_home_bot", linked: false }
      : untouched.state.telegram,
    ...state
  }
})

/**
 * What the host reports for each step of an apply.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const resultsOf = (steps: ReadonlyArray<Staged>, failing: ReadonlyArray<Staged>) =>
  steps.map((step) => {
    const provider = stepProviders[step]
    const label = providerLabels[provider]

    return failing.includes(step)
      ? {
        provider,
        status: "failed" as const,
        reason: "Rejected" as const,
        message: label + " refused the credentials. Check them and save again."
      }
      : { provider, status: "applied" as const, message: label + " is saved." }
  })

/**
 * The steps after an apply: a saved one is done, and a failed one keeps waiting with the reason.
 * @stability unstable
 * @category combinators
 * @since 0.0.1
 */
export const withResults = (steps: State["steps"], results: ReturnType<typeof resultsOf>): State["steps"] =>
  steps.map((item) => {
    if (item.step === "ai" || item.step === "app") return item

    const provider = stepProviders[item.step]
    const result = results.find((entry) => entry.provider === provider)
    if (!result) return item

    return result.status === "failed" ? { ...item, failure: result.message } : { ...item, status: "done" }
  })

const applyId = "00000000-0000-4000-8000-000000000600"

/**
 * Every situation of the setup a reviewer can open, by name.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const situations = {
  fresh: "Nothing done yet",
  partly: "Some steps done",
  saving: "Saving, server restarting",
  failed: "One setting failed",
  unlinked: "Saved, Telegram not linked",
  complete: "Everything done",
  offline: "Host does not answer",
  local: "No host agent"
} as const

/**
 * One situation's name.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Situation = keyof typeof situations

/**
 * The setup slice of `situation` at `now`.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const setupIn = (situation: Situation, now: number): Setup => {
  const staged = { files: "staged", backups: "staged", ai: "done", telegram: "staged" } as const
  const saved = { files: "done", backups: "done", ai: "done", telegram: "done" } as const
  const apply = { id: applyId, at: now }

  switch (situation) {
    case "fresh":
      return untouched
    case "partly":
      return setupWith({ files: "staged", backups: "staged", ai: "done", telegram: "skipped" })
    case "saving":
      return setupWith(staged, {
        apply: { ...apply, phase: "running", message: "Restarting the server", results: [] }
      })
    case "failed": {
      const results = resultsOf(["files", "backups", "telegram"], ["backups"])
      const setup = setupWith(
        { ...saved, backups: "staged", axiom: "skipped" },
        { apply: { ...apply, phase: "complete", message: "Saved 2 of 3 settings.", results } }
      )

      return { ...setup, state: { ...setup.state, steps: withResults(setup.state.steps, results) } }
    }
    case "unlinked":
      return setupWith(
        { ...saved, axiom: "skipped", app: "skipped" },
        {
          apply: {
            ...apply,
            phase: "complete",
            message: "Saved 3 of 3 settings.",
            results: resultsOf(["files", "backups", "telegram"], [])
          }
        }
      )
    case "complete":
      return setupWith(
        { ...saved, axiom: "done", app: "done" },
        { telegram: { configured: true, username: "preview_home_bot", linked: true } }
      )
    case "offline":
      return setupWith({ files: "staged", backups: "staged" }, { host: "offline" })
    case "local":
      return setupWith({}, { host: "absent" })
  }
}
