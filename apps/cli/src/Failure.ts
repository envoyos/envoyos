/**
 * The CLI's own failures and the one renderer that turns a failed command into a sentence for the owner.
 * @stability unstable
 * @since 0.0.1
 */
import { Cause, Data, Predicate, Runtime } from "effect"
import { CliError } from "effect/cli"

/**
 * An argument, flag, name or input file is malformed. Exits with code 2.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class CliUsage extends Data.TaggedError("CliUsage")<{ readonly message: string }> {
  override readonly [Runtime.errorExitCode] = 2
}

/**
 * The installation refused this terminal's credential. Exits with code 77.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class CliDenied extends Data.TaggedError("CliDenied")<{ readonly message: string; readonly next: string }> {
  override readonly [Runtime.errorExitCode] = 77
}

/**
 * The installation, a health check or the local keychain did not answer as expected. Exits with code 69.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class CliUnavailable extends Data.TaggedError("CliUnavailable")<{
  readonly message: string
  readonly url: string
}> {
  override readonly [Runtime.errorExitCode] = 69
}

/**
 * A step the command depends on has not happened yet, for example pairing, a lockfile or a build. Exits with code 1.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class CliPrecondition extends Data.TaggedError("CliPrecondition")<{
  readonly message: string
  readonly next: string
}> {}

// The host's tagged errors, matched by tag so this module does not import apps/host. Other tagged values, such as a
// raw PlatformError, are not written for the owner and render as unexpected.
const hostTags = new Set([
  "HostBusy",
  "HostUsage",
  "HostPrecondition",
  "HostStateInvalid",
  "DockerFailed",
  "ReleaseRejected",
  "ReviewChanged",
  "CapacityExceeded",
  "RecoveryRefused",
  "RemoteUnavailable"
])

interface HostFailure {
  readonly message: string
  readonly next?: unknown
}

const isHostFailure = (error: unknown): error is HostFailure =>
  Predicate.hasProperty(error, "_tag") && Predicate.isString(error._tag) && hostTags.has(error._tag) &&
  Predicate.hasProperty(error, "message") && Predicate.isString(error.message)

const isCliFailure = (error: unknown): error is CliUsage | CliDenied | CliUnavailable | CliPrecondition =>
  error instanceof CliUsage || error instanceof CliDenied || error instanceof CliUnavailable ||
  error instanceof CliPrecondition

const unexpected =
  "EnvoyOS stopped on an unexpected error. Run the command again with --debug and include the output in a report."

/**
 * Render a failed command as one sentence and an optional next step. With `debug`, render the full cause instead.
 *
 * Returns an empty string when nothing should be printed: an interruption, or an effect/cli parse failure or help
 * request, which effect/cli has already written.
 * @stability unstable
 * @category rendering
 * @since 0.0.1
 */
export const describeFailure = (cause: Cause.Cause<unknown>, debug: boolean): string => {
  if (Cause.hasInterruptsOnly(cause)) return ""

  const error = Cause.squash(cause)
  if (CliError.isCliError(error)) return ""
  if (debug) return Cause.pretty(cause)

  // Some host operations still fail with a plain owner-facing sentence.
  if (Predicate.isString(error)) return error
  if (!isCliFailure(error) && !isHostFailure(error)) return unexpected

  return "next" in error && Predicate.isString(error.next) ? error.message + "\n" + error.next : error.message
}
