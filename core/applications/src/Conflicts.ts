/**
 * Conflicts an installation change or a quota change reports when the state it read moved first.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

/**
 * An installation change found a pending operation, a changed release or an existing install directory.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class InstallationConflict extends Schema.TaggedError<InstallationConflict>()("InstallationConflict", {}) {}

/**
 * A storage quota change found a different previous limit, or a limit below the stored and reserved bytes.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class QuotaConflict extends Schema.TaggedError<QuotaConflict>()("QuotaConflict", {}) {}
