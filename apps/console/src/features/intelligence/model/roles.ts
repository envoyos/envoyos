/**
 * Installed applications describe their own roles and execution requirements.
 * @stability unstable
 * @since 0.0.1
 */
import { mode } from "@envoyos/protocol/AI"
import { Schema } from "effect"

/** @internal */
export const declaredRole = Schema.Struct({
  app: Schema.String,
  title: Schema.String,
  role: Schema.String,
  modes: Schema.Array(mode),
  streaming: Schema.Boolean,
  tools: Schema.Boolean
})
