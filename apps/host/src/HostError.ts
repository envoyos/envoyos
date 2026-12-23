/**
 * Failures the host CLI and agent report to the owner. Every `message` is a plain sentence that is safe to show:
 * it never contains secrets, tokens or connection strings.
 * @stability unstable
 * @since 0.0.1
 */
import { Data, Predicate, Runtime } from "effect"

const TypeId = "~@envoyos/host/HostError" as const

/**
 * Another host operation holds the installation lock.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class HostBusy extends Data.TaggedError("HostBusy")<{
  readonly message: string
  readonly operation?: string | undefined
}> {
  readonly [TypeId] = TypeId
  override readonly [Runtime.errorExitCode] = 75
}

/**
 * The command line or request is malformed.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class HostUsage extends Data.TaggedError("HostUsage")<{
  readonly message: string
}> {
  readonly [TypeId] = TypeId
  override readonly [Runtime.errorExitCode] = 2
}

/**
 * A required earlier step has not run, for example deploy before app install. `next` names that step.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class HostPrecondition extends Data.TaggedError("HostPrecondition")<{
  readonly message: string
  readonly next: string
}> {
  readonly [TypeId] = TypeId
}

/**
 * A state, journal, inventory or directory is unreadable, unwritable or inconsistent.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class HostStateInvalid extends Data.TaggedError("HostStateInvalid")<{
  readonly message: string
  readonly file?: string | undefined
}> {
  readonly [TypeId] = TypeId
}

/**
 * A docker or compose child process failed, timed out or could not start. `command` holds the first two
 * arguments, for example `exec psql`. Stderr never enters the error; the transport logs it redacted at Debug.
 * `output` is the trimmed stdout of a failed exit, kept only when the caller asked for it, as the application
 * operator does for its failure envelope.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class DockerFailed extends Data.TaggedError("DockerFailed")<{
  readonly message: string
  readonly command: string
  readonly reason: "Exit" | "Timeout" | "Spawn"
  readonly exitCode?: number | undefined
  readonly output?: string | undefined
}> {
  readonly [TypeId] = TypeId
}

/**
 * Core's application operator refused a request. `code`, `reason`, `detail` and `field` come from its
 * `OperatorFailure` envelope, so callers can say what to change; `message` is already a sentence for the owner.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class OperatorRefused extends Data.TaggedError("OperatorRefused")<{
  readonly message: string
  readonly code: string
  readonly reason?: string | undefined
  readonly detail?: string | undefined
  readonly field?: string | undefined
}> {
  readonly [TypeId] = TypeId
}

/**
 * A signed release, catalog or kit does not verify or does not match.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class ReleaseRejected extends Data.TaggedError("ReleaseRejected")<{
  readonly message: string
  readonly reason: "Signature" | "Digest" | "Version" | "Channel" | "Mismatch" | "Catalog"
}> {
  readonly [TypeId] = TypeId
}

/**
 * The owner approved a review that has since changed.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class ReviewChanged extends Data.TaggedError("ReviewChanged")<{
  readonly message: string
}> {
  readonly [TypeId] = TypeId
}

/**
 * Free disk or a connection budget is too small for the operation. `required` and `available` are bytes or
 * connections, as the message says.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class CapacityExceeded extends Data.TaggedError("CapacityExceeded")<{
  readonly message: string
  readonly required?: number | undefined
  readonly available?: number | undefined
}> {
  readonly [TypeId] = TypeId
}

/**
 * A recovery or restore guard refused the request.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class RecoveryRefused extends Data.TaggedError("RecoveryRefused")<{
  readonly message: string
  readonly reason: "Occupied" | "Mismatch" | "Unfenced" | "InProgress" | "Missing"
}> {
  readonly [TypeId] = TypeId
}

/**
 * A feed, DNS provider, route probe or object store did not answer as expected.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class RemoteUnavailable extends Data.TaggedError("RemoteUnavailable")<{
  readonly message: string
  readonly url: string
  readonly status?: number | undefined
}> {
  readonly [TypeId] = TypeId
}

/**
 * Every failure the host reports to the owner.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export type HostError =
  | HostBusy
  | HostUsage
  | HostPrecondition
  | HostStateInvalid
  | DockerFailed
  | OperatorRefused
  | ReleaseRejected
  | ReviewChanged
  | CapacityExceeded
  | RecoveryRefused
  | RemoteUnavailable

/**
 * Whether a value is one of the host's owner-facing failures, so its `message` can be shown as is.
 * @stability unstable
 * @category guards
 * @since 0.0.1
 */
export const isHostError = (u: unknown): u is HostError => Predicate.hasProperty(u, TypeId)
