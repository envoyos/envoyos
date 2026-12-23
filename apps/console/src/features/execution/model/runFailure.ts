/**
 * Readable text for the failure codes Core records on a run. A job's own failure text passes through unchanged.
 * @stability unstable
 * @since 0.0.1
 */
import { humanize } from "../../../lib/humanize.ts"

const failures: Readonly<Record<string, string>> = {
  Abandoned: "Recovery gave up on this run after its deadline passed. Start it again from the app.",
  AuthorizationChanged: "The app's access changed while this run waited, so it stopped.",
  CancelRequested: "You cancelled this run while a step's outcome was uncertain. Check the step below.",
  EffectUncertain: "A step may have finished without confirming it. Check the provider, then resolve the step below.",
  ExpiredApproval: "The approval expired before the run could continue.",
  ImageUnavailable: "The machine couldn't load the image this run needs.",
  LeaseExpired: "The worker stopped reporting before the run finished.",
  RecoveryHold: "A restore paused this run. Check the app's recovery state.",
  Rejected: "You rejected this run.",
  TemporaryFailure: "A temporary failure stopped this run. It may succeed if you retry it.",
  TimeoutError: "A step took longer than its time limit."
}

/**
 * The sentence for a run's `failure`: Core's codes in words, and any other text as the job wrote it.
 * @stability unstable
 * @category presentation
 * @since 0.0.1
 */
export const runFailure = (failure: string) => failures[failure] ?? failure

/**
 * The sentence for a schedule's `skipReason`. `Failed to start` means three passes in a row could not start a run,
 * so the schedule paused. Any other reason reads as its words.
 * @stability unstable
 * @category presentation
 * @since 0.0.1
 */
export const skipReason = (reason: string) =>
  reason === "Failed to start"
    ? "Paused after three runs in a row failed to start. Check the app, then resume the schedule."
    : humanize(reason)
