/**
 * The typed refusal of a provider change. The host agent shows one public message, so the reason only serves logs and
 * tests.
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

/**
 * Why a provider change was refused: a stale revision, invalid input, a forbidden destination or bucket, a conflict
 * with deployment settings, an unreachable provider, or a provider that rejected the check.
 * @internal
 */
export class ProviderCheckError extends Schema.TaggedError<ProviderCheckError>()("ProviderCheckError", {
  reason: Schema.Literals(["Stale", "Invalid", "Destination", "Bucket", "Conflict", "Unreachable", "Rejected"])
}) {}
