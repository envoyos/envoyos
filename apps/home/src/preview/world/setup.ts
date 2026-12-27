/**
 * The first-run setup slice: the state the setup screens read, with an apply and a Telegram link in progress.
 * @stability unstable
 * @since 0.0.1
 */
import type { SetupState, SetupStep, StagedStep } from "@envoyos/protocol/Setup"

import type { Cast } from "../cast.ts"

type State = typeof SetupState.Type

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
  /** The step passes its first test, and the apply then fails it. */
  failing: "fail-later"
} as const

/**
 * The setup slice. `failing` lists staged steps the next apply fails. `linking` counts down the reads until the owner
 * seems to press Start in Telegram, and is null when no link is open.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Setup {
  readonly state: State
  readonly failing: ReadonlyArray<typeof StagedStep.Type>
  readonly linking: number | null
}

const order: ReadonlyArray<typeof SetupStep.Type> = ["files", "backups", "ai", "telegram", "axiom", "app"]

/**
 * The setup of a new workspace: nothing done yet, on a host that answers.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const untouched: Setup = {
  state: {
    dismissed: false,
    steps: order.map((step) => ({ step, status: "notStarted" })),
    telegram: { configured: false, username: null, linked: false },
    host: "online",
    apply: null
  },
  failing: [],
  linking: null
}

/**
 * The setup slice of `cast`. A workspace with an owner finished it earlier and skipped Axiom.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const makeSetup = (cast: Cast): Setup =>
  cast.owner
    ? {
      ...untouched,
      state: {
        ...untouched.state,
        dismissed: true,
        steps: [
          { step: "files", status: "done", summary: "envoyos-example-com-files" },
          { step: "backups", status: "done", summary: "envoyos-example-com-backups" },
          { step: "ai", status: "done", summary: "claude-opus-5-5, claude-haiku-5-5" },
          { step: "telegram", status: "done", summary: "@morgan_home_bot" },
          { step: "axiom", status: "skipped" },
          { step: "app", status: "done" }
        ],
        telegram: { configured: true, username: "morgan_home_bot", linked: true }
      }
    }
    : untouched
