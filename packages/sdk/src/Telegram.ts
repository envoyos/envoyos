/**
 * A private chat command dispatches only the job declared by its application.
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

import { modelName } from "./Identifiers.ts"

/**
 * Command names follow the installation namespace, for example /app journal capture.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Command = Schema.String.check(Schema.isPattern(/^[a-z][a-z0-9_-]{0,31}$/))

/**
 * Declare commands and a registered job that accepts TelegramInput.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Commands = Schema.Array(Schema.Struct({ command: Command, job: modelName })).check(
  Schema.isMaxLength(32),
  Schema.makeFilter((items) => new Set(items.map((item) => item.command)).size === items.length)
)

/**
 * A reply identifies the original notification by its application deduplication key.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const TelegramInput = Schema.Struct({
  command: Command,
  text: Schema.String.check(Schema.isMaxLength(4096)),
  interaction: Schema.optionalKey(modelName)
})
