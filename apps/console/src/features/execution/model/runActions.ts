/**
 * Copy and availability of the actions on one run and on its journal.
 * @stability unstable
 * @since 0.0.1
 */
import type { journalResolution, runJournal } from "@envoyos/protocol/Workflows"

import type { RecordAction } from "../../../lib/recordAction.ts"
import type { Run } from "./run.ts"
import { cancellable, retryable } from "./runStatus.ts"

/**
 * Retry and cancel. A journaled run is retried step by step through its journal, never as a whole.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const runActions = {
  retry: {
    label: "Retry run",
    receipt: "Retry queued",
    danger: false,
    available: (run) => retryable(run.status) && !run.journaled
  },
  cancel: {
    label: "Cancel run",
    receipt: "Cancellation requested",
    danger: true,
    available: (run) => cancellable(run.status)
  }
} satisfies Record<string, RecordAction<Run>>

type Journal = typeof runJournal.Type

const uncertain = (journal: Journal) => journal.steps.find((step) => step.state === "uncertain")

/**
 * The owner's decisions on an uncertain journal step, keyed by the decision the server records.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const journalActions = {
  confirm: {
    label: "Mark delivered",
    receipt: "Step marked as delivered",
    danger: false,
    available: (journal) => journal.canResume && uncertain(journal)?.mode === "external"
  },
  retry: {
    label: "Retry step",
    receipt: "Step retry requested",
    danger: true,
    available: (journal) => journal.canResume && uncertain(journal) !== undefined
  },
  cancel: {
    label: "Stop workflow",
    receipt: "Workflow stop requested",
    danger: true,
    available: (journal) => journal.canCancel && uncertain(journal) !== undefined
  }
} satisfies Record<typeof journalResolution.Type["decision"], RecordAction<Journal>>
