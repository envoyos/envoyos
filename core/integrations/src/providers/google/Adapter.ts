/**
 * Defines a Google operation with a trusted service hostname and OAuth scope alternatives.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { Schema } from "effect"

import { type Operation, operation, type Request } from "../Contract.ts"

/**
 * Builds a Google endpoint. Each required scope is an alternative accepted by the provider.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function google<Input extends Schema.JsonObject>(
  service: string,
  name: string,
  description: string,
  target: string,
  scopes: ReadonlyArray<string>,
  risk: Operation["risk"],
  input: Schema.Codec<Input>,
  request: (target: string, input: Input) => Request,
  output?: Schema.Codec<Schema.JsonObject>,
  paged = false
) {
  return operation({
    provider: "google",
    name: "google." + name,
    host: "https://" + service + ".googleapis.com",
    scopes: scopes.map((scope) => "https://www.googleapis.com/auth/" + scope),
    description,
    target,
    risk,
    input,
    request,
    paged,
    ...(output ? { output } : {})
  })
}
