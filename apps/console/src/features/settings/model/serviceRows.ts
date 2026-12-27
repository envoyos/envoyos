/**
 * The services an owner sets up, in the order the Services page lists them, and what each row says.
 * @stability unstable
 * @since 0.0.1
 */
import type { SetupState, StagedStep } from "@envoyos/protocol/Setup"
import { type PageId, setupPages, stepOf } from "@envoyos/react-host/setup/SetupModel"
import type { StatusKind } from "@envoyos/ui/status"

import type { Page } from "../../shell/model/pages.ts"
import type { ServiceCheck } from "../atoms/services.ts"
import { providerNeedsAttention } from "./providerStatus.ts"
import { checkDetail } from "./serviceChecks.ts"

type State = typeof SetupState.Type

/**
 * One step of the setup, opened on its own.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface StepTarget {
  readonly page: PageId
  /** Limits the storage step to one of its two buckets. */
  readonly only?: "files" | "backups"
  readonly title: string
  readonly help: string
}

/**
 * One service: the step that sets it up, the check that watches it and what its row says while it is not set up.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Service {
  readonly step: "ai" | typeof StagedStep.Type
  readonly name: string
  readonly check: string
  readonly idle: string
  /** What the row says for a working service whose setup has no name to show. */
  readonly working: string
  readonly target: StepTarget
  readonly pages: ReadonlyArray<readonly [page: Page, label: string]>
}

/**
 * One page of the setup, to open in a dialog.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const stepTarget = (id: PageId): StepTarget => {
  const { help, title } = setupPages.find((item) => item.id === id)!

  return { page: id, title, help }
}

/**
 * Every service with a setup of its own.
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const services: ReadonlyArray<Service> = [
  {
    step: "files",
    name: "Files",
    check: "Object storage",
    idle: "Kept on this server",
    working: "In your own bucket",
    target: {
      page: "files",
      only: "files",
      title: "Store your files",
      help: "A private bucket holds the files of every app."
    },
    pages: [["storage", "Storage use"]]
  },
  {
    step: "backups",
    name: "Backups",
    check: "Backups",
    idle: "Only on this server",
    working: "Copied off this server",
    target: {
      page: "files",
      only: "backups",
      title: "Store your backups",
      help: "A second private bucket keeps a copy away from this server."
    },
    pages: [["backups", "All backups"]]
  },
  {
    step: "ai",
    name: "AI",
    check: "Models",
    idle: "Not set up",
    working: "Ready",
    target: stepTarget("ai"),
    pages: [["ai-access", "Models and access"], ["usage", "Spending"]]
  },
  {
    step: "telegram",
    name: "Telegram",
    check: "Telegram",
    idle: "Not set up",
    working: "Your bot is running",
    target: stepTarget("telegram"),
    pages: [["notifications", "Notifications"]]
  },
  {
    step: "axiom",
    name: "Monitoring",
    check: "Observability",
    idle: "Logs stay on this server",
    working: "Logs go to Axiom",
    target: stepTarget("axiom"),
    pages: [["logs", "Logs"]]
  }
]

/**
 * What a row shows: its line, the mark before it and the word on its button.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface ServiceReading {
  readonly text: string
  readonly kind?: StatusKind
  /** Missing for a service only the server's environment can change. */
  readonly action?: string
}

/**
 * The reading of `service` from the setup and the server's latest check of it.
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const readService = (service: Service, state: State, check: ServiceCheck | undefined): ServiceReading => {
  const { failure, status, summary } = stepOf(state, service.step)
  const fixed = state.host === "absent" && service.step !== "ai"
  if (fixed && status !== "done") return { text: "Set through the server’s environment" }

  if (status === "staged" && state.apply?.phase === "running") {
    return { text: "Saving", kind: "running", action: "Show" }
  }
  if (failure) return { text: failure, kind: "failed", action: "Fix" }
  if (status === "staged") return { text: "Tested, not saved yet", kind: "warning", action: "Finish" }

  // The bot runs whoever set it up, and linking a chat needs no host agent.
  const manage = fixed && service.step !== "telegram" ? {} : { action: status === "done" ? "Manage" : "Set up" }
  if (check && providerNeedsAttention(check)) {
    return { text: checkDetail(check) || "Not working", kind: "warning", ...manage }
  }
  if (status !== "done") return { text: service.idle, ...manage }
  if (service.step === "telegram" && state.telegram.configured && !state.telegram.linked) {
    return { text: "Link your chat to get messages", kind: "warning", action: "Link chat" }
  }

  // Axiom's summary is the address of its region, which says less than what the service does.
  return { text: service.step !== "axiom" && summary || service.working, kind: "success", ...manage }
}
