/**
 * Failures the development commands report. Every `message` is a full sentence that names the next step and never
 * contains a credential.
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

/**
 * The flags do not describe a stack the command can start, for example `--seed` without `--app`.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class DevUsage extends Schema.TaggedError<DevUsage>("@envoyos/scripts/dev/DevUsage")("DevUsage", {
  message: Schema.String
}) {}

/**
 * The checkout, its settings or a local app cannot run as configured: invalid ports or credentials, a remote Docker
 * context, a busy port, or an app directory without a valid SDK declaration.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class DevSetupInvalid extends Schema.TaggedError<DevSetupInvalid>("@envoyos/scripts/dev/DevSetupInvalid")(
  "DevSetupInvalid",
  { message: Schema.String }
) {}

/**
 * A build, migration, Compose run or the API watcher failed. Its own output, printed above, holds the details.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class DevProcessFailed extends Schema.TaggedError<DevProcessFailed>("@envoyos/scripts/dev/DevProcessFailed")(
  "DevProcessFailed",
  {
    message: Schema.String,
    exitCode: Schema.optional(Schema.Number)
  }
) {}
